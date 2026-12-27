<script setup lang="ts">
import { bannerBackgroundStyle } from '../content/siteBackgrounds'

defineProps<{ title: string; subtitle?: string; image?: string; background?: string }>()
</script>

<template>
  <section class="site-banner banner-hero" :class="{ 'has-banner-background': background }" :style="bannerBackgroundStyle(background)">
    <span class="banner-art" aria-hidden="true"></span>
    <div>
      <h1>{{ title }}</h1>
      <p v-if="subtitle" class="banner-subtitle">{{ subtitle }}</p>
    </div>
    <div v-if="image" class="banner-square">
      <img class="banner-side-image" :src="image" alt="" decoding="async" />
    </div>
  </section>
</template>
