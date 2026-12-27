<script setup lang="ts">
import { computed, inject, onMounted, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import SiteNavigation from './components/SiteNavigation.vue'
import SiteFooter from './components/SiteFooter.vue'
import LocaleSwitcher from './components/LocaleSwitcher.vue'
import { locale, t } from './i18n'
import { finishInitialPageLoading, pageLoading } from './data/pageLoading'
import { HomeContentKey } from './data/home'
import { readProjectListQuery, writeProjectListQuery } from './data/projectListQuery'
import { versionedTranslationUrl } from './content/translationConfig'
import { enterPage, installSiteMotion } from './motion/siteMotion'
import type { HomeContent } from './content/home'
import type { Locale } from './types'

const route = useRoute()
const ready = ref(false)
const siteCopy = inject(HomeContentKey)!
const isAdmin = computed(() => route.path === '/admin' || route.path.startsWith('/admin/'))
const activePage = computed(() => {
  if (route.path === '/about') return 'about'
  if (route.path === '/projects-list' || route.path.startsWith('/projects/')) return 'projects'
  if (route.path === '/') return 'home'
})
const projectListLocation = computed(() => ({
  name: 'projects-list',
  query: activePage.value === 'projects' ? writeProjectListQuery(readProjectListQuery(route.query)) : {}
}))
watch(() => typeof route.meta.titleKey === 'string' ? t(route.meta.titleKey) : undefined, title => {
  if (title) document.title = title
})
async function loadSiteCopy(requestedLocale: Locale) {
  const cache = siteCopy.value
  if (cache[requestedLocale] !== undefined) return
  try {
    const response = await fetch(versionedTranslationUrl(`/api/home?locale=${encodeURIComponent(requestedLocale)}`))
    if (!response.ok) return
    const { content } = await response.json() as { content: HomeContent | null }
    if (siteCopy.value === cache) cache[requestedLocale] = content
  } catch {
    // 继续显示已加载的文案或对应语言的默认文字。
  }
}
function loadPublicCopy() {
  if (isAdmin.value) return
  // 页脚各语言的手动文案随源内容返回，无需等待首页的自动翻译。
  void loadSiteCopy('zh-CN')
  if (locale.value !== 'zh-CN') void loadSiteCopy(locale.value)
}
watch([isAdmin, locale], loadPublicCopy)
onMounted(() => {
  loadPublicCopy()
  watch(isAdmin, (admin, _, onCleanup) => {
    const root = document.getElementById('app')
    if (!admin && root) onCleanup(installSiteMotion(root))
  }, { immediate: true, flush: 'post' })
  window.requestAnimationFrame(() => {
    finishInitialPageLoading()
    ready.value = true
  })
})
</script>

<template>
  <a class="skip-link" href="#main">{{ t('a11y.skip') }}</a>
  <header class="site-header">
    <div class="site-wrap">
      <SiteNavigation v-if="isAdmin" />
      <nav v-else class="site-nav" :aria-label="t('a11y.navigation')">
        <router-link to="/" :class="{ current: activePage === 'home' }"
          :aria-current="activePage === 'home' ? 'page' : undefined">MEIKEN’s Site</router-link>
        <router-link :to="projectListLocation" :class="{ current: activePage === 'projects' }"
          :aria-current="activePage === 'projects' ? 'page' : undefined">{{ t('common.projectList') }}</router-link>
        <router-link to="/about" :class="{ current: activePage === 'about' }"
          :aria-current="activePage === 'about' ? 'page' : undefined">{{ t('home.about') }}</router-link>
        <LocaleSwitcher :key="route.path" />
      </nav>
    </div>
  </header>
  <router-view v-slot="{ Component }">
    <component v-if="isAdmin" :is="Component" :key="route.path" />
    <Transition v-else :css="false" @enter="enterPage">
      <component :is="Component" :key="route.path" />
    </Transition>
  </router-view>
  <SiteFooter v-if="!isAdmin" />
  <transition name="loader-fade">
    <div v-if="ready && pageLoading" class="page-loading" role="status" aria-live="polite" :aria-label="t('a11y.pageLoading')">
      <span class="page-loading-bar" aria-hidden="true"></span>
    </div>
  </transition>
</template>
