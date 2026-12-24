<script setup lang="ts">
import { computed, inject, onMounted, ref, watch } from 'vue'
import SiteBanner from '../components/SiteBanner.vue'
import SupportView from './SupportView.vue'
import { locale, t } from '../i18n'
import { AboutStoreKey } from '../data/about'
import { HomeContentKey } from '../data/home'
import { beginPageLoading } from '../data/pageLoading'
import { siteBackgroundUrl } from '../content/siteBackgrounds'

const store = inject(AboutStoreKey)!
const homeContent = inject(HomeContentKey)!
const backgrounds = computed(() => homeContent.value['zh-CN']?.backgrounds)
const bannerSubtitle = computed(() => homeContent.value[locale.value]?.aboutBannerSubtitle
  ?? homeContent.value['zh-CN']?.aboutBannerSubtitle ?? t('home.bannerSubtitle'))
defineProps<{ embedded?: boolean }>()
const loadError = ref('')
const content = computed(() => store.getAbout(locale.value))

async function loadContent() {
  const finishLoading = beginPageLoading()
  loadError.value = ''
  try {
    await store.loadAbout(locale.value)
  } catch (error) {
    loadError.value = error instanceof Error ? error.message : t('about.loadFailed')
  } finally {
    finishLoading()
  }
}

onMounted(loadContent)
watch(locale, loadContent)
</script>

<template>
  <component :is="embedded ? 'section' : 'main'" :id="embedded ? 'about' : 'main'"
    :class="embedded ? 'home-section about-section' : 'site-wrap public-main'" :tabindex="embedded ? undefined : -1">
    <SiteBanner v-if="!embedded" :title="t('home.about')" :subtitle="bannerSubtitle"
      :background="siteBackgroundUrl('aboutBanner', backgrounds?.aboutBanner)"
      :image="siteBackgroundUrl('aboutBannerImage', backgrounds?.aboutBannerImage)" />
    <h2 v-else>{{ t('home.about') }}</h2>
    <div class="content-columns">
      <div class="about-copy">
        <template v-if="content">
          <h2>{{ content.introHeading }}</h2>
          <p>{{ content.introParagraph1 }}</p>
          <p v-if="content.introParagraph2">{{ content.introParagraph2 }}</p>
          <h2 v-if="content.heroTitleLine1 || content.heroTitleLine2">{{ content.heroTitleLine1 }}{{ content.heroTitleLine2 }}</h2>
          <p v-if="content.heroCopy">{{ content.heroCopy }}</p>
          <dl v-if="content.facts.length" class="detail-facts">
            <div v-for="(fact, index) in content.facts" :key="`${index}-${fact.label}`">
              <dt>{{ fact.label }}</dt><dd>{{ fact.value }}</dd>
            </div>
          </dl>
          <router-link v-if="embedded" class="outline-button" to="/projects-list">{{ t('home.browseProjects') }}</router-link>
        </template>
        <p v-if="loadError" class="form-message error" role="alert">{{ loadError }} <button class="text-button" type="button" @click="loadContent">{{ t('common.retry') }}</button></p>
      </div>
      <SupportView v-if="!embedded" />
    </div>
  </component>
</template>
