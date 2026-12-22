<script setup lang="ts">
import { computed, inject, nextTick, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import SiteBanner from '../components/SiteBanner.vue'
import { locale, t } from '../i18n'
import { ProjectStoreKey } from '../data/projects'
import AboutView from './AboutView.vue'
import ContactView from './ContactView.vue'

const store = inject(ProjectStoreKey)!
const route = useRoute()
const router = useRouter()
const mounted = ref(false)
const latest = computed(() => store.projects.value.find(project => project.published))
const error = ref('')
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
      <SiteBanner :title="t('home.bannerTitle')" :subtitle="t('home.bannerSubtitle')" />
    </div>
    <div class="home-tiles">
      <section id="projects" class="site-banner home-tile" aria-labelledby="latest-title">
        <h2 id="latest-title">{{ t('home.latestProject') }}</h2>
        <p class="banner-subtitle">{{ latest?.name || t('home.noProjects') }}</p>
        <div class="banner-actions">
          <router-link v-if="latest" class="banner-button" :to="{ name: 'project-detail', params: { id: latest.slug } }">{{ t('home.viewLatest') }}</router-link>
          <router-link class="banner-button" to="/projects-list">{{ t('home.browseProjects') }}</router-link>
        </div>
        <p v-if="error" class="banner-error" role="alert">{{ error }} <button type="button" @click="loadProjects">{{ t('common.retry') }}</button></p>
      </section>
      <section class="site-banner home-tile" aria-labelledby="about-tile-title">
        <h2 id="about-tile-title">{{ t('home.aboutTileTitle') }}</h2>
        <p class="banner-subtitle">{{ t('home.aboutTileSubtitle') }}</p>
        <div class="banner-actions">
          <router-link class="banner-button" to="/about">{{ t('home.viewAbout') }}</router-link>
        </div>
      </section>
    </div>
    <AboutView v-show="mounted && route.hash === '#about'" embedded />
    <ContactView v-show="mounted && route.hash === '#contact'" />
  </main>
</template>
