<script setup lang="ts">
import { computed, inject, onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import CustomSelect from '../components/CustomSelect.vue'
import { HOME_CONTENT_FIELDS, FOOTER_CONTENT_FIELDS, type HomeContent } from '../content/home'
import { BACKGROUND_IMAGE_TYPES, MAX_BACKGROUND_BYTES, SITE_BACKGROUND_FIELDS, siteBackgroundUrl, type SiteBackgroundSlot } from '../content/siteBackgrounds'
import { isLocale, LOCALE_OPTIONS } from '../content/translationConfig'
import { adminApi, requireAdminSession } from '../data/adminApi'
import { HomeContentKey } from '../data/home'
import { beginPageLoading } from '../data/pageLoading'
import type { Locale } from '../types'

const router = useRouter()
const homeContent = inject(HomeContentKey)!
const editor = ref<HomeContent | null>(null)
const error = ref('')
const loading = ref(true)
const saving = ref(false)
const updatingBackground = ref<SiteBackgroundSlot | null>(null)
const backgroundMessage = ref('')
const backgroundError = ref('')
const footerLocale = ref<Locale>('zh-CN')
const footerLocaleOptions = LOCALE_OPTIONS.map(({ code, label }) => ({ value: code, label }))
const footerCopy = computed(() => footerLocale.value === 'zh-CN'
  ? editor.value
  : editor.value?.footerTranslations?.[footerLocale.value])

function selectFooterLocale(value: string | number) {
  if (!editor.value || typeof value !== 'string' || !isLocale(value)) return
  if (value !== 'zh-CN') {
    const translations = (editor.value.footerTranslations ??= {})
    translations[value] ??= {}
  }
  footerLocale.value = value
}

onMounted(async () => {
  const finishLoading = beginPageLoading()
  try {
    if (!(await requireAdminSession(router))) return
    const { content } = await adminApi<{ content: HomeContent }>('/api/admin/home')
    editor.value = content
  } catch (requestError) {
    error.value = requestError instanceof Error ? requestError.message : '首页文案加载失败。'
  } finally {
    loading.value = false
    finishLoading()
  }
})

async function saveContent() {
  if (!editor.value || saving.value || updatingBackground.value) return
  error.value = ''
  saving.value = true
  try {
    const { content } = await adminApi<{ content: HomeContent }>('/api/admin/home', {
      method: 'POST',
      body: JSON.stringify(editor.value)
    })
    homeContent.value = { 'zh-CN': content }
    await router.push({ path: '/admin', query: { saved: 'home' } })
  } catch (requestError) {
    error.value = requestError instanceof Error ? requestError.message : '首页文案保存失败。'
  } finally {
    saving.value = false
  }
}

async function updateBackground(slot: SiteBackgroundSlot, file: File | null) {
  if (!editor.value || saving.value || updatingBackground.value) return
  backgroundMessage.value = ''
  backgroundError.value = ''
  if (file && (!BACKGROUND_IMAGE_TYPES.includes(file.type) || !file.size || file.size > MAX_BACKGROUND_BYTES)) {
    backgroundError.value = '请选择不超过 10 MB 的 JPG、PNG、WebP 或 AVIF 图片。'
    return
  }

  updatingBackground.value = slot
  try {
    const { content } = await adminApi<{ content: HomeContent }>(`/api/admin/site-backgrounds/${slot}`, file ? {
      method: 'PUT',
      headers: { 'content-type': file.type },
      body: file
    } : { method: 'DELETE' })
    editor.value.backgrounds = content.backgrounds
    homeContent.value = { ...homeContent.value, 'zh-CN': content }
    const label = SITE_BACKGROUND_FIELDS.find(({ key }) => key === slot)?.label
    backgroundMessage.value = file ? `${label}背景已更新。` : `${label}背景已恢复默认。`
  } catch (requestError) {
    backgroundError.value = requestError instanceof Error ? requestError.message : '背景更新失败。'
  } finally {
    updatingBackground.value = null
  }
}

function selectBackground(slot: SiteBackgroundSlot, event: Event) {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  input.value = ''
  if (file) void updateBackground(slot, file)
}
</script>

<template>
  <main id="main" tabindex="-1" class="shell page-shell admin-shell admin-editor-page">
    <header class="admin-header">
      <h1>编辑首页文案</h1>
      <router-link class="work-btn" to="/admin">返回管理页</router-link>
    </header>
    <p v-if="loading" class="form-message">正在加载首页文案…</p>
    <form v-else-if="editor" class="admin-panel admin-editor" @submit.prevent="saveContent">
      <p class="admin-help admin-translation-help">首页文案按访客选择的语言自动翻译。</p>
      <div class="admin-fields-grid">
        <label v-for="field in HOME_CONTENT_FIELDS" :key="field.key">
          {{ field.label }}
          <input v-model.trim="editor[field.key]" :maxlength="field.maxLength" required />
        </label>
      </div>
      <section class="admin-about-facts" aria-labelledby="admin-background-heading">
        <h2 id="admin-background-heading">卡片背景</h2>
        <p class="admin-help">每张图片最多 10 MB，上传或恢复默认后立即生效。最新项目卡片自动使用最新已发布项目的封面。</p>
        <div class="admin-fields-grid">
          <div v-for="{ key, label } in SITE_BACKGROUND_FIELDS" :key="key">
            <strong>{{ label }}</strong>
            <img v-if="editor.backgrounds?.[key]" class="admin-cover-preview"
              :src="siteBackgroundUrl(key, editor.backgrounds[key])" :alt="`${label}背景预览`" loading="lazy" />
            <p v-else class="admin-help">当前使用默认背景。</p>
            <div class="admin-form-actions">
              <label class="file-button">{{ updatingBackground === key ? '正在更新…' : '上传背景' }}
                <input type="file" :aria-label="`上传${label}背景`" :accept="BACKGROUND_IMAGE_TYPES.join(',')"
                  :disabled="saving || Boolean(updatingBackground)" @change="selectBackground(key, $event)" />
              </label>
              <button v-if="editor.backgrounds?.[key]" type="button" class="work-btn"
                :disabled="saving || Boolean(updatingBackground)" @click="updateBackground(key, null)">恢复默认</button>
            </div>
          </div>
        </div>
        <p v-if="backgroundMessage" class="form-message" role="status">{{ backgroundMessage }}</p>
        <p v-if="backgroundError" class="form-message error" role="alert">{{ backgroundError }}</p>
      </section>
      <section class="admin-about-facts" aria-labelledby="admin-footer-title">
        <h2 id="admin-footer-title">全站页脚</h2>
        <div class="admin-fields-grid">
          <label>
            页脚语言
            <CustomSelect :model-value="footerLocale" :options="footerLocaleOptions" aria-label="页脚语言"
              @update:model-value="selectFooterLocale" />
          </label>
        </div>
        <p class="admin-help">切换语言后可继续编辑，保存时会提交所有版本。其他语言的字段留空时沿用默认显示。</p>
        <div v-if="footerCopy" :key="footerLocale" class="admin-fields-grid">
          <label v-for="field in FOOTER_CONTENT_FIELDS" :key="field.key">
            {{ field.label }}
            <input v-model.trim="footerCopy[field.key]" :maxlength="field.maxLength"
              :required="footerLocale === 'zh-CN'" :lang="footerLocale" />
          </label>
        </div>
      </section>
      <div class="admin-form-actions">
        <router-link class="work-btn" to="/admin">取消</router-link>
        <button class="admin-primary" type="submit" :disabled="saving || Boolean(updatingBackground)">{{ saving ? '正在保存…' : '保存首页文案' }}</button>
      </div>
      <p v-if="error" class="form-message error" role="alert">{{ error }}</p>
    </form>
    <p v-else-if="error" class="form-message error" role="alert">{{ error }}</p>
  </main>
</template>
