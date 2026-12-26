<script setup lang="ts">
import { computed, inject, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import SiteBanner from '../components/SiteBanner.vue'
import { locale, t } from '../i18n'
import { fetchProjectPage, ProjectStoreKey } from '../data/projects'
import { HomeContentKey } from '../data/home'
import { beginPageLoading } from '../data/pageLoading'
import { siteBackgroundUrl } from '../content/siteBackgrounds'
import { projectTags } from '../content/projectTags'
import type { ProjectTag } from '../types'

const projectStore = inject(ProjectStoreKey)!
const homeContent = inject(HomeContentKey)!
const backgrounds = computed(() => homeContent.value['zh-CN']?.backgrounds)
const bannerSubtitle = computed(() => homeContent.value[locale.value]?.projectListSubtitle
  ?? homeContent.value['zh-CN']?.projectListSubtitle ?? t('home.bannerSubtitle'))
const { projects, pagination, categories, listCategoryId } = projectStore
const loadError = ref('')
const loading = ref(false)
const selectedCategory = ref(listCategoryId.value)
const selectedTag = ref<(ProjectTag & { page: number; categoryId: number | null }) | null>(null)
let requestVersion = 0
let requestedPage = 1
let requestedCategory = selectedCategory.value

const hues = [200, 150, 260, 20, 210, 340, 50, 190]
const cards = computed(() => projects.value.filter(project => project.published).map((project, index) => {
  const position = (pagination.value.page - 1) * pagination.value.pageSize + index
  return {
    project,
    number: String(position + 1).padStart(2, '0'),
    hue: hues[position % hues.length],
    tags: project.tags ?? projectTags(project.tag)
  }
}))
const currentTags = computed(() => new Map(cards.value.flatMap(card => card.tags.map(tag => [tag.key, tag] as const))))
const tags = computed(() => {
  const choices = [...currentTags.value.values()]
  const selection = selectedTag.value
  if (selection && !currentTags.value.has(selection.key)) choices.push(selection)
  return choices
})
const visibleCards = computed(() => {
  const key = selectedTag.value?.key
  return key ? cards.value.filter(card => card.tags.some(tag => tag.key === key)) : cards.value
})

function selectTag(tag: ProjectTag) {
  if (tag.key !== selectedTag.value?.key) {
    selectedTag.value = { ...tag, page: pagination.value.page, categoryId: listCategoryId.value }
  }
}

async function load(page: number, categoryId: number | null, force = false): Promise<boolean> {
  const finishLoading = beginPageLoading()
  const version = ++requestVersion
  requestedPage = page
  requestedCategory = categoryId
  loading.value = true
  loadError.value = ''
  try {
    await projectStore.loadProjects(page, force, categoryId)
    if (version !== requestVersion) return false
    if (categoryId !== null && categories.value && !categories.value.some(category => category.id === categoryId)) {
      return load(1, null)
    }
    selectedCategory.value = listCategoryId.value
    const selection = selectedTag.value
    const localized = selection && currentTags.value.get(selection.key)
    if (localized) selection.label = localized.label
    return true
  } catch (error) {
    if (version === requestVersion) {
      selectedCategory.value = listCategoryId.value
      loadError.value = error instanceof Error ? error.message : t('projects.listLoadFailed')
    }
    return false
  } finally {
    if (version === requestVersion) loading.value = false
    finishLoading()
  }
}

async function goToPage(page: number) {
  if (loading.value || page < 1 || page > pagination.value.totalPages || page === pagination.value.page) return
  if (await load(page, selectedCategory.value)) {
    selectedTag.value = null
    document.getElementById('project-filters')?.scrollIntoView()
  }
}
onMounted(() => load(1, selectedCategory.value, categories.value === undefined))
onBeforeUnmount(() => { requestVersion += 1 })
watch(locale, async (requestedLocale, _previousLocale, onCleanup) => {
  const controller = new AbortController()
  onCleanup(() => controller.abort())
  const selection = selectedTag.value
  const loaded = await load(requestedPage, requestedCategory, true)
  if (!loaded || !selection || selection !== selectedTag.value || controller.signal.aborted || currentTags.value.has(selection.key)) return
  if (selection.page === pagination.value.page && selection.categoryId === listCategoryId.value) return

  // 分类无匹配项时，从当初选中标签的页面获取对应译名。
  try {
    const result = await fetchProjectPage(selection.page, requestedLocale, controller.signal, undefined, selection.categoryId)
    const localized = result.projects.flatMap(project => project.tags ?? projectTags(project.tag))
      .find(tag => tag.key === selection.key)
    if (localized && selection === selectedTag.value && !controller.signal.aborted) selection.label = localized.label
  } catch {
    // 译名暂时不可用时保留上次显示文字，筛选仍使用同一标签键。
  }
})
</script>

<template>
  <main id="main" tabindex="-1" class="site-wrap public-main">
    <SiteBanner :title="t('common.projectList')" :subtitle="bannerSubtitle"
      :background="siteBackgroundUrl('projectList', backgrounds?.projectList)"
      :image="siteBackgroundUrl('projectListImage', backgrounds?.projectListImage)" />
    <div id="project-filters" class="project-filter-bar">
      <label v-if="categories?.length || selectedCategory !== null" class="project-category-filter">
        <span>{{ t('projects.categoryFilterLabel') }}</span>
        <select v-model="selectedCategory" :disabled="loading" @change="load(1, selectedCategory)">
          <option :value="null">{{ t('projects.allCategories') }}</option>
          <option v-for="category in categories" :key="category.id" :value="category.id">{{ category.name }}</option>
        </select>
      </label>
      <div class="project-filters" role="group" :aria-label="t(pagination.totalPages > 1 ? 'projects.pageFilterLabel' : 'projects.filterLabel')">
        <button type="button" :aria-pressed="!selectedTag" :disabled="loading" @click="selectedTag = null">{{ t('projects.allTags') }}</button>
        <button v-for="tag in tags" :key="tag.key" type="button" :aria-pressed="selectedTag?.key === tag.key" :disabled="loading"
          @click="selectTag(tag)">{{ tag.label }}</button>
      </div>
    </div>
    <section class="project-grid" :aria-label="t('common.projectList')">
      <router-link v-for="card in visibleCards" :key="card.project.id" class="project-card"
        :to="{ name: 'project-detail', params: { id: card.project.slug } }">
        <div class="card-cover" :style="{ '--card-hue': card.hue }">
          <img v-if="card.project.coverUrl || card.project.slug === 'wawawa'" class="project-card-cover"
            :src="card.project.coverUrl || '/images/wawawa-watch.webp'" alt="" loading="lazy" decoding="async" />
          <span aria-hidden="true">{{ card.number }}</span>
        </div>
        <div class="project-card-copy">
          <h2>{{ card.project.name }}</h2>
          <p>{{ card.project.desc }}</p>
          <div class="card-meta">
            <div class="card-labels">
              <span v-if="card.project.categoryName" class="project-card-category">{{ card.project.categoryName }}</span>
              <span v-if="card.tags.length">{{ card.tags.map(tag => tag.label).join(' / ') }}</span>
            </div>
            <time :datetime="card.project.publishedAt">{{ card.project.publishedAt }}</time>
          </div>
        </div>
      </router-link>
    </section>
    <p v-if="!visibleCards.length && !loadError && !loading" class="form-message">
      {{ t(selectedCategory !== null || selectedTag ? 'projects.noMatchingProjects' : 'home.noProjects') }}
    </p>
    <nav v-if="pagination.totalPages > 1" class="project-pagination" :aria-label="t('projects.pagination')">
      <button type="button" class="work-btn" :disabled="loading || pagination.page <= 1" @click="goToPage(pagination.page - 1)">{{ t('projects.previous') }}</button>
      <span>{{ pagination.page }} / {{ pagination.totalPages }}</span>
      <button type="button" class="work-btn" :disabled="loading || pagination.page >= pagination.totalPages" @click="goToPage(pagination.page + 1)">{{ t('projects.next') }}</button>
    </nav>
    <p v-if="loadError" class="form-message error" role="alert">{{ loadError }} <button class="text-button" type="button" @click="load(requestedPage, requestedCategory, true)">{{ t('common.retry') }}</button></p>
  </main>
</template>
