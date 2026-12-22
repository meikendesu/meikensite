<script setup lang="ts">
import { computed, inject, nextTick, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import SiteBanner from '../components/SiteBanner.vue'
import { locale, t } from '../i18n'
import { ProjectStoreKey } from '../data/projects'
import { HomeContentKey } from '../data/home'
import { versionedTranslationUrl } from '../content/translationConfig'
import type { HomeContent } from '../content/home'
import AboutView from './AboutView.vue'
import ContactView from './ContactView.vue'

const store = inject(ProjectStoreKey)!
const homeContent = inject(HomeContentKey)!
const route = useRoute()
const router = useRouter()
const mounted = ref(false)
const latest = computed(() => store.projects.value.find(project => project.published))
const error = ref('')
function homeText(key: keyof HomeContent) {
  const saved = homeContent.value[locale.value]
  return (saved === undefined ? homeContent.value['zh-CN'] : saved)?.[key] ?? t(`home.${key}`)
}

async function loadHomeCopy() {
  const requestedLocale = locale.value
  if (homeContent.value[requestedLocale] !== undefined) return
  try {
    const response = await fetch(versionedTranslationUrl(`/api/home?locale=${encodeURIComponent(requestedLocale)}`))
    if (!response.ok) return
    const { content } = await response.json() as { content: HomeContent | null }
    if (locale.value === requestedLocale) homeContent.value[requestedLocale] = content
  } catch {
    // 翻译暂时不可用时，保留已加载的源文案。
  }
}

async function loadProjects() {
  error.value = ''
  try {
    await store.loadProjects(1)
  } catch (requestError) {
    error.value = requestError instanceof Error ? requestError.message : t('projects.listLoadFailed')
  }
}

onMounted(async () => {
  const initialHash = route.hash
  // 服务器无法读取旧书签的片段，水合之后转到新的捐助位置。
  if (initialHash === '#support') {
    await router.replace({ path: '/about', query: route.query, hash: '#support' })
    return
  }
  mounted.value = true
  void loadProjects()
  void loadHomeCopy()
  // 旧链接通过 URL 片段展开区块，待水合完成后再定位。
  if (['#about', '#contact'].includes(initialHash)) {
    await nextTick()
    if (route.hash === initialHash) document.getElementById(initialHash.slice(1))?.scrollIntoView()
  }
})
watch(() => route.hash, hash => {
  if (route.path === '/' && hash === '#support') {
    void router.replace({ path: '/about', query: route.query, hash })
  }
})
watch(locale, loadProjects)
watch(locale, loadHomeCopy)
</script>

<template>
  <main id="main" tabindex="-1" class="site-wrap public-main">
    <div id="home">
      <SiteBanner :title="homeText('bannerTitle')" :subtitle="homeText('bannerSubtitle')" />
    </div>
    <div class="home-tiles">
      <section id="projects" class="site-banner home-tile" aria-labelledby="latest-title">
        <h2 id="latest-title">{{ homeText('latestProject') }}</h2>
        <p class="banner-subtitle">{{ latest?.name || homeText('noProjects') }}</p>
        <div class="banner-actions">
          <router-link v-if="latest" class="banner-button" :to="{ name: 'project-detail', params: { id: latest.slug } }">{{ homeText('viewLatest') }}</router-link>
          <router-link class="banner-button" to="/projects-list">{{ homeText('browseProjects') }}</router-link>
        </div>
        <p v-if="error" class="banner-error" role="alert">{{ error }} <button type="button" @click="loadProjects">{{ t('common.retry') }}</button></p>
      </section>
      <section class="site-banner home-tile" aria-labelledby="about-tile-title">
        <h2 id="about-tile-title">{{ homeText('aboutTileTitle') }}</h2>
        <p class="banner-subtitle">{{ homeText('aboutTileSubtitle') }}</p>
        <div class="banner-actions">
          <router-link class="banner-button" to="/about">{{ homeText('viewAbout') }}</router-link>
        </div>
      </section>
    </div>
    <AboutView v-show="mounted && route.hash === '#about'" embedded />
    <ContactView v-show="mounted && route.hash === '#contact'" />
  </main>
</template>
