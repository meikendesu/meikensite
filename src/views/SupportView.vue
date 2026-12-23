<script setup lang="ts">
import { computed, inject, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { locale, t } from '../i18n'
import { SiteMethodStoreKey } from '../data/siteMethods'
import type { SiteMethod } from '../types'
import { beginPageLoading } from '../data/pageLoading'
import DonationMethodRow from '../components/DonationMethodRow.vue'

const store = inject(SiteMethodStoreKey)!
const methods = computed(() => store.methods.value.filter((method) => method.category === 'donation'))
const note = ref('')
const show = ref(false)
const activeQr = ref<SiteMethod | null>(null)
const dialog = ref<HTMLDialogElement | null>(null)
async function openQr(method: SiteMethod) {
  activeQr.value = method
  await nextTick()
  dialog.value?.showModal()
}
let timer: ReturnType<typeof setTimeout> | undefined

function showNote(message: string) {
  note.value = message
  show.value = true
  if (timer) clearTimeout(timer)
  timer = setTimeout(() => (show.value = false), 3200)
}

async function useMethod(method: SiteMethod) {
  if (method.actionType === 'link') {
    window.open(method.value, '_blank', 'noopener,noreferrer')
    return
  }
  try {
    await navigator.clipboard.writeText(method.value)
    showNote(`${method.name} ${t('support.addressCopied')}`)
  } catch {
    showNote(t('support.copyFailed'))
  }
}

async function loadMethods(force = false) {
  const finishPageLoading = beginPageLoading()
  try {
    await store.loadMethods('donation', force)
  } catch (requestError) {
    showNote(requestError instanceof Error ? requestError.message : t('support.loadFailed'))
  } finally {
    finishPageLoading()
  }
}

onMounted(() => loadMethods())
watch(locale, () => loadMethods(true))
onBeforeUnmount(() => {
  if (timer) clearTimeout(timer)
})
</script>

<template>
  <aside id="support" class="support-section" aria-labelledby="support-heading">
    <h2 id="support-heading">{{ t('support.title') }}</h2>
    <div class="payment-list">
      <DonationMethodRow v-for="method in methods" :key="method.id" :method="method"
        @qr="openQr(method)" @activate="useMethod(method)" />
    </div>

    <dialog ref="dialog" class="qr-modal" :aria-label="t('support.qrCode')" @close="activeQr = null" @click="($event.target === dialog) && dialog?.close()">
      <template v-if="activeQr">
      <div class="qr-modal-box">
        <button class="dialog-close" type="button" :aria-label="t('common.close')" @click="dialog?.close()"><i class="fa-solid fa-xmark" aria-hidden="true"></i></button>
        <img class="qr-modal-img" :src="`/api/site-methods/${activeQr.id}/qr`" :alt="`${activeQr.name} ${t('support.qrCode')}`" />
        <p class="qr-modal-title">{{ activeQr.name }}</p>
      </div>
      </template>
    </dialog>
    <div class="support-note" :class="{ show }" role="status" aria-live="polite">{{ note }}</div>
  </aside>
</template>
