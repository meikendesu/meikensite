<script setup lang="ts">
import { computed, inject, onMounted, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { SiteMethodStoreKey } from '../data/siteMethods'
import { locale, t } from '../i18n'
import type { SiteMethod } from '../types'
import LocaleSwitcher from './LocaleSwitcher.vue'

const store = inject(SiteMethodStoreKey)!
const route = useRoute()
const notice = ref('')
const social = computed(() => store.methods.value.filter(method => method.category === 'contact' && method.enabled).map(method => ({
  method,
  label: method.description || method.name,
  icon: method.icon || 'fa-solid fa-link',
  href: method.actionType === 'email' ? `mailto:${method.value}` : method.actionType === 'link' ? method.value : undefined
})))

async function copy(method: SiteMethod) {
  try {
    await navigator.clipboard.writeText(method.value)
    notice.value = t('common.copied')
  } catch {
    notice.value = t('contact.copyFailed')
  }
}

async function loadContacts(force = false) {
  if (route.path === '/') return // 首页由联系方式区载入。
  try {
    await store.loadMethods('contact', force)
  } catch {
    // 完整联系方式区会显示加载失败提示。
  }
}
onMounted(() => loadContacts())
watch(locale, () => loadContacts(true))
</script>

<template>
  <footer class="site-footer">
    <div class="site-wrap">
      <h2>FOLLOW ME</h2>
      <div class="footer-row">
        <div class="social-links">
          <template v-for="item in social" :key="item.method.methodKey">
            <a v-if="item.href" :href="item.href" :aria-label="item.label" :title="item.label"
              :target="item.method.actionType === 'link' ? '_blank' : undefined"
              :rel="item.method.actionType === 'link' ? 'noopener noreferrer' : undefined">
              <i :class="item.icon" aria-hidden="true"></i>
            </a>
            <button v-else type="button" :aria-label="item.label" :title="item.label" @click="copy(item.method)">
              <i :class="item.icon" aria-hidden="true"></i>
            </button>
          </template>
        </div>
        <p class="copyright">{{ t('home.footerCredit') }}<br />©2027 MEIKEN. All rights reserved.</p>
      </div>
      <div class="footer-tools">
        <router-link to="/#contact">{{ t('home.contact') }}</router-link>
        <router-link to="/about#support">{{ t('home.support') }}</router-link>
        <LocaleSwitcher />
      </div>
      <p v-if="notice" class="form-message" role="status">{{ notice }}</p>
    </div>
  </footer>
</template>
