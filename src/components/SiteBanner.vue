<script setup lang="ts">
defineProps<{ title: string; subtitle?: string; image?: string | null; imageAlt?: string }>()
</script>

<template>
  <section class="site-banner banner-hero">
    <div>
      <h1>{{ title }}</h1>
      <p v-if="subtitle" class="banner-subtitle">{{ subtitle }}</p>
    </div>
    <div class="banner-square">
      <img v-if="image" class="project-detail-cover" :src="image" :alt="imageAlt || ''" decoding="async" />
      <span v-else aria-hidden="true">IMAGE</span>
    </div>
  </section>
</template>
