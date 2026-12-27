<script setup lang="ts">
import { computed, inject, nextTick, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import SiteBanner from '../components/SiteBanner.vue'
import { locale, t } from '../i18n'
import { ProjectStoreKey } from '../data/projects'
import { HomeContentKey } from '../data/home'
import type { HomePageContent } from '../content/home'
import { bannerBackgroundStyle, siteBackgroundUrl } from '../content/siteBackgrounds'
import AboutView from './AboutView.vue'
import ContactView from './ContactView.vue'

const store = inject(ProjectStoreKey)!
const homeContent = inject(HomeContentKey)!
const route = useRoute()
const router = useRouter()
const mounted = ref(false)
const latest = computed(() => store.listCategoryId.value === null && store.pagination.value.page === 1
  ? store.projects.value.find(project => project.published)
  : undefined)
const latestCover = computed(() => latest.value?.coverUrl || (latest.value?.slug === 'wawawa' ? '/images/wawawa-watch.webp' : null))
const backgrounds = computed(() => homeContent.value['zh-CN']?.backgrounds)
const error = ref('')
function homeText(key: keyof HomePageContent) {
  const saved = homeContent.value[locale.value]
  return (saved === undefined ? homeContent.value['zh-CN'] : saved)?.[key] ?? t(`home.${key}`)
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
</script>

<template>
  <main id="main" tabindex="-1" class="site-wrap public-main">
    <div id="home">
      <SiteBanner :title="homeText('bannerTitle')" :subtitle="homeText('bannerSubtitle')"
        :background="siteBackgroundUrl('homeBanner', backgrounds?.homeBanner)"
        :image="siteBackgroundUrl('homeBannerImage', backgrounds?.homeBannerImage)" />
    </div>
    <div class="home-tiles">
      <section id="projects" class="site-banner home-tile" aria-labelledby="latest-title"
        :style="bannerBackgroundStyle(latestCover) || { '--hero-image': 'none' }">
        <h2 id="latest-title">{{ homeText('latestProject') }}</h2>
        <p class="banner-subtitle">{{ latest?.name || homeText('noProjects') }}</p>
        <div class="banner-actions">
          <router-link v-if="latest" class="banner-button" :to="{ name: 'project-detail', params: { id: latest.slug } }">
            {{ homeText('viewLatest') }}<i class="fa-solid fa-arrow-right" aria-hidden="true"></i>
          </router-link>
          <router-link class="banner-button" to="/projects-list">
            <i class="fa-solid fa-grip" aria-hidden="true"></i>{{ homeText('browseProjects') }}
          </router-link>
        </div>
        <p v-if="error" class="banner-error" role="alert">{{ error }} <button type="button" @click="loadProjects">{{ t('common.retry') }}</button></p>
      </section>
      <section class="site-banner home-tile" aria-labelledby="about-tile-title"
        :style="bannerBackgroundStyle(siteBackgroundUrl('homeAbout', backgrounds?.homeAbout))">
        <h2 id="about-tile-title">{{ homeText('aboutTileTitle') }}</h2>
        <p class="banner-subtitle">{{ homeText('aboutTileSubtitle') }}</p>
        <div class="banner-actions">
          <router-link class="banner-button" to="/about">
            {{ homeText('viewAbout') }}<i class="fa-solid fa-arrow-right" aria-hidden="true"></i>
          </router-link>
        </div>
      </section>
    </div>
    <AboutView v-show="mounted && route.hash === '#about'" embedded />
    <ContactView v-show="mounted && route.hash === '#contact'" />
  </main>
</template>
