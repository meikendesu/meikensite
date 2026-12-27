<script setup lang="ts">
import { computed, inject, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import SiteBanner from '../components/SiteBanner.vue'
import { locale, t } from '../i18n'
import { fetchProjectPage, fetchPublishedProjectTagExists, ProjectStoreKey } from '../data/projects'
import { HomeContentKey } from '../data/home'
import { beginPageLoading } from '../data/pageLoading'
import { siteBackgroundUrl } from '../content/siteBackgrounds'
import { projectTags } from '../content/projectTags'
import { readProjectListQuery, writeProjectListQuery, type ProjectListFilters } from '../data/projectListQuery'
import type { ProjectTag } from '../types'

const route = useRoute()
const router = useRouter()
const projectStore = inject(ProjectStoreKey)!
const homeContent = inject(HomeContentKey)!
const backgrounds = computed(() => homeContent.value['zh-CN']?.backgrounds)
const bannerSubtitle = computed(() => homeContent.value[locale.value]?.projectListSubtitle
  ?? homeContent.value['zh-CN']?.projectListSubtitle ?? t('home.bannerSubtitle'))
const { projects, pagination, categories, listCategoryId } = projectStore
const loadError = ref('')
const loading = ref(false)
const filters = computed(() => readProjectListQuery(route.query))
const filterQuery = computed(() => writeProjectListQuery(filters.value))
const hasRequestedPage = computed(() => pagination.value.page === filters.value.page
  && listCategoryId.value === filters.value.categoryId)
const selectedCategory = computed({
  get: () => filters.value.categoryId,
  set: (categoryId: number | null) => { void updateFilters({ categoryId, page: 1 }) }
})
const selectedTagKey = computed(() => filters.value.tagKey)
const tagOrigin = ref<(ProjectTag & { page: number; categoryId: number | null }) | null>(null)
let requestVersion = 0

const hues = [200, 150, 260, 20, 210, 340, 50, 190]
const cards = computed(() => !hasRequestedPage.value ? [] : projects.value.filter(project => project.published).map((project, index) => {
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
  const key = selectedTagKey.value
  if (key && !currentTags.value.has(key)) {
    choices.push(tagOrigin.value?.key === key ? tagOrigin.value : { key, label: key })
  }
  return choices
})
const visibleCards = computed(() => {
  const key = selectedTagKey.value
  return key ? cards.value.filter(card => card.tags.some(tag => tag.key === key)) : cards.value
})

watch([selectedTagKey, currentTags], ([key, availableTags]) => {
  const tag = availableTags.get(key)
  if (tag) tagOrigin.value = { ...tag, page: pagination.value.page, categoryId: listCategoryId.value }
  else if (tagOrigin.value?.key !== key) tagOrigin.value = null
}, { immediate: true })

function updateFilters(changes: Partial<ProjectListFilters>, replace = false) {
  const location = {
    name: 'projects-list',
    query: { ...route.query, ...writeProjectListQuery({ ...filters.value, ...changes }) },
    hash: route.hash
  }
  return replace ? router.replace(location) : router.push(location)
}

async function load(page: number, categoryId: number | null, force = false): Promise<boolean> {
  const finishLoading = beginPageLoading()
  const version = ++requestVersion
  loading.value = true
  loadError.value = ''
  try {
    await projectStore.loadProjects(page, force, categoryId)
    if (version !== requestVersion) return false
    if (categoryId !== null && categories.value && !categories.value.some(category => category.id === categoryId)) {
      await updateFilters({ categoryId: null, page: 1 }, true)
      return false
    }
    if (page > pagination.value.totalPages) {
      await updateFilters({ page: pagination.value.totalPages }, true)
      return false
    }
    return true
  } catch (error) {
    if (version === requestVersion) {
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
  if (!(await updateFilters({ page, tagKey: '' }))) {
    document.getElementById('project-filters')?.scrollIntoView()
  }
}
onMounted(() => {
  watch([() => filters.value.page, () => filters.value.categoryId, locale], async ([page, categoryId, requestedLocale], previous, onCleanup) => {
    const controller = new AbortController()
    onCleanup(() => controller.abort())
    const loaded = await load(page, categoryId, categories.value === undefined)
    const selection = tagOrigin.value
    if (!loaded || !selection || selection.key !== selectedTagKey.value || controller.signal.aborted
      || currentTags.value.has(selection.key) || requestedLocale === previous?.[2]) return
    if (selection.page === page && selection.categoryId === categoryId) return

    // 分类无匹配项时，从当初选中标签的页面获取对应译名。
    try {
      const result = await fetchProjectPage(selection.page, requestedLocale, controller.signal, undefined, selection.categoryId)
      const localized = result.projects.flatMap(project => project.tags ?? projectTags(project.tag))
        .find(tag => tag.key === selection.key)
      if (localized && selection === tagOrigin.value && !controller.signal.aborted) selection.label = localized.label
    } catch {
      // 译名暂时不可用时保留上次显示文字，筛选仍使用同一标签键。
    }
  }, { immediate: true })

  watch([() => route.query.tag, hasRequestedPage, currentTags, loading, loadError], async (
    [tag, hasPage, availableTags, pending, error], _previous, onCleanup
  ) => {
    const key = selectedTagKey.value
    if (tag === undefined || !hasPage || pending || error || availableTags.has(key)) return

    const controller = new AbortController()
    onCleanup(() => controller.abort())
    try {
      // 当前分类或页码没有匹配项时，在已发布项目中确认标签是否仍有效。
      const exists = key ? await fetchPublishedProjectTagExists(key, controller.signal) : false
      if (exists === false && !controller.signal.aborted && route.name === 'projects-list' && selectedTagKey.value === key) {
        await router.replace({ query: { ...route.query, tag: undefined }, hash: route.hash })
      }
    } catch {
      // 校验请求失败时保留筛选，避免误删仍有效的标签。
    }
  }, { immediate: true, flush: 'post' })
})
onBeforeUnmount(() => { requestVersion += 1 })
</script>

<template>
  <main id="main" tabindex="-1" class="site-wrap public-main">
    <SiteBanner :title="t('common.projectList')" :subtitle="bannerSubtitle"
      :background="siteBackgroundUrl('projectList', backgrounds?.projectList)"
      :image="siteBackgroundUrl('projectListImage', backgrounds?.projectListImage)" />
    <div id="project-filters" class="project-filter-bar">
      <label v-if="categories?.length || selectedCategory !== null" class="project-category-filter">
        <span>{{ t('projects.categoryFilterLabel') }}</span>
        <select v-model="selectedCategory" :class="{ selected: selectedCategory !== null }" :disabled="loading">
          <option :value="null">{{ t('projects.allCategories') }}</option>
          <option v-for="category in categories" :key="category.id" :value="category.id">{{ category.name }}</option>
        </select>
      </label>
      <div class="project-filters" role="group" :aria-label="t(pagination.totalPages > 1 ? 'projects.pageFilterLabel' : 'projects.filterLabel')">
        <button type="button" :aria-pressed="!selectedTagKey" :disabled="loading" @click="updateFilters({ tagKey: '' })">{{ t('projects.allTags') }}</button>
        <button v-for="tag in tags" :key="tag.key" type="button" :aria-pressed="selectedTagKey === tag.key" :disabled="loading"
          @click="updateFilters({ tagKey: tag.key })">{{ tag.label }}</button>
      </div>
    </div>
    <TransitionGroup tag="section" name="cards" class="project-grid" :aria-label="t('common.projectList')">
      <router-link v-for="card in visibleCards" :key="card.project.id" class="project-card"
        :to="{ name: 'project-detail', params: { id: card.project.slug }, query: filterQuery }">
        <div class="card-cover" :style="{ '--card-hue': card.hue }">
          <img v-if="card.project.coverUrl || card.project.slug === 'wawawa'" class="project-card-cover"
            :src="card.project.coverUrl || '/images/wawawa-watch.webp'" alt="" loading="lazy" decoding="async" />
          <span aria-hidden="true">{{ card.number }}</span>
        </div>
        <div class="project-card-copy">
          <h2>{{ card.project.name }}<i class="fa-solid fa-arrow-right" aria-hidden="true"></i></h2>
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
    </TransitionGroup>
    <p v-if="hasRequestedPage && !visibleCards.length && !loadError && !loading" class="form-message">
      {{ t(selectedCategory !== null || selectedTagKey ? 'projects.noMatchingProjects' : 'home.noProjects') }}
    </p>
    <nav v-if="hasRequestedPage && pagination.totalPages > 1" class="project-pagination" :aria-label="t('projects.pagination')">
      <button type="button" class="work-btn" :disabled="loading || pagination.page <= 1" @click="goToPage(pagination.page - 1)">{{ t('projects.previous') }}</button>
      <span>{{ pagination.page }} / {{ pagination.totalPages }}</span>
      <button type="button" class="work-btn" :disabled="loading || pagination.page >= pagination.totalPages" @click="goToPage(pagination.page + 1)">{{ t('projects.next') }}</button>
    </nav>
    <p v-if="loadError" class="form-message error" role="alert">{{ loadError }} <button class="text-button" type="button" @click="load(filters.page, filters.categoryId, true)">{{ t('common.retry') }}</button></p>
  </main>
</template>
