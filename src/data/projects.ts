import { computed, ref, shallowReactive, type ComputedRef, type InjectionKey, type Ref } from 'vue'
import { locale, t } from '../i18n'
import { versionedTranslationUrl } from '../content/translationConfig'
import type { Project, ProjectPagination, PublicProjectCategory } from '../types'

const DEFAULT_PAGINATION: ProjectPagination = { page: 1, pageSize: 10, total: 0, totalPages: 1 }

export interface ProjectStore {
  projects: Ref<Project[]>
  pagination: Ref<ProjectPagination>
  categories: Ref<PublicProjectCategory[] | undefined>
  listCategoryId: Ref<number | null>
  loaded: Ref<boolean>
  hasCurrentProjectPage: ComputedRef<boolean>
  loadProjects(page?: number, force?: boolean, categoryId?: number | null): Promise<Project[]>
  invalidateProjects(): void
  loadProject(slug: string, force?: boolean): Promise<Project | null>
  isProjectMissing(slug: string): boolean
  getProjectBySlug(slug: string): Project | undefined
}

export const ProjectStoreKey: InjectionKey<ProjectStore> = Symbol('project-store')

export async function fetchPublishedProjectTagExists(key: string, signal: AbortSignal) {
  const params = new URLSearchParams({ tag: key })
  const response = await fetch(`/api/project-tags/exists?${params}`, { signal })
  if (!response.ok) throw new Error(t('projects.listLoadFailed'))
  const data = await response.json() as { exists: boolean }
  return data.exists
}

export async function fetchProjectPage(
  page: number, requestedLocale = locale.value, signal?: AbortSignal, cache?: RequestCache, categoryId: number | null = null
) {
  const params = new URLSearchParams({ page: String(page), locale: requestedLocale })
  // 发布时避开缺少稳定标签键的旧列表缓存。
  params.set('tagKeys', '1')
  if (categoryId !== null) params.set('category', String(categoryId))
  const response = await fetch(versionedTranslationUrl(`/api/projects?${params}`), { signal, cache })
  if (!response.ok) throw new Error(t('projects.listLoadFailed'))
  const data = await response.json() as { projects?: Project[]; pagination?: ProjectPagination; categories?: PublicProjectCategory[] }
  return { projects: data.projects || [], pagination: data.pagination || { ...DEFAULT_PAGINATION, page }, categories: data.categories }
}

export function createProjectStore(
  initialProjects: Project[] = [],
  initialPagination: ProjectPagination = DEFAULT_PAGINATION,
  initialMissingProjectSlug?: string,
  initialCategories?: PublicProjectCategory[],
  initialCategoryId: number | null = null
): ProjectStore {
  const projects = ref<Project[]>(initialPagination.total > 0 ? initialProjects : initialProjects.filter(project => !project.markdown))
  const pagination = ref<ProjectPagination>({ ...initialPagination })
  const categories = ref(initialCategories)
  const listCategoryId = ref(initialCategoryId)
  // 项目详情也会注入单篇文章。带分类选项或列表总数的 SSR 数据才视为列表已加载。
  const loaded = ref(initialCategories !== undefined || initialPagination.total > 0)
  const loadedListLocale = ref(loaded.value ? 'zh-CN' : '')
  let listRequestVersion = 0
  let listInvalidated = false
  let missingProjectSlug = initialMissingProjectSlug
  const hasCurrentProjectPage = computed(() => loaded.value && loadedListLocale.value === locale.value && listCategoryId.value === null)
  const details = shallowReactive(new Map<string, Project>(
    initialProjects.filter(project => project.markdown).map(project => [`zh-CN:${project.slug}`, project])
  ))

  async function loadProjects(page = 1, force = false, categoryId: number | null = null) {
    const requestedLocale = locale.value
    const version = ++listRequestVersion
    if (!force && loaded.value && loadedListLocale.value === requestedLocale && pagination.value.page === page
      && listCategoryId.value === categoryId) return projects.value
    const data = await fetchProjectPage(page, requestedLocale, undefined, listInvalidated ? 'no-store' : undefined, categoryId)
    if (version === listRequestVersion) {
      projects.value = data.projects
      pagination.value = data.pagination
      if (data.categories) categories.value = data.categories
      listCategoryId.value = categoryId
      loaded.value = true
      loadedListLocale.value = requestedLocale
      listInvalidated = false
    }
    return data.projects
  }

  function invalidateProjects() {
    listRequestVersion += 1
    listInvalidated = true
    loaded.value = false
    projects.value = []
    categories.value = undefined
    listCategoryId.value = null
    details.clear()
    missingProjectSlug = undefined
  }

  async function loadProject(slug: string, force = false) {
    const requestedLocale = locale.value
    const key = `${requestedLocale}:${slug}`
    const existing = details.get(key)
    if (existing && !force) return existing
    const response = await fetch(versionedTranslationUrl(`/api/projects/${encodeURIComponent(slug)}?locale=${encodeURIComponent(requestedLocale)}`))
    if (response.status === 404) {
      details.delete(key)
      return null
    }
    if (!response.ok) throw new Error(t('detail.loadFailed'))
    const { project } = await response.json() as { project: Project }
    if (missingProjectSlug === slug) missingProjectSlug = undefined
    // 详情单独缓存，避免项目之间跳转时把文章混入列表的当前页。
    details.set(key, project)
    return project
  }

  function isProjectMissing(slug: string) {
    return slug === missingProjectSlug
  }

  function getProjectBySlug(slug: string) {
    return details.get(`${locale.value}:${slug}`) || projects.value.find((project) => project.slug === slug)
  }

  return { projects, pagination, categories, listCategoryId, loaded, hasCurrentProjectPage, loadProjects, invalidateProjects, loadProject, isProjectMissing, getProjectBySlug }
}
