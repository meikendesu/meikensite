<script setup lang="ts">
import { computed, inject, onMounted, ref } from 'vue'
import { useRoute } from 'vue-router'
import { SiteMethodStoreKey } from '../data/siteMethods'
import { locale, t } from '../i18n'
import { HomeContentKey } from '../data/home'
import { DEFAULT_FOOTER_CONTENT } from '../content/home'
import type { SiteMethod } from '../types'

const store = inject(SiteMethodStoreKey)!
const route = useRoute()
const notice = ref('')
const siteCopy = inject(HomeContentKey)!
const footer = computed(() => siteCopy.value['zh-CN'] ?? siteCopy.value[locale.value] ?? DEFAULT_FOOTER_CONTENT)
const credit = computed(() => footer.value.footerCredit === DEFAULT_FOOTER_CONTENT.footerCredit
  ? t('home.footerCredit')
  : footer.value.footerCredit)
const social = computed(() => store.methods.value.filter(method => method.category === 'contact' && method.enabled).map(method => ({
  method,
  label: method.name,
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

async function loadContacts() {
  if (route.path === '/') return // 首页由联系方式区载入。
  try {
    await store.loadMethods('contact')
  } catch {
    // 完整联系方式区会显示加载失败提示。
  }
}
onMounted(loadContacts)
</script>

<template>
  <footer class="site-footer">
    <div class="site-wrap">
      <h2>{{ footer.footerTitle }}</h2>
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
        <p class="copyright" style="overflow-wrap: anywhere">{{ credit }}<br />{{ footer.footerCopyright }}</p>
      </div>
      <p v-if="notice" class="form-message" role="status">{{ notice }}</p>
    </div>
  </footer>
</template>
