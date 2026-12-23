import { computed, ref, shallowReactive, type ComputedRef, type InjectionKey, type Ref } from 'vue'
import { locale, t } from '../i18n'
import { versionedTranslationUrl } from '../content/translationConfig'
import type { Project, ProjectPagination } from '../types'

const DEFAULT_PAGINATION: ProjectPagination = { page: 1, pageSize: 10, total: 0, totalPages: 1 }

export interface ProjectStore {
  projects: Ref<Project[]>
  pagination: Ref<ProjectPagination>
  loaded: Ref<boolean>
  hasCurrentProjectPage: ComputedRef<boolean>
  loadProjects(page?: number, force?: boolean): Promise<Project[]>
  invalidateProjects(): void
  loadProject(slug: string, force?: boolean): Promise<Project | null>
  isProjectMissing(slug: string): boolean
  getProjectBySlug(slug: string): Project | undefined
}

export const ProjectStoreKey: InjectionKey<ProjectStore> = Symbol('project-store')

export async function fetchProjectPage(page: number, requestedLocale = locale.value, signal?: AbortSignal, cache?: RequestCache) {
  const response = await fetch(versionedTranslationUrl(`/api/projects?page=${page}&locale=${encodeURIComponent(requestedLocale)}`), { signal, cache })
  if (!response.ok) throw new Error(t('projects.listLoadFailed'))
  const data = await response.json() as { projects?: Project[]; pagination?: ProjectPagination }
  return { projects: data.projects || [], pagination: data.pagination || { ...DEFAULT_PAGINATION, page } }
}

export function createProjectStore(
  initialProjects: Project[] = [],
  initialPagination: ProjectPagination = DEFAULT_PAGINATION,
  initialMissingProjectSlug?: string
): ProjectStore {
  const projects = ref<Project[]>(initialPagination.total > 0 ? initialProjects : initialProjects.filter(project => !project.markdown))
  const pagination = ref<ProjectPagination>({ ...initialPagination })
  // 项目详情 SSR 也会注入单篇文章；只有带列表总数时才视为列表已加载。
  const loaded = ref(initialProjects.length > 0 && initialPagination.total > 0)
  const loadedListLocale = ref(initialProjects.length ? 'zh-CN' : '')
  let listRequestVersion = 0
  let listInvalidated = false
  let missingProjectSlug = initialMissingProjectSlug
  const hasCurrentProjectPage = computed(() => loaded.value && loadedListLocale.value === locale.value)
  const details = shallowReactive(new Map<string, Project>(
    initialProjects.filter(project => project.markdown).map(project => [`zh-CN:${project.slug}`, project])
  ))

  async function loadProjects(page = 1, force = false) {
    const requestedLocale = locale.value
    if (hasCurrentProjectPage.value && pagination.value.page === page && !force) return projects.value
    const version = ++listRequestVersion
    const data = await fetchProjectPage(page, requestedLocale, undefined, listInvalidated ? 'no-store' : undefined)
    if (version === listRequestVersion) {
      projects.value = data.projects
      pagination.value = data.pagination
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

  return { projects, pagination, loaded, hasCurrentProjectPage, loadProjects, invalidateProjects, loadProject, isProjectMissing, getProjectBySlug }
}
