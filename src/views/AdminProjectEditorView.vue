<script setup lang="ts">
import { computed, inject, nextTick, onMounted, onUnmounted, reactive, ref } from 'vue'
import MarkdownIt from 'markdown-it'
import { useRoute, useRouter } from 'vue-router'
import { adminApi, requireAdminSession, uploadProjectCover, uploadProjectExecutable } from '../data/adminApi'
import CustomSelect from '../components/CustomSelect.vue'
import type { Project, ProjectCategory } from '../types'
import { beginPageLoading } from '../data/pageLoading'
import { ProjectStoreKey } from '../data/projects'

const route = useRoute()
const router = useRouter()
const projectStore = inject(ProjectStoreKey)!
const status = ref('loading')
const error = ref('')
const markdownInput = ref(null)
const executableInput = ref<HTMLInputElement | null>(null)
const selectedExecutable = ref<File | null>(null)
const removeExecutable = ref(false)
const coverInput = ref<HTMLInputElement | null>(null)
const selectedCover = ref<File | null>(null)
const selectedCoverPreview = ref('')
const removeCover = ref(false)
const saving = ref(false)
const headingLevel = ref('')
const categories = ref<ProjectCategory[]>([])
const categoryOptions = computed(() => [
  { value: 0, label: '未分类' },
  ...categories.value.map(({ id, name }) => ({ value: id, label: name }))
])
const today = new Date().toISOString().slice(0, 10)
const editor = reactive({
  id: null as number | null,
  slug: '',
  tag: '',
  categoryId: null as number | null,
  title: '',
  bannerSubtitle: '',
  description: '',
  markdown: '',
  published: false,
  publishedAt: today,
  updatedAt: today
})
const existingExecutable = reactive({
  hasFile: false,
  fileName: '',
  size: null as number | null,
  uploadedAt: ''
})
const existingCover = reactive({
  hasFile: false,
  url: '',
  fileName: '',
  size: null as number | null,
  uploadedAt: ''
})
const md = new MarkdownIt({ html: false, linkify: true })
const preview = computed(() => md.render(editor.markdown || ''))
const isEditing = computed(() => Boolean(route.params.id))
const headingOptions = [
  { value: 1, label: '一级标题' },
  { value: 2, label: '二级标题' },
  { value: 3, label: '三级标题' }
]

async function loadEditor() {
  const finishPageLoading = beginPageLoading()
  try {
    if (!(await requireAdminSession(router))) return
    const [categoryData, projectData] = await Promise.all([
      adminApi<{ categories: ProjectCategory[] }>('/api/admin/categories'),
      isEditing.value ? adminApi<{ projects: Project[] }>('/api/admin/projects') : null
    ])
    categories.value = categoryData.categories
    if (isEditing.value) {
      const id = Number(route.params.id)
      if (!Number.isInteger(id) || id < 1) throw new Error('项目 ID 无效。')
      const project = projectData?.projects.find((item) => item.id === id)
      if (!project) throw new Error('项目不存在或已被删除。')
      Object.assign(editor, {
        id: project.id,
        slug: project.slug,
        tag: project.tag,
        categoryId: project.categoryId ?? null,
        title: project.name,
        bannerSubtitle: project.bannerSubtitle ?? '',
        description: project.desc,
        markdown: project.markdown,
        published: project.published,
        publishedAt: project.publishedAt,
        updatedAt: project.updatedAt
      })
      Object.assign(existingExecutable, {
        hasFile: project.hasExecutable,
        fileName: project.executableFileName || '',
        size: project.executableSize,
        uploadedAt: project.executableUploadedAt || ''
      })
      Object.assign(existingCover, {
        hasFile: project.hasCover,
        url: project.coverUrl || '',
        fileName: project.coverFileName || '',
        size: project.coverSize,
        uploadedAt: project.coverUploadedAt || ''
      })
    }
    status.value = 'ready'
  } catch (requestError) {
    error.value = requestError.message
    status.value = 'error'
  } finally {
    finishPageLoading()
  }
}

async function saveProject() {
  error.value = ''
  if (editor.updatedAt < editor.publishedAt) {
    error.value = '更新日期不能早于发布日期。'
    return
  }
  saving.value = true
  let metadataSaved = false
  try {
    const result = await adminApi<{ id: number }>('/api/admin/projects', {
      method: 'POST',
      body: JSON.stringify(editor)
    })
    editor.id = result.id
    metadataSaved = true
    if (selectedCover.value) {
      await uploadProjectCover(result.id, selectedCover.value)
    } else if (removeCover.value) {
      await adminApi(`/api/admin/projects/${result.id}/cover`, { method: 'DELETE' })
    }
    if (selectedExecutable.value) {
      await uploadProjectExecutable(result.id, selectedExecutable.value)
    } else if (removeExecutable.value) {
      await adminApi(`/api/admin/projects/${result.id}/executable`, { method: 'DELETE' })
    }
    await router.push({ path: '/admin', query: { saved: 'project' } })
  } catch (requestError) {
    const message = requestError instanceof Error ? requestError.message : '项目保存失败。'
    error.value = metadataSaved ? `项目内容已保存，但资源处理失败：${message}` : message
  } finally {
    if (metadataSaved) projectStore.invalidateProjects()
    saving.value = false
  }
}

function revokeCoverPreview() {
  if (selectedCoverPreview.value) URL.revokeObjectURL(selectedCoverPreview.value)
  selectedCoverPreview.value = ''
}

function selectCover(event: Event) {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  if (!file) return
  if (!['image/jpeg', 'image/png', 'image/webp', 'image/avif'].includes(file.type)) {
    error.value = '封面仅支持 JPG、PNG、WebP 或 AVIF 图片。'
    input.value = ''
    return
  }
  if (file.size < 1) {
    error.value = '封面图片不能为空。'
    input.value = ''
    return
  }
  if (file.size > 10_000_000) {
    error.value = '请选择不超过 10 MB 的封面图片。'
    input.value = ''
    return
  }
  revokeCoverPreview()
  selectedCover.value = file
  selectedCoverPreview.value = URL.createObjectURL(file)
  removeCover.value = false
  error.value = ''
}

function clearCoverSelection() {
  selectedCover.value = null
  revokeCoverPreview()
  if (coverInput.value) coverInput.value.value = ''
}

function markCoverForRemoval() {
  clearCoverSelection()
  removeCover.value = true
}

function selectExecutable(event: Event) {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  if (!file) return
  if (file.size < 1) {
    error.value = '项目文件不能为空。'
    input.value = ''
    return
  }
  if (file.size > 100_000_000) {
    error.value = '请选择不超过 100 MB 的项目文件。'
    input.value = ''
    return
  }
  selectedExecutable.value = file
  removeExecutable.value = false
  error.value = ''
}

function clearExecutableSelection() {
  selectedExecutable.value = null
  if (executableInput.value) executableInput.value.value = ''
}

function markExecutableForRemoval() {
  clearExecutableSelection()
  removeExecutable.value = true
}

function formatFileSize(size: number | null) {
  if (!size || size < 1) return '0 B'
  if (size < 1024) return `${size} B`
  if (size < 1024 * 1024) return `${(size / 1024).toFixed(1)} KB`
  return `${(size / (1024 * 1024)).toFixed(1)} MB`
}

function importMarkdown(event) {
  const file = event.target.files?.[0]
  if (!file) return
  if (!file.name.toLowerCase().endsWith('.md') || file.size > 400000) {
    error.value = '请选择不超过 400 KB 的 Markdown 文件。'
    event.target.value = ''
    return
  }
  const reader = new FileReader()
  reader.onload = () => {
    editor.markdown = String(reader.result || '')
    if (!editor.title) editor.title = file.name.replace(/\.md$/i, '')
  }
  reader.readAsText(file)
  event.target.value = ''
}

async function replaceSelection(before, after = '', placeholder = '文本') {
  const input = markdownInput.value
  if (!input) return
  const start = input.selectionStart
  const end = input.selectionEnd
  const selected = editor.markdown.slice(start, end) || placeholder
  editor.markdown = `${editor.markdown.slice(0, start)}${before}${selected}${after}${editor.markdown.slice(end)}`
  await nextTick()
  input.focus()
  input.setSelectionRange(start + before.length, start + before.length + selected.length)
}

async function insertBlock(content) {
  const input = markdownInput.value
  if (!input) return
  const start = input.selectionStart
  const end = input.selectionEnd
  const before = editor.markdown.slice(0, start)
  const after = editor.markdown.slice(end)
  const prefix = before && !before.endsWith('\n') ? '\n' : ''
  const suffix = after && !after.startsWith('\n') ? '\n' : ''
  editor.markdown = `${before}${prefix}${content}${suffix}${after}`
  await nextTick()
  input.focus()
  input.setSelectionRange(start + prefix.length, start + prefix.length + content.length)
}

function insertHeading() {
  if (!headingLevel.value) return
  insertBlock(`${'#'.repeat(Number(headingLevel.value))} 标题`)
  headingLevel.value = ''
}

function selectHeading(value) {
  headingLevel.value = value
  insertHeading()
}

function insertList(ordered = false) {
  const input = markdownInput.value
  const selected = input ? editor.markdown.slice(input.selectionStart, input.selectionEnd).trim() : ''
  const lines = (selected || '列表项').split('\n')
  insertBlock(lines.map((line, index) => `${ordered ? `${index + 1}.` : '-'} ${line}`).join('\n'))
}

onMounted(loadEditor)
onUnmounted(revokeCoverPreview)
</script>

<template>
  <main id="main" tabindex="-1" class="shell page-shell admin-shell admin-editor-page">
    <header v-if="status === 'ready'" class="admin-header">
      <div><h1>{{ isEditing ? '编辑项目' : '新建项目' }}</h1></div>
      <router-link class="work-btn" to="/admin"><i class="fa-solid fa-arrow-left"></i> 返回管理页</router-link>
    </header>

    <p v-if="status === 'loading'" class="form-message">正在加载编辑器…</p>
    <section v-else-if="status === 'error'" class="admin-panel">
      <p class="form-message error" role="alert">{{ error }}</p>
      <router-link class="work-btn" to="/admin">返回管理页</router-link>
    </section>

    <form v-else class="admin-panel admin-editor" @submit.prevent="saveProject">
      <div class="admin-fields-grid">
        <label>标题<input v-model="editor.title" maxlength="120" required /></label>
        <label>Slug<input v-model="editor.slug" pattern="[a-z0-9]+(?:-[a-z0-9]+)*" placeholder="my-project" required /></label>
        <label>项目标签<input v-model="editor.tag" maxlength="80" /></label>
        <label>
          项目分类
          <CustomSelect :model-value="editor.categoryId ?? 0" :options="categoryOptions" aria-label="项目分类"
            @update:model-value="editor.categoryId = Number($event) || null" />
        </label>
        <label>横幅副标题<input v-model.trim="editor.bannerSubtitle" maxlength="160" placeholder="留空时使用标签或简介" /></label>
        <label>发布日期<input v-model="editor.publishedAt" type="date" required /></label>
        <label>更新日期<input v-model="editor.updatedAt" type="date" required /></label>
        <label class="admin-published"><input v-model="editor.published" type="checkbox" /> 公开发布</label>
      </div>
      <label>简介<textarea v-model="editor.description" maxlength="500" rows="3"></textarea></label>

      <section class="admin-executable-field admin-cover-field" aria-labelledby="project-cover-title">
        <div class="admin-executable-heading">
          <div>
            <strong id="project-cover-title">项目封面</strong>
            <small>支持 JPG、PNG、WebP 或 AVIF，最大 10 MB；建议使用 16:7 横向图片。</small>
          </div>
          <label class="file-button">{{ existingCover.hasFile ? '选择替换封面' : '选择封面' }}<input ref="coverInput" type="file" accept="image/jpeg,image/png,image/webp,image/avif" @change="selectCover" /></label>
        </div>
        <img v-if="selectedCoverPreview" class="admin-cover-preview" :src="selectedCoverPreview" alt="待上传的项目封面预览" />
        <img v-else-if="existingCover.hasFile && !removeCover" class="admin-cover-preview" :src="existingCover.url" alt="当前项目封面预览" />
        <div v-if="selectedCover" class="admin-executable-status">
          <span><i class="fa-solid fa-image"></i><strong>{{ selectedCover.name }}</strong><small>{{ formatFileSize(selectedCover.size) }} · 保存后上传</small></span>
          <button type="button" @click="clearCoverSelection">取消选择</button>
        </div>
        <div v-else-if="existingCover.hasFile && !removeCover" class="admin-executable-status">
          <span><i class="fa-solid fa-image"></i><strong>{{ existingCover.fileName }}</strong><small>{{ formatFileSize(existingCover.size) }} · 已上传</small></span>
          <button class="danger" type="button" @click="markCoverForRemoval">移除封面</button>
        </div>
        <p v-else-if="removeCover" class="form-message">保存后将移除当前封面。 <button type="button" @click="removeCover = false">撤销</button></p>
        <p v-else class="admin-help">未上传封面时，Wawawa 使用内置示意图，其他项目使用纯色布局。</p>
      </section>

      <section class="admin-executable-field" aria-labelledby="project-executable-title">
        <div class="admin-executable-heading">
          <div>
            <strong id="project-executable-title">项目可执行文件</strong>
            <small>可上传安装包或其他可下载文件，最大 100 MB；保存项目时上传到 Cloudflare R2。</small>
          </div>
          <label class="file-button">{{ existingExecutable.hasFile ? '选择替换文件' : '选择文件' }}<input ref="executableInput" type="file" @change="selectExecutable" /></label>
        </div>
        <div v-if="selectedExecutable" class="admin-executable-status">
          <span><i class="fa-solid fa-file-arrow-up"></i><strong>{{ selectedExecutable.name }}</strong><small>{{ formatFileSize(selectedExecutable.size) }} · 保存后上传</small></span>
          <button type="button" @click="clearExecutableSelection">取消选择</button>
        </div>
        <div v-else-if="existingExecutable.hasFile && !removeExecutable" class="admin-executable-status">
          <span><i class="fa-solid fa-file-circle-check"></i><strong>{{ existingExecutable.fileName }}</strong><small>{{ formatFileSize(existingExecutable.size) }} · 已上传</small></span>
          <button class="danger" type="button" @click="markExecutableForRemoval">移除文件</button>
        </div>
        <p v-else-if="removeExecutable" class="form-message">保存后将移除当前项目文件。 <button type="button" @click="removeExecutable = false">撤销</button></p>
        <p v-else class="admin-help">未上传文件时，公开项目详情不会显示下载按钮。</p>
      </section>

      <div class="markdown-editor-header">
        <div><strong>Markdown 编辑器</strong><small>输入内容后右侧会立即显示预览</small></div>
        <label class="file-button">导入 .md<input type="file" accept=".md,text/markdown" @change="importMarkdown" /></label>
      </div>
      <div class="markdown-format-toolbar" role="toolbar" aria-label="Markdown 格式工具">
        <CustomSelect class="markdown-heading-select" :model-value="headingLevel" :options="headingOptions" placeholder="标题" aria-label="插入标题" @update:model-value="selectHeading" />
        <button type="button" title="粗体" aria-label="插入粗体" @click="replaceSelection('**', '**', '粗体文本')"><i class="fa-solid fa-bold"></i></button>
        <button type="button" title="斜体" aria-label="插入斜体" @click="replaceSelection('*', '*', '斜体文本')"><i class="fa-solid fa-italic"></i></button>
        <button type="button" title="链接" aria-label="插入链接" @click="replaceSelection('[', '](https://example.com)', '链接文字')"><i class="fa-solid fa-link"></i></button>
        <button type="button" title="无序列表" aria-label="插入无序列表" @click="insertList(false)"><i class="fa-solid fa-list-ul"></i></button>
        <button type="button" title="有序列表" aria-label="插入有序列表" @click="insertList(true)"><i class="fa-solid fa-list-ol"></i></button>
        <button type="button" title="引用" aria-label="插入引用" @click="insertBlock('> 引用内容')"><i class="fa-solid fa-quote-left"></i></button>
        <button type="button" title="行内代码" aria-label="插入行内代码" @click="replaceSelection('`', '`', '代码')"><i class="fa-solid fa-code"></i></button>
        <button type="button" title="代码块" aria-label="插入代码块" @click="insertBlock('```\n代码\n```')"><i class="fa-solid fa-file-code"></i></button>
        <button type="button" title="分隔线" aria-label="插入分隔线" @click="insertBlock('---')"><i class="fa-solid fa-minus"></i></button>
      </div>

      <div class="markdown-editor-grid">
        <div class="markdown-pane">
          <span class="markdown-pane-title">Markdown</span>
          <textarea ref="markdownInput" v-model="editor.markdown" class="markdown-input" aria-label="Markdown 正文" maxlength="400000" rows="24" spellcheck="false" required></textarea>
        </div>
        <div class="markdown-pane">
          <span class="markdown-pane-title">实时预览</span>
          <article v-if="editor.markdown" class="markdown-body markdown-preview" v-html="preview"></article>
          <div v-else class="markdown-preview markdown-preview-empty">开始输入 Markdown 后，预览会显示在这里。</div>
        </div>
      </div>

      <div class="admin-form-actions">
        <router-link class="work-btn" to="/admin">取消</router-link>
        <button class="admin-primary" type="submit" :disabled="saving">{{ saving ? '正在保存…' : editor.published ? '保存并发布' : '保存草稿' }}</button>
      </div>
      <p v-if="error" class="form-message error" role="alert">{{ error }}</p>
    </form>
  </main>
</template>
