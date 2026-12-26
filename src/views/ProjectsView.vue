<script setup lang="ts">
import { computed, inject, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import SiteBanner from '../components/SiteBanner.vue'
import { locale, t } from '../i18n'
import { ProjectStoreKey } from '../data/projects'
import { HomeContentKey } from '../data/home'
import { beginPageLoading } from '../data/pageLoading'
import { siteBackgroundUrl } from '../content/siteBackgrounds'

const projectStore = inject(ProjectStoreKey)!
const homeContent = inject(HomeContentKey)!
const backgrounds = computed(() => homeContent.value['zh-CN']?.backgrounds)
const bannerSubtitle = computed(() => homeContent.value[locale.value]?.projectListSubtitle
  ?? homeContent.value['zh-CN']?.projectListSubtitle ?? t('home.bannerSubtitle'))
const { projects, pagination, categories, listCategoryId } = projectStore
const loadError = ref('')
const loading = ref(false)
const selectedCategory = ref(listCategoryId.value)
const selectedTag = ref('')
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
    tags: project.tag.split(/\s+\/\s+|[,，、|]/).map(tag => tag.trim()).filter(Boolean)
  }
}))
const tags = computed(() => {
  const currentTags = new Set(cards.value.flatMap(card => card.tags))
  if (selectedTag.value) currentTags.add(selectedTag.value)
  return [...currentTags]
})
const visibleCards = computed(() => selectedTag.value ? cards.value.filter(card => card.tags.includes(selectedTag.value)) : cards.value)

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
    selectedTag.value = ''
    document.getElementById('project-filters')?.scrollIntoView()
  }
}
onMounted(() => load(1, selectedCategory.value, categories.value === undefined))
onBeforeUnmount(() => { requestVersion += 1 })
watch(locale, () => {
  selectedTag.value = ''
  void load(requestedPage, requestedCategory, true)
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
        <button type="button" :aria-pressed="!selectedTag" :disabled="loading" @click="selectedTag = ''">{{ t('projects.allTags') }}</button>
        <button v-for="tag in tags" :key="tag" type="button" :aria-pressed="selectedTag === tag" :disabled="loading"
          @click="selectedTag = tag">{{ tag }}</button>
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
              <span v-if="card.tags.length">{{ card.tags.join(' / ') }}</span>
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
