<script setup lang="ts">
import { inject, onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import { HOME_CONTENT_FIELDS, type HomeContent } from '../content/home'
import { adminApi, requireAdminSession } from '../data/adminApi'
import { HomeContentKey } from '../data/home'
import { beginPageLoading } from '../data/pageLoading'

const router = useRouter()
const homeContent = inject(HomeContentKey)!
const editor = ref<HomeContent | null>(null)
const error = ref('')
const loading = ref(true)
const saving = ref(false)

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
  if (!editor.value || saving.value) return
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
</script>

<template>
  <main id="main" tabindex="-1" class="shell page-shell admin-shell admin-editor-page">
    <header class="admin-header">
      <h1>编辑首页文案</h1>
      <router-link class="work-btn" to="/admin">返回管理页</router-link>
    </header>
    <p v-if="loading" class="form-message">正在加载首页文案…</p>
    <form v-else-if="editor" class="admin-panel admin-editor" @submit.prevent="saveContent">
      <p class="admin-help admin-translation-help">在这里编辑首页使用的简体中文文案。保存后立即发布，其他语言按访客选择自动翻译。</p>
      <div class="admin-fields-grid">
        <label v-for="field in HOME_CONTENT_FIELDS" :key="field.key">
          {{ field.label }}
          <input v-model.trim="editor[field.key]" :maxlength="field.maxLength" required />
        </label>
      </div>
      <div class="admin-form-actions">
        <router-link class="work-btn" to="/admin">取消</router-link>
        <button class="admin-primary" type="submit" :disabled="saving">{{ saving ? '正在保存…' : '保存首页文案' }}</button>
      </div>
      <p v-if="error" class="form-message error" role="alert">{{ error }}</p>
    </form>
    <p v-else-if="error" class="form-message error" role="alert">{{ error }}</p>
  </main>
</template>
