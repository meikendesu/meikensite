<script setup lang="ts">
import { inject, onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import { adminApi, requireAdminSession } from '../data/adminApi'
import { beginPageLoading } from '../data/pageLoading'
import { ProjectStoreKey } from '../data/projects'
import type { ProjectCategory } from '../types'

const router = useRouter()
const projectStore = inject(ProjectStoreKey)!
const categories = ref<ProjectCategory[] | null>(null)
const editingId = ref<number | null>(null)
const name = ref('')
const loading = ref(true)
const busy = ref(false)
const message = ref('')
const error = ref('')
const nameInput = ref<HTMLInputElement | null>(null)

async function loadCategories() {
  const data = await adminApi<{ categories: ProjectCategory[] }>('/api/admin/categories')
  categories.value = data.categories
}

onMounted(async () => {
  const finishLoading = beginPageLoading()
  try {
    if (await requireAdminSession(router)) await loadCategories()
  } catch (requestError) {
    error.value = requestError instanceof Error ? requestError.message : '分类加载失败。'
  } finally {
    loading.value = false
    finishLoading()
  }
})

function editCategory(category: ProjectCategory | null) {
  editingId.value = category?.id ?? null
  name.value = category?.name ?? ''
  message.value = ''
  error.value = ''
  nameInput.value?.focus()
}

async function changeCategory(path: string, options: RequestInit, success: string) {
  if (busy.value) return
  busy.value = true
  message.value = ''
  error.value = ''
  try {
    await adminApi(path, options)
    projectStore.invalidateProjects()
    message.value = success
    editingId.value = null
    name.value = ''
    await loadCategories()
  } catch (requestError) {
    error.value = requestError instanceof Error ? requestError.message : '分类操作失败。'
  } finally {
    busy.value = false
  }
}

function saveCategory() {
  return changeCategory('/api/admin/categories', {
    method: 'POST',
    body: JSON.stringify({ id: editingId.value, name: name.value })
  }, editingId.value === null ? '分类已添加。' : '分类已更新。')
}

function deleteCategory(category: ProjectCategory) {
  const details = category.projectCount ? `关联的 ${category.projectCount} 个项目将设为未分类。` : ''
  if (!window.confirm(`删除分类“${category.name}”？${details}`)) return
  return changeCategory(`/api/admin/categories/${category.id}`, { method: 'DELETE' }, '分类已删除。')
}
</script>

<template>
  <main id="main" tabindex="-1" class="shell page-shell admin-shell admin-editor-page">
    <header class="admin-header">
      <h1>分类管理</h1>
      <router-link class="work-btn" to="/admin">返回管理页</router-link>
    </header>
    <p v-if="loading" class="form-message">正在加载分类…</p>
    <section v-else-if="categories" class="admin-panel">
      <form class="admin-editor" @submit.prevent="saveCategory">
        <label>
          分类名称
          <input ref="nameInput" v-model.trim="name" maxlength="60" :disabled="busy" required />
        </label>
        <div class="admin-form-actions">
          <button v-if="editingId !== null" class="work-btn" type="button" :disabled="busy" @click="editCategory(null)">取消编辑</button>
          <button class="admin-primary" type="submit" :disabled="busy || !name">
            {{ editingId === null ? '添加分类' : '保存分类' }}
          </button>
        </div>
      </form>
      <div v-if="categories.length" class="admin-project-list">
        <article v-for="category in categories" :key="category.id">
          <div><strong>{{ category.name }}</strong><small>{{ category.projectCount }} 个项目</small></div>
          <div class="admin-list-actions">
            <button type="button" :disabled="busy" @click="editCategory(category)">编辑</button>
            <button class="danger" type="button" :disabled="busy" @click="deleteCategory(category)">删除</button>
          </div>
        </article>
      </div>
      <p v-else class="form-message">暂无分类。</p>
    </section>
    <p v-if="message" class="form-message" role="status">{{ message }}</p>
    <p v-if="error" class="form-message error" role="alert">{{ error }}</p>
  </main>
</template>
