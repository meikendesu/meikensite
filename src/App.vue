<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import SiteNavigation from './components/SiteNavigation.vue'
import SiteFooter from './components/SiteFooter.vue'
import LocaleSwitcher from './components/LocaleSwitcher.vue'
import { locale, t } from './i18n'
import { finishInitialPageLoading, pageLoading } from './data/pageLoading'

const route = useRoute()
const ready = ref(false)
const isAdmin = computed(() => route.path === '/admin' || route.path.startsWith('/admin/'))
const activePage = computed(() => {
  if (route.path === '/about') return 'about'
  if (route.path === '/projects-list' || route.path.startsWith('/projects/')) return 'projects'
  if (route.path === '/') return 'home'
})
watch(locale, () => {
  if (typeof route.meta.titleKey === 'string') document.title = t(route.meta.titleKey)
})
onMounted(() => window.requestAnimationFrame(() => {
  finishInitialPageLoading()
  ready.value = true
}))
</script>

<template>
  <a class="skip-link" href="#main">{{ t('a11y.skip') }}</a>
  <header class="site-header">
    <div class="site-wrap">
      <SiteNavigation v-if="isAdmin" />
      <nav v-else class="site-nav" :aria-label="t('a11y.navigation')">
        <router-link to="/" :class="{ current: activePage === 'home' }"
          :aria-current="activePage === 'home' ? 'page' : undefined">MEIKEN’s Site</router-link>
        <router-link to="/projects-list" :class="{ current: activePage === 'projects' }"
          :aria-current="activePage === 'projects' ? 'page' : undefined">{{ t('common.projectList') }}</router-link>
        <router-link to="/about" :class="{ current: activePage === 'about' }"
          :aria-current="activePage === 'about' ? 'page' : undefined">{{ t('home.about') }}</router-link>
        <LocaleSwitcher :key="route.path" />
      </nav>
    </div>
  </header>
  <router-view v-slot="{ Component }">
    <component :is="Component" :key="route.path" />
  </router-view>
  <SiteFooter v-if="!isAdmin" />
  <transition name="loader-fade">
    <div v-if="ready && pageLoading" class="page-loading" role="status" aria-live="polite" :aria-label="t('a11y.pageLoading')">
      <span class="page-loading-ring" aria-hidden="true"></span>
    </div>
  </transition>
</template>
