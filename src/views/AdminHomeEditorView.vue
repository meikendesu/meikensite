<script setup lang="ts">
import { computed, inject, onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import CustomSelect from '../components/CustomSelect.vue'
import { HOME_CONTENT_FIELDS, FOOTER_CONTENT_FIELDS, PAGE_BANNER_SUBTITLE_FIELDS, type HomeContent } from '../content/home'
import { BACKGROUND_IMAGE_TYPES, MAX_BACKGROUND_BYTES, SITE_BACKGROUND_FIELDS, SITE_BANNER_IMAGE_FIELDS, SITE_IMAGE_FIELDS, siteBackgroundUrl, type SiteBackgroundSlot } from '../content/siteBackgrounds'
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
const lastBackground = ref<SiteBackgroundSlot | null>(null)
const backgroundMessage = ref('')
const backgroundError = ref('')
const footerLocale = ref<Locale>('zh-CN')
const footerLocaleOptions = LOCALE_OPTIONS.map(({ code, label }) => ({ value: code, label }))
const imageGroups = [
  {
    title: '卡片背景',
    id: 'admin-background-heading',
    kind: '背景',
    fields: SITE_BACKGROUND_FIELDS,
    help: '最新项目卡片自动使用最新已发布项目的封面。'
  },
  {
    title: '横幅右侧图片',
    id: 'admin-banner-image-heading',
    kind: '右侧图片',
    fields: SITE_BANNER_IMAGE_FIELDS,
    help: '每页独立设置，清除后隐藏。项目详情的封面铺满横幅。'
  }
] as const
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
  lastBackground.value = slot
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
    const label = SITE_IMAGE_FIELDS.find(({ key }) => key === slot)?.label
    const sideImage = SITE_BANNER_IMAGE_FIELDS.some(({ key }) => key === slot)
    const imageName = `${label}${sideImage ? '右侧图片' : '背景'}`
    backgroundMessage.value = file ? `${imageName}已更新。` : `${imageName}${sideImage ? '已清除。' : '已恢复默认。'}`
  } catch (requestError) {
    backgroundError.value = requestError instanceof Error ? requestError.message : '图片更新失败。'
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
      <h1>编辑首页文案与图片</h1>
      <router-link class="work-btn" to="/admin">返回管理页</router-link>
    </header>
    <p v-if="loading" class="form-message">正在加载首页文案…</p>
    <form v-else-if="editor" class="admin-panel admin-editor" @submit.prevent="saveContent">
      <p class="admin-help admin-translation-help">首页文案和各页横幅副标题按访客选择的语言自动翻译。</p>
      <div class="admin-fields-grid">
        <label v-for="field in HOME_CONTENT_FIELDS" :key="field.key">
          {{ field.label }}
          <input v-model.trim="editor[field.key]" :maxlength="field.maxLength" required />
        </label>
      </div>
      <section class="admin-about-facts" aria-labelledby="admin-banner-subtitles">
        <h2 id="admin-banner-subtitles">其他页面横幅副标题</h2>
        <div class="admin-fields-grid">
          <label v-for="field in PAGE_BANNER_SUBTITLE_FIELDS" :key="field.key">
            {{ field.label }}
            <input v-model.trim="editor[field.key]" :maxlength="field.maxLength" placeholder="留空使用默认文案" />
          </label>
        </div>
      </section>
      <section v-for="group in imageGroups" :key="group.id" class="admin-about-facts" :aria-labelledby="group.id">
        <h2 :id="group.id">{{ group.title }}</h2>
        <p class="admin-help">{{ group.help }}每张图片最多 10 MB，操作立即生效。</p>
        <div class="admin-fields-grid">
          <div v-for="{ key, label } in group.fields" :key="key">
            <strong>{{ label }}</strong>
            <img v-if="editor.backgrounds?.[key]" class="admin-cover-preview"
              :src="siteBackgroundUrl(key, editor.backgrounds[key])" :alt="`${label}${group.kind}预览`" loading="lazy" />
            <p v-else class="admin-help">{{ group.kind === '背景' ? '当前使用默认背景。' : '当前未设置图片。' }}</p>
            <div class="admin-form-actions">
              <label class="file-button">{{ updatingBackground === key ? '正在更新…' : `上传${group.kind}` }}
                <input type="file" :aria-label="`上传${label}${group.kind}`" :accept="BACKGROUND_IMAGE_TYPES.join(',')"
                  :disabled="saving || Boolean(updatingBackground)" @change="selectBackground(key, $event)" />
              </label>
              <button v-if="editor.backgrounds?.[key]" type="button" class="work-btn"
                :aria-label="group.kind === '背景' ? `恢复${label}默认背景` : `清除${label}右侧图片`"
                :disabled="saving || Boolean(updatingBackground)" @click="updateBackground(key, null)">
                {{ group.kind === '背景' ? '恢复默认' : '清除图片' }}
              </button>
            </div>
          </div>
        </div>
        <template v-if="group.fields.some(({ key }) => key === lastBackground)">
          <p v-if="backgroundMessage" class="form-message" role="status">{{ backgroundMessage }}</p>
          <p v-if="backgroundError" class="form-message error" role="alert">{{ backgroundError }}</p>
        </template>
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
