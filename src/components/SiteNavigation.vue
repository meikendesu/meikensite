<script setup lang="ts">
import { useRoute } from 'vue-router'

const route = useRoute()
const adminItems = [
  { id: 'overview', label: '内容总览', to: '/admin' },
  { id: 'home', label: '首页文案', to: '/admin/home' },
  { id: 'about', label: '关于内容', to: '/admin/about' },
  { id: 'projects', label: '项目文章', to: '/admin#admin-projects' },
  { id: 'contact', label: '联系方式', to: '/admin#admin-contact' },
  { id: 'donation', label: '捐助方式', to: '/admin#admin-donation' }
]

function isSelected(id: string) {
  if (id === 'overview') return route.path === '/admin' && !route.hash
  if (id === 'about' || id === 'home') return route.path === `/admin/${id}`
  if (id === 'projects' && route.path.startsWith('/admin/projects/')) return true
  if (route.path.startsWith('/admin/methods/') && route.query.category === id) return true
  return route.hash === `#admin-${id}`
}
</script>

<template>
  <nav class="site-nav admin-nav" aria-label="管理导航">
    <router-link to="/">MEIKEN’s Site</router-link>
    <router-link v-for="item in adminItems" :key="item.id" :to="item.to"
      :class="{ current: isSelected(item.id) }"
      :aria-current="isSelected(item.id) ? (item.to.includes('#') ? 'location' : 'page') : undefined">
      {{ item.label }}
    </router-link>
  </nav>
</template>
