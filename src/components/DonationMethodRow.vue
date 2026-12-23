<script setup lang="ts">
import { computed } from 'vue'
import { t } from '../i18n'
import type { SiteMethod } from '../types'

const props = defineProps<{
  method: Pick<SiteMethod, 'name' | 'description' | 'icon' | 'value' | 'qrEnabled'> & { actionType: string }
}>()
defineEmits<{ qr: []; activate: [] }>()

const available = computed(() => Boolean(props.method.value.trim()) && !props.method.value.includes('待填写'))
const opensLink = computed(() => props.method.actionType === 'link')
const qrLabel = computed(() => `${t('support.showQr')} · ${props.method.name}`)
const actionLabel = computed(() => `${t(opensLink.value ? 'common.open' : 'common.copy')} · ${props.method.name}`)
</script>

<template>
  <article class="payment-card">
    <div class="payment-heading">
      <span class="payment-icon" aria-hidden="true"><i :class="method.icon"></i></span>
      <div><h3>{{ method.name }}</h3><p v-if="method.description">{{ method.description }}</p></div>
    </div>
    <div v-if="available" class="payment-actions">
      <button v-if="method.qrEnabled" class="qr-show-btn" type="button" :title="qrLabel" :aria-label="qrLabel" @click="$emit('qr')">
        <i class="fa-solid fa-qrcode" aria-hidden="true"></i>
      </button>
      <button class="payment-action-btn" type="button" :title="actionLabel" :aria-label="actionLabel" @click="$emit('activate')">
        <i :class="opensLink ? 'fa-solid fa-arrow-up-right-from-square' : 'fa-regular fa-copy'" aria-hidden="true"></i>
      </button>
    </div>
  </article>
</template>
