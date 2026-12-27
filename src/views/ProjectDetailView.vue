<script setup lang="ts">
import { computed, inject, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import MarkdownIt from 'markdown-it'
import SiteBanner from '../components/SiteBanner.vue'
import { locale, t } from '../i18n'
import { fetchProjectPage, ProjectStoreKey } from '../data/projects'
import { readProjectListQuery, writeProjectListQuery } from '../data/projectListQuery'
import { beginPageLoading } from '../data/pageLoading'
import type { Project } from '../types'

const route = useRoute()
const projectStore = inject(ProjectStoreKey)!
const slug = String(route.params.id || '')
const listQuery = computed(() => writeProjectListQuery(readProjectListQuery(route.query)))
const loadError = ref('')
const project = computed(() => projectStore.getProjectBySlug(slug))
const hasContent = computed(() => Boolean(project.value?.markdown.trim()))
const loading = ref(!hasContent.value && !projectStore.isProjectMissing(slug))
const previous = ref<Project>()
const next = ref<Project>()
let adjacentRequest: AbortController | undefined
let active = true

async function loadProject(force = false) {
  if (hasContent.value && !force) return
  const finishPageLoading = beginPageLoading()
  loadError.value = ''
  loading.value = !projectStore.isProjectMissing(slug)
  try {
    await projectStore.loadProject(slug, force)
  } catch (error) {
    loadError.value = error instanceof Error ? error.message : t('detail.loadFailed')
  } finally {
    loading.value = false
    finishPageLoading()
  }
}

async function loadAdjacent() {
  adjacentRequest?.abort()
  previous.value = next.value = undefined
  if (!active || !hasContent.value) return
  adjacentRequest = new AbortController()
  const { signal } = adjacentRequest
  const requestedLocale = locale.value
  let lastProject: Project | undefined
  try {
    const currentIndex = projectStore.projects.value.findIndex(item => item.slug === slug)
    if (projectStore.hasCurrentProjectPage.value && currentIndex >= 0) {
      const { page, totalPages } = projectStore.pagination.value
      const currentList = projectStore.projects.value
      previous.value = currentIndex > 0 ? currentList[currentIndex - 1] : undefined
      next.value = currentList[currentIndex + 1]
      if (!previous.value && page > 1) {
        const result = await fetchProjectPage(page - 1, requestedLocale, signal)
        if (!signal.aborted) previous.value = result.projects.at(-1)
      }
      if (!next.value && page < totalPages && !signal.aborted) {
        const result = await fetchProjectPage(page + 1, requestedLocale, signal)
        if (!signal.aborted) next.value = result.projects[0]
      }
      return
    }
    let page = 1
    while (!signal.aborted) {
      const result = await fetchProjectPage(page, requestedLocale, signal)
      if (signal.aborted) return
      const index = result.projects.findIndex(item => item.slug === slug)
      if (index >= 0) {
        previous.value = index > 0 ? result.projects[index - 1] : lastProject
        if (index + 1 < result.projects.length) next.value = result.projects[index + 1]
        else if (page < result.pagination.totalPages) {
          const following = await fetchProjectPage(page + 1, requestedLocale, signal)
          if (!signal.aborted) next.value = following.projects[0]
        }
        return
      }
      if (page >= result.pagination.totalPages || !result.projects.length) return
      lastProject = result.projects.at(-1)
      page++
    }
  } catch {
    // 正文和下载独立于相邻项目，索引加载失败时仍可返回列表。
  }
}

onMounted(async () => {
  await loadProject()
  void loadAdjacent()
})
watch(locale, async () => {
  adjacentRequest?.abort()
  await loadProject(true)
  void loadAdjacent()
})
onBeforeUnmount(() => {
  active = false
  adjacentRequest?.abort()
})

// 管理后台内容按不可信输入处理，禁用原始 HTML。
const md = new MarkdownIt({ html: false, linkify: true })
const rendered = computed(() => project.value ? md.render(project.value.markdown) : '')

function formatFileSize(size: number | null) {
  if (!size || size < 1) return ''
  if (size < 1024) return `${size} B`
  if (size < 1024 * 1024) return `${(size / 1024).toFixed(1)} KB`
  return `${(size / (1024 * 1024)).toFixed(1)} MB`
}
</script>

<template>
  <main id="main" tabindex="-1" class="site-wrap public-main">
    <router-link class="project-crumb" :to="{ name: 'projects-list', query: listQuery }">
      <span aria-hidden="true">← </span>{{ t('common.projectList') }}
    </router-link>
    <template v-if="project && hasContent">
      <SiteBanner :title="project.name" :subtitle="project.bannerSubtitle || project.tag || project.desc"
        :background="project.coverUrl || (project.slug === 'wawawa' ? '/images/wawawa-watch.webp' : undefined)" />
      <div class="content-columns">
        <article class="markdown-body" v-html="rendered"></article>
        <aside class="content-side">
          <dl class="detail-facts">
            <div><dt>{{ t('projects.publishedAt') }}</dt><dd>{{ project.publishedAt }}</dd></div>
            <div><dt>{{ t('projects.updatedAt') }}</dt><dd>{{ project.updatedAt }}</dd></div>
            <div v-if="project.hasExecutable">
              <dt>{{ t('detail.executableFile') }}</dt>
              <dd>{{ project.executableFileName }} <small v-if="project.executableSize">{{ formatFileSize(project.executableSize) }}</small></dd>
            </div>
          </dl>
          <a v-if="project.hasExecutable" class="outline-button"
            :href="`/api/projects/${encodeURIComponent(project.slug)}/download`"
            :download="project.executableFileName || undefined">
            <i class="fa-solid fa-arrow-down" aria-hidden="true"></i>{{ t('common.downloadProject') }}
          </a>
        </aside>
      </div>
      <nav v-if="previous || next" class="project-neighbors" :aria-label="t('projects.pagination')">
        <router-link v-if="previous" :to="{ name: 'project-detail', params: { id: previous.slug }, query: listQuery }">← {{ previous.name }}</router-link>
        <router-link v-if="next" class="next-project" :to="{ name: 'project-detail', params: { id: next.slug }, query: listQuery }">{{ next.name }} →</router-link>
      </nav>
    </template>
    <p v-else-if="loading" class="form-message">{{ t('detail.loading') }}</p>
    <p v-else-if="loadError" class="form-message error" role="alert">{{ loadError }}</p>
    <SiteBanner v-else :title="t('detail.notFound')" :subtitle="t('detail.notFoundDesc')" />
  </main>
</template>
