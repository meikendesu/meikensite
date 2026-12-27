<script setup lang="ts">
import { ref, computed } from 'vue'
import { locale, setLocale, t } from '../i18n'
import { beginPageLoading } from '../data/pageLoading'
import { LOCALE_OPTIONS as options } from '../content/translationConfig'
import type { Locale } from '../types'

const current = computed(() => options.find((o) => o.code === locale.value) || options[0])
const trigger = ref<HTMLButtonElement | null>(null)
const open = ref(false)
const switching = ref(false)
const error = ref('')

function toggle() {
  open.value = !open.value
}
function closeMenu(restoreFocus = false) {
  open.value = false
  if (restoreFocus) trigger.value?.focus()
}
async function choose(code: Locale) {
  if (switching.value) return
  const finishLoading = beginPageLoading()
  switching.value = true
  error.value = ''
  try {
    await setLocale(code)
    closeMenu(true)
  } catch (requestError) {
    error.value = requestError instanceof Error ? requestError.message : t('language.failed')
  } finally {
    switching.value = false
    finishLoading()
  }
}
</script>

<template>
  <div class="locale-switcher" :class="{ open }">
    <div v-if="open" class="lang-backdrop" @click="open = false"></div>
    <button
      ref="trigger"
      class="locale-switcher-trigger"
      type="button"
      :aria-label="t('language.label')"
      aria-controls="site-language-menu"
      :aria-expanded="open"
      @click="toggle"
      @keydown.esc="closeMenu(true)"
    >
      <i class="fa-solid fa-globe" aria-hidden="true"></i>
      <span class="locale-full" :lang="current.code">{{ current.label }}</span>
      <span class="locale-short" aria-hidden="true">{{ current.short }}</span>
      <i class="fa-solid fa-chevron-down" aria-hidden="true"></i>
    </button>
    <Transition name="dropdown-pop">
      <div
        v-show="open"
        id="site-language-menu"
        class="locale-switcher-menu"
        role="group"
        :aria-label="t('language.label')"
        @keydown.esc="closeMenu(true)"
      >
        <button
          v-for="o in options"
          :key="o.code"
          type="button"
          :lang="o.code"
          :aria-pressed="locale === o.code"
          :disabled="switching"
          :class="{ active: locale === o.code }"
          @click="choose(o.code)"
        >
          {{ o.label }}
        </button>
        <p v-if="error" class="locale-switcher-error" role="alert">{{ error }}</p>
      </div>
    </Transition>
  </div>
</template>
