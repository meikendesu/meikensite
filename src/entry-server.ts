import { renderToString } from 'vue/server-renderer'
import { createApp } from './app'
import { initLocale, locale } from './i18n'
import { readHomeContent } from './data/homeContentDb'
import { listPublishedProjectCategories, listPublishedProjectPage, normalizeProjectRow, type ProjectRow } from './data/projectListDb'
import { readProjectListQuery } from './data/projectListQuery'
import type { HomeContentState } from './data/home'
import type { AboutContent, AboutFact, Project, ProjectPagination, PublicProjectCategory, SiteMethod, SiteMethodCategory } from './types'

interface AboutContentRow {
  locale: AboutContent['locale']
  heroTitleLine1: string
  heroTitleLine2: string
  heroCopy: string
  introHeading: string
  introParagraph1: string
  introParagraph2: string
  factsJson: string
  updatedAt: string
}

interface SiteMethodRow extends Omit<SiteMethod, 'qrEnabled' | 'enabled'> {
  qrEnabled: number
  enabled: number
}

// 服务端入口：按请求 URL 渲染对应页面为 HTML 字符串
async function loadInitialProjects(pathname: string, query: URLSearchParams, env?: Env): Promise<{
  projects: Project[]
  pagination: ProjectPagination
  categories?: PublicProjectCategory[]
  categoryId?: number | null
  missingProjectSlug?: string
}> {
  const empty = { projects: [], pagination: { page: 1, pageSize: 10, total: 0, totalPages: 1 } }
  if (!env?.DB) return empty
  if (pathname === '/') return listPublishedProjectPage(env.DB, 1)
  if (pathname === '/projects-list' || pathname === '/projects') {
    const filters = readProjectListQuery(query)
    const [page, categories] = await Promise.all([
      listPublishedProjectPage(env.DB, filters.page, filters.categoryId),
      listPublishedProjectCategories(env.DB)
    ])
    return { ...page, categories, categoryId: filters.categoryId }
  }
  const projectRoute = pathname.match(/^\/projects\/([^/]+)$/i)
  if (projectRoute) {
    let slug = projectRoute[1]
    try {
      slug = decodeURIComponent(slug)
    } catch {
      return { ...empty, missingProjectSlug: slug }
    }
    const row = await env.DB.prepare(
      `SELECT id, slug, tag, title AS name, description AS desc, markdown, banner_subtitle AS bannerSubtitle,
        is_published AS published, published_at AS publishedAt,
        created_at AS createdAt, updated_at AS updatedAt,
        CASE WHEN executable_object_key IS NOT NULL THEN 1 ELSE 0 END AS hasExecutable,
        executable_file_name AS executableFileName, executable_size AS executableSize,
        executable_uploaded_at AS executableUploadedAt,
        CASE WHEN cover_object_key IS NOT NULL THEN 1 ELSE 0 END AS hasCover,
        cover_file_name AS coverFileName, cover_size AS coverSize,
        cover_uploaded_at AS coverUploadedAt
       FROM projects WHERE slug = ? AND is_published = 1`
    ).bind(slug).first<ProjectRow>()
    return row ? { ...empty, projects: [normalizeProjectRow(row)] } : { ...empty, missingProjectSlug: slug }
  }
  return empty
}

function parseFacts(value: string): AboutFact[] {
  try {
    const facts = JSON.parse(value)
    return Array.isArray(facts) ? facts : []
  } catch {
    return []
  }
}

async function loadInitialAbout(pathname: string, env?: Env): Promise<AboutContent | null> {
  if (!env?.DB || !['/', '/about'].includes(pathname)) return null
  const row = await env.DB.prepare(
    `SELECT locale, hero_title_line_1 AS heroTitleLine1, hero_title_line_2 AS heroTitleLine2,
      hero_copy AS heroCopy, intro_heading AS introHeading,
      intro_paragraph_1 AS introParagraph1, intro_paragraph_2 AS introParagraph2,
      facts_json AS factsJson, updated_at AS updatedAt
     FROM about_content WHERE locale = ?`
  ).bind('zh-CN').first<AboutContentRow>()
  if (!row) return null
  const { factsJson, ...content } = row
  return { ...content, facts: parseFacts(factsJson) }
}

async function loadInitialSiteMethods(pathname: string, env?: Env): Promise<SiteMethod[]> {
  if (!env?.DB) return []
  const isProjectPage = pathname === '/projects-list' || pathname === '/projects' || pathname.startsWith('/projects/')
  if (pathname !== '/' && pathname !== '/about' && !isProjectPage) return []
  // 公开页的页脚使用真实联系方式。关于页同时预加载捐助数据。
  const category: SiteMethodCategory | null = pathname === '/about' ? null : 'contact'
  const query = env.DB.prepare(
    `SELECT id, category, method_key AS methodKey, name, description, value, icon,
      action_type AS actionType, qr_enabled AS qrEnabled, is_enabled AS enabled,
      sort_order AS sortOrder
     FROM site_methods WHERE ${category ? 'category = ? AND ' : ''}is_enabled = 1 ORDER BY sort_order, id`
  )
  const result = await (category ? query.bind(category) : query).all<SiteMethodRow>().catch(error => {
    // 子页的页脚允许稍后重试，与正文的服务端渲染独立。
    if (pathname !== '/') return { results: [] as SiteMethodRow[] }
    throw error
  })
  return result.results.map((method) => ({
    ...method,
    qrEnabled: Boolean(method.qrEnabled),
    enabled: Boolean(method.enabled)
  }))
}

export async function render(url: string, request?: Request, env?: Env) {
  // 服务端只渲染简体中文源内容；访客主动选择语言后再由客户端请求翻译。
  initLocale()

  const requestUrl = new URL(url, 'https://example.invalid')
  const pathname = requestUrl.pathname.replace(/\/$/, '') || '/'
  const contentPath = pathname === '/contact' ? '/' : pathname === '/support' ? '/about' : pathname
  const isAdmin = pathname === '/admin' || pathname.startsWith('/admin/')

  const [initialProjects, siteMethods, aboutContent, homeContent] = await Promise.all([
    loadInitialProjects(contentPath, requestUrl.searchParams, env),
    loadInitialSiteMethods(contentPath, env),
    loadInitialAbout(contentPath, env),
    !isAdmin && env?.DB
      ? readHomeContent(env.DB).then((content): HomeContentState => ({ locale: 'zh-CN', content })).catch(() => null)
      : null
  ])
  const { projects, pagination: projectPagination, categories: projectCategories, categoryId: projectListCategoryId, missingProjectSlug } = initialProjects
  const { app, router } = createApp({
    url,
    initialProjects: projects,
    initialProjectPagination: projectPagination,
    initialProjectCategories: projectCategories,
    initialProjectListCategoryId: projectListCategoryId,
    initialMissingProjectSlug: missingProjectSlug,
    initialSiteMethods: siteMethods,
    initialAboutContent: aboutContent,
    initialHomeContent: homeContent
  })
  await router.push(url)
  await router.isReady()

  const html = await renderToString(app)
  const status = Number(router.currentRoute.value.meta?.code) || (missingProjectSlug === undefined ? 200 : 404)
  return { html, locale: locale.value, projects, projectPagination, projectCategories, projectListCategoryId, missingProjectSlug, siteMethods, aboutContent, homeContent, status }
}
