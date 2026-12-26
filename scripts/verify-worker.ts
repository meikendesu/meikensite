import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import worker, { verifyTurnstileToken } from '../worker'
import { prewarmTranslations } from './prewarm-translations'
import { DEFAULT_HOME_CONTENT, resolveFooterContent, type HomeContent } from '../src/content/home'
import { siteBackgroundUrl, type SiteBackgroundSlot } from '../src/content/siteBackgrounds'
import type { Project, ProjectPagination, PublicProjectCategory } from '../src/types'

const origin = 'https://local.test'
const template = await readFile(new URL('../dist/client/index.html', import.meta.url), 'utf8')
const publishedCategory = { id: 7, name: '实用工具' }

const projectRow = {
  id: 1,
  slug: 'wawawa',
  tag: '安卓应用 / 穿戴设备',
  banner_subtitle: '摇晃一下，听听声音。',
  title: '摇晃发声程序',
  description: '检测摇晃动作并播放音效。',
  markdown: '## 主要功能\n\n检测摇晃动作并播放音效。',
  is_published: 1,
  published_at: '2026-08-01',
  created_at: '2026-08-01',
  updated_at: '2026-08-16',
  executable_object_key: 'projects/1/wawawa.apk' as string | null,
  executable_file_name: 'wawawa.apk' as string | null,
  executable_content_type: 'application/vnd.android.package-archive' as string | null,
  executable_size: 17 as number | null,
  executable_uploaded_at: '2026-08-24 12:00:00' as string | null,
  cover_object_key: 'projects/1/cover/mock-cover.webp' as string | null,
  cover_file_name: 'wawawa-cover.webp' as string | null,
  cover_content_type: 'image/webp' as string | null,
  cover_size: 16 as number | null,
  cover_uploaded_at: '2026-08-24 12:30:00' as string | null
}
const aboutRow = {
  locale: 'zh-CN',
  hero_title_line_1: '把复杂的事，',
  hero_title_line_2: '做得清楚一点。',
  hero_copy: '关于本人的一些信息。',
  intro_heading: '一点自我介绍',
  intro_paragraph_1: '我喜欢把想法变成作品。',
  intro_paragraph_2: '持续学习，持续记录。',
  facts_json: JSON.stringify([{ label: '身份', value: '学生' }]),
  updated_at: '2026-08-16'
}
const siteMethodRow = {
  id: 1,
  category: 'contact',
  method_key: 'email',
  name: '电子邮箱',
  description: '通过邮件联系',
  value: 'hello@example.com',
  icon: 'fa-solid fa-envelope',
  action_type: 'email',
  qr_enabled: 0,
  is_enabled: 1,
  sort_order: 10
}
const donationMethodRow = {
  id: 2,
  category: 'donation',
  method_key: 'afdian',
  name: '爱发电',
  description: '通过爱发电支持本站',
  value: 'https://example.com/support',
  icon: 'fa-solid fa-heart',
  action_type: 'external',
  qr_enabled: 0,
  is_enabled: 1,
  sort_order: 10
}

const translationCache = new Map<string, { sourceHash: string; translatedJson: string }>()
let hasHomeTable = false
let homeContentJson: string | undefined
const executableBody = new TextEncoder().encode('mock-apk-download')
const coverBody = new TextEncoder().encode('mock-cover-image')

function selectedProjectRow(sql: string) {
  const selectClause = sql.slice(0, sql.indexOf('FROM projects'))
  return Object.fromEntries(
    Object.entries(projectRow).filter(([column]) => new RegExp(`\\b${column}\\b`).test(selectClause))
  )
}

function projectRowForSsr() {
  return {
    id: projectRow.id,
    slug: projectRow.slug,
    tag: projectRow.tag,
    bannerSubtitle: projectRow.banner_subtitle,
    name: projectRow.title,
    desc: projectRow.description,
    markdown: projectRow.markdown,
    published: projectRow.is_published,
    publishedAt: projectRow.published_at,
    createdAt: projectRow.created_at,
    updatedAt: projectRow.updated_at,
    hasExecutable: projectRow.executable_object_key ? 1 : 0,
    executableFileName: projectRow.executable_file_name,
    executableContentType: projectRow.executable_content_type,
    executableSize: projectRow.executable_size,
    executableUploadedAt: projectRow.executable_uploaded_at,
    hasCover: projectRow.cover_object_key ? 1 : 0,
    coverUrl: projectRow.cover_object_key
      ? `/api/projects/${projectRow.slug}/cover?v=${encodeURIComponent(projectRow.cover_uploaded_at || '')}`
      : null,
    coverFileName: projectRow.cover_file_name,
    coverSize: projectRow.cover_size,
    coverUploadedAt: projectRow.cover_uploaded_at
  }
}

function statement(sql: string) {
  let params: unknown[] = []
  return {
    bind(...values: unknown[]) {
      params = values
      return this
    },
    async first() {
      if (sql.includes('FROM home_content')) {
        if (!hasHomeTable) throw new Error('D1_ERROR: no such table: home_content: SQLITE_ERROR')
        return homeContentJson ? { contentJson: homeContentJson } : null
      }
      if (sql.includes('FROM translation_cache')) {
        const cached = translationCache.get(`${params[0]}|${params[1]}|${params[2]}`)
        return cached?.sourceHash === params[3] ? { translatedJson: cached.translatedJson } : null
      }
      if (sql.includes('FROM admin_sessions s')) {
        return { token_hash: String(params[0]), expires_at: '2099-01-01 00:00:00', must_change_password: 0 }
      }
      if (sql.includes('FROM about_content')) {
        if (params[0] !== 'zh-CN') return null
        if (!sql.includes('AS heroTitleLine1')) return aboutRow
        return { locale: aboutRow.locale, heroTitleLine1: aboutRow.hero_title_line_1, heroTitleLine2: aboutRow.hero_title_line_2, heroCopy: aboutRow.hero_copy, introHeading: aboutRow.intro_heading, introParagraph1: aboutRow.intro_paragraph_1, introParagraph2: aboutRow.intro_paragraph_2, factsJson: aboutRow.facts_json }
      }
      if (sql.includes('COUNT(*) AS count FROM projects')) {
        return { count: sql.includes('AND category_id = ?') && params[0] !== publishedCategory.id ? 0 : 1 }
      }
      if (sql.includes('title AS name') && sql.includes('FROM projects WHERE slug = ?')) {
        if (params[0] === 'database-error') throw new Error('Simulated D1 error')
        return params[0] === projectRow.slug ? projectRowForSsr() : null
      }
      if (sql.includes('FROM projects WHERE id = ?') && sql.includes('executable_object_key')) {
        return Number(params[0]) === projectRow.id
          ? {
              id: projectRow.id,
              objectKey: projectRow.executable_object_key,
              fileName: projectRow.executable_file_name
            }
          : null
      }
      if (sql.includes('FROM projects WHERE id = ?') && sql.includes('cover_object_key')) {
        return Number(params[0]) === projectRow.id
          ? {
              id: projectRow.id,
              slug: projectRow.slug,
              objectKey: projectRow.cover_object_key,
              fileName: projectRow.cover_file_name
            }
          : null
      }
      if (sql.includes('cover_object_key AS objectKey')) {
        return params[0] === projectRow.slug && projectRow.cover_object_key
          ? { objectKey: projectRow.cover_object_key, contentType: projectRow.cover_content_type }
          : null
      }
      if (sql.includes('executable_object_key AS objectKey')) {
        return params[0] === projectRow.slug && projectRow.executable_object_key
          ? { objectKey: projectRow.executable_object_key, fileName: projectRow.executable_file_name }
          : null
      }
      if (sql.includes('FROM projects WHERE slug = ?')) {
        return params[0] === projectRow.slug ? selectedProjectRow(sql) : null
      }
      return null
    },
    async all() {
      if (sql.includes('FROM project_categories c') && sql.includes('is_published = 1')) {
        return { results: [publishedCategory], success: true }
      }
      if (sql.includes('SELECT DISTINCT tag FROM projects')) {
        const results = [projectRow.tag, '其他项目标签'].filter(tag => tag.includes(String(params[0]))).map(tag => ({ tag }))
        return { results, success: true }
      }
      if (sql.includes('FROM projects WHERE is_published = 1')) {
        return {
          results: sql.includes('AND category_id = ?') && params[0] !== publishedCategory.id
            ? []
            : [{ ...projectRowForSsr(), markdown: '', hasExecutable: 0, categoryId: publishedCategory.id, categoryName: publishedCategory.name }],
          success: true
        }
      }
      if (sql.includes('FROM site_methods') && sql.includes('is_enabled = 1')) {
        const rows = params[0] ? [params[0] === 'donation' ? donationMethodRow : siteMethodRow] : [siteMethodRow, donationMethodRow]
        return { results: sql.includes('AS methodKey') ? rows.map(row => ({ ...row, methodKey: row.method_key, actionType: row.action_type, qrEnabled: row.qr_enabled, enabled: row.is_enabled, sortOrder: row.sort_order })) : rows, success: true }
      }
      return { results: [], success: true }
    },
    async run() {
      if (sql.includes('CREATE TABLE IF NOT EXISTS home_content')) hasHomeTable = true
      if (sql.includes('INSERT INTO home_content')) {
        assert.ok(hasHomeTable, '首次发布应先创建首页内容表')
        if (!sql.includes('DO NOTHING') || !homeContentJson) {
          const existing = JSON.parse(homeContentJson || '{}') as HomeContent
          const updated = JSON.parse(String(params[0])) as HomeContent
          homeContentJson = JSON.stringify({ ...updated, backgrounds: existing.backgrounds })
        }
      }
      if (sql.includes('UPDATE home_content SET content_json')) {
        const content = JSON.parse(homeContentJson!) as HomeContent
        const slot = String(params[0]).split('.').at(-1) as SiteBackgroundSlot
        const backgrounds = { ...content.backgrounds }
        const expected = params.at(-1)
        if ((backgrounds[slot] ?? null) !== expected) return { success: true, meta: { changes: 0 } }
        if (sql.includes('json_remove')) delete backgrounds[slot]
        else backgrounds[slot] = String(params[1])
        homeContentJson = JSON.stringify({ ...content, backgrounds })
        return { success: true, meta: { changes: 1 } }
      }
      if (sql.includes('UPDATE projects SET executable_object_key = ?')) {
        projectRow.executable_object_key = String(params[0])
        projectRow.executable_file_name = String(params[1])
        projectRow.executable_content_type = String(params[2])
        projectRow.executable_size = Number(params[3])
        projectRow.executable_uploaded_at = '2026-08-24 13:00:00'
      }
      if (sql.includes('UPDATE projects SET executable_object_key = NULL')) {
        projectRow.executable_object_key = null
        projectRow.executable_file_name = null
        projectRow.executable_content_type = null
        projectRow.executable_size = null
        projectRow.executable_uploaded_at = null
      }
      if (sql.includes('UPDATE projects SET cover_object_key = ?')) {
        projectRow.cover_object_key = String(params[0])
        projectRow.cover_file_name = String(params[1])
        projectRow.cover_content_type = String(params[2])
        projectRow.cover_size = Number(params[3])
        projectRow.cover_uploaded_at = '2026-08-24 14:00:00'
      }
      if (sql.includes('UPDATE projects SET cover_object_key = NULL')) {
        projectRow.cover_object_key = null
        projectRow.cover_file_name = null
        projectRow.cover_content_type = null
        projectRow.cover_size = null
        projectRow.cover_uploaded_at = null
      }
      if (sql.includes('INSERT INTO translation_cache')) {
        translationCache.set(`${params[0]}|${params[1]}|${params[2]}`, {
          sourceHash: String(params[3]),
          translatedJson: String(params[4])
        })
      }
      return { success: true }
    }
  }
}

const mockDb = new Proxy({} as D1Database, {
  get(_target, property) {
    if (property === 'prepare') return (sql: string) => statement(sql)
    if (property === 'batch') return async (queries: ReturnType<typeof statement>[]) => {
      const results = []
      for (const query of queries) results.push(await query.run())
      return results
    }
    return undefined
  }
})

interface MockR2Value {
  bytes: Uint8Array
  contentType: string
}

const mockR2Values = new Map<string, MockR2Value>([[
  projectRow.executable_object_key!,
  { bytes: executableBody, contentType: projectRow.executable_content_type! }
], [
  projectRow.cover_object_key!,
  { bytes: coverBody, contentType: projectRow.cover_content_type! }
]])

function mockR2Object(key: string, value: MockR2Value) {
  return {
    key,
    size: value.bytes.byteLength,
    httpEtag: '"mock-etag"',
    uploaded: new Date('2026-08-24T13:00:00.000Z'),
    body: new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(value.bytes)
        controller.close()
      }
    }),
    writeHttpMetadata(headers: Headers) {
      headers.set('content-type', value.contentType)
    }
  }
}

const mockProjectFiles = {
  async get(key: string) {
    const value = mockR2Values.get(key)
    return value ? mockR2Object(key, value) : null
  },
  async put(key: string, body: ReadableStream | ArrayBuffer | ArrayBufferView | string | null | Blob, options?: R2PutOptions) {
    const bytes = new Uint8Array(await new Response(body as BodyInit).arrayBuffer())
    const contentType = options?.httpMetadata instanceof Headers
      ? options.httpMetadata.get('content-type') || 'application/octet-stream'
      : options?.httpMetadata?.contentType || 'application/octet-stream'
    const value = { bytes, contentType }
    mockR2Values.set(key, value)
    return mockR2Object(key, value)
  },
  async delete(key: string | string[]) {
    for (const item of Array.isArray(key) ? key : [key]) mockR2Values.delete(item)
  }
} as unknown as R2Bucket

let aiCalls = 0
const aiModels: string[] = []
function translatedClone(value: unknown, locale: string): unknown {
  if (value === '穿戴设备') return locale === 'ja' ? 'ウェアラブル / 周辺機器' : 'Wearables, accessories'
  if (typeof value === 'string') return `[${locale}] ${value}`
  if (Array.isArray(value)) return value.map((item) => translatedClone(item, locale))
  if (value && typeof value === 'object') {
    return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, translatedClone(item, locale)]))
  }
  return value
}

const mockAi = {
  async run(model: string, input: {
    messages: Array<{ content: string }>
    chat_template_kwargs?: { enable_thinking?: boolean }
    response_format?: { type: string }
  }) {
    aiCalls += 1
    aiModels.push(model)
    if (model === '@cf/qwen/qwen3-30b-a3b-fp8') throw new Error('5028: model was deprecated')
    assert.equal(input.chat_template_kwargs?.enable_thinking, false)
    assert.equal(input.response_format?.type, 'json_object')
    const request = JSON.parse(input.messages[1].content)
    return {
      choices: [{
        message: { content: JSON.stringify({ content: translatedClone(request.content, request.targetLocale) }) }
      }]
    }
  }
} as unknown as Ai

const env = {
  TURNSTILE_HOSTNAMES: '983765.xyz',
  // 使用最小的本地 binding 替身调用 Worker，无需连接 Cloudflare 或真实 D1。
  ASSETS: {
    async fetch(input) {
      const url = new URL(input instanceof Request ? input.url : input)
      if (url.pathname === '/index.html') {
        return new Response(template, { headers: { 'content-type': 'text/html;charset=UTF-8' } })
      }
      if (url.pathname === '/fonts/verify.woff2') {
        return new Response('static asset fallback', { status: 206 })
      }
      return new Response('asset not found', { status: 404 })
    }
  } as Fetcher,
  // 使用确定性的本地 AI 替身，验证按需翻译和缓存，不把内容发送到外部服务。
  AI: mockAi,
  // D1 替身包含一条项目、关于页、联系方式和内存翻译缓存。
  DB: mockDb,
  // R2 替身包含当前项目的可执行文件。
  PROJECT_FILES: mockProjectFiles
} as Env & { PROJECT_FILES: R2Bucket }

const originalFetch = globalThis.fetch
const turnstileRequests: URLSearchParams[] = []
globalThis.fetch = (async (_input, init) => {
  turnstileRequests.push(new URLSearchParams(String(init?.body || '')))
  return Response.json({ success: true, action: 'admin_login', hostname: '983765.xyz' })
}) as typeof fetch
const turnstileEnv = { ...env, TURNSTILE_SECRET: 'local-test-secret' } as Env
const turnstileRequest = new Request('https://983765.xyz/api/admin/login', {
  headers: { 'cf-connecting-ip': '203.0.113.10' }
})
assert.equal(await verifyTurnstileToken(turnstileRequest, turnstileEnv, 'valid-test-token', 'admin_login'), true, 'Turnstile 正常结果应通过')
assert.equal(turnstileRequests[0]?.get('secret'), 'local-test-secret', 'Siteverify 应提交 Worker secret')
assert.equal(turnstileRequests[0]?.get('remoteip'), '203.0.113.10', 'Siteverify 应提交访客 IP')
globalThis.fetch = (async () => Response.json({ success: true, action: 'other_action', hostname: '983765.xyz' })) as typeof fetch
assert.equal(await verifyTurnstileToken(turnstileRequest, turnstileEnv, 'wrong-action-token', 'admin_login'), false, 'Turnstile action 不匹配应拒绝')
globalThis.fetch = (async () => Response.json({ success: true, action: 'admin_login', hostname: 'attacker.example' })) as typeof fetch
assert.equal(await verifyTurnstileToken(turnstileRequest, turnstileEnv, 'wrong-host-token', 'admin_login'), false, 'Turnstile hostname 不匹配应拒绝')
assert.equal(await verifyTurnstileToken(turnstileRequest, turnstileEnv, '', 'admin_login'), false, '缺少 Turnstile token 应拒绝')
globalThis.fetch = (async () => Response.json({ success: true, action: 'site_access', hostname: '983765.xyz' })) as typeof fetch
const siteAccessResponse = await worker.fetch(
  new Request(`${origin}/api/site/access`, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      'cf-connecting-ip': '203.0.113.10',
      origin
    },
    body: JSON.stringify({ turnstileToken: 'valid-site-token' })
  }),
  turnstileEnv,
  {} as ExecutionContext
)
assert.equal(siteAccessResponse.status, 200, '全站 Turnstile 验证应成功')
const siteGateSetCookie = siteAccessResponse.headers.get('set-cookie') || ''
assert.match(siteGateSetCookie, /^meiken_site_gate=/, '全站验证应签发 HttpOnly 门禁 Cookie')
assert.match(siteGateSetCookie, /HttpOnly/, '全站门禁 Cookie 不应暴露给客户端脚本')
const siteGateCookie = siteGateSetCookie.split(';')[0]
globalThis.fetch = originalFetch

async function request(pathname, includeSiteGate = true, cookie = siteGateCookie) {
  const headers = new Headers({ 'accept-language': 'zh-CN' })
  if (includeSiteGate) headers.set('cookie', cookie)
  return worker.fetch(
    new Request(`${origin}${pathname}`, { headers }),
    turnstileEnv,
    {} as ExecutionContext
  )
}

async function assertErrorPage(pathname, expectedStatus, expectedCode) {
  const response = await request(pathname)
  const body = await response.text()
  assert.equal(response.status, expectedStatus, `${pathname} 状态码`)
  assert.match(response.headers.get('content-type') || '', /^text\/html/i, `${pathname} Content-Type`)
  assert.match(body, new RegExp(`<p class="error-code">${expectedCode}</p>`), `${pathname} 错误页`)
}

const challenge = await request('/', false)
const challengeBody = await challenge.text()
assert.equal(challenge.status, 200, '未验证首访应返回验证页')
assert.match(challengeBody, /请先完成人机验证/, '验证页应显示明确提示')
assert.match(challengeBody, /action:'site_access'/, '验证页应使用独立 Turnstile action')
assert.doesNotMatch(challengeBody, /<div id="app">/, '验证前不应返回 Vue SSR 内容')
assert.match(challenge.headers.get('cache-control') || '', /no-store/, '验证页不应缓存')

const directIndex = await request('/index.html', false)
assert.equal(directIndex.status, 308, '直接访问 index.html 应重定向到受保护首页')
assert.equal(directIndex.headers.get('location'), `${origin}/`, 'index.html 重定向目标应为首页')

const tamperedGate = `${siteGateCookie.slice(0, -1)}${siteGateCookie.endsWith('A') ? 'B' : 'A'}`
const tamperedResponse = await request('/', true, tamperedGate)
assert.match(await tamperedResponse.text(), /请先完成人机验证/, '被篡改的门禁 Cookie 应被拒绝')

const home = await request('/')
assert.equal(home.status, 200, '已知路由状态码')
const homeBody = await home.text()
assert.match(homeBody, /<div id="app">.+<\/div>/s, '已知路由 SSR 内容')
assert.doesNotMatch(homeBody, /fonts\.googleapis\.com|fonts\.gstatic\.com/, '首页 SSR 不应请求第三方字体样式表')
assert.match(homeBody, /<section id="projects"[^>]*style="[^"]*\/api\/projects\/wawawa\/cover\?v=/, '最新项目卡片应直接使用已发布项目封面')
for (const id of ['home', 'about', 'projects', 'contact']) assert.ok(homeBody.includes(`id="${id}"`), `首页应包含 ${id} 区块`)
assert.ok(homeBody.includes(aboutRow.intro_paragraph_1), '主页应预渲染关于正文')
assert.ok(homeBody.includes('mailto:hello@example.com'), '主页应预渲染联系方式')
assert.doesNotMatch(homeBody, /id="support"/, '首页捐助入口指向关于页')
const aboutPage = await request('/about')
assert.equal(aboutPage.status, 200, '/about 状态码')
const aboutPageBody = await aboutPage.text()
assert.match(aboutPageBody, /<aside id="support" class="support-section"/, '关于页预渲染捐助侧栏')
assert.ok(aboutPageBody.includes(donationMethodRow.description), '捐助侧栏应使用真实捐助数据')
const donationMarkup = aboutPageBody.match(/<aside id="support".*?<\/aside>/s)?.[0]
assert.ok(donationMarkup)
assert.ok(!donationMarkup.includes(donationMethodRow.value), '捐助地址保存在数据中，界面只显示图标操作')

const projectsPage = await request('/projects-list')
assert.equal(projectsPage.status, 200, '/projects-list 状态码')
const projectsPageBody = await projectsPage.text()
assert.doesNotMatch(projectsPageBody, /class="site-sidebar"/, '独立项目列表不应渲染侧栏或手机导航')
assert.match(projectsPageBody, /MEIKEN’s Site/, '独立项目列表应提供站名主页入口')
assert.match(projectsPageBody, /class="project-filters"/, '独立项目列表应提供标签筛选')
assert.match(projectsPageBody, /<option value="7">实用工具<\/option>/, '公开分类筛选应在 SSR 时可见')
assert.match(projectsPageBody, /class="project-card-category">实用工具<\//, 'SSR 项目卡片显示分类')
assert.doesNotMatch(projectsPageBody, /\/api\/projects\/wawawa\/download/, '项目列表不直接显示下载入口')
assert.match(projectsPageBody, /class="project-card-cover"/, '有封面时项目列表应显示 Banner 缩略图')
assert.match(projectsPageBody, /\/api\/projects\/wawawa\/cover/, '项目列表封面应使用同源 R2 图片接口')

const projectFilterQuery = new URLSearchParams({ category: '7', tag: '穿戴设备' })
const filteredPage = await (await request(`/projects-list?${projectFilterQuery}`)).text()
const filteredMarkup = filteredPage.split('window.__MEIKEN_STATE__=')[0]
assert.match(filteredMarkup, /<option value="7" selected>实用工具<\/option>/, '刷新筛选 URL 时 SSR 应恢复分类')
assert.match(filteredMarkup, /<button[^>]*aria-pressed="true"[^>]*>穿戴设备<\/button>/, 'SSR 应按原始标签键恢复筛选')
assert.ok(filteredMarkup.includes(`href="/projects/wawawa?${projectFilterQuery.toString().replace(/&/g, '&amp;')}"`), '卡片链接应携带列表条件')
assert.match(filteredPage, /"projectListCategoryId":7/, '水合状态应携带服务端列表的实际分类')
const staleTagResponse = await request('/projects-list?category=7&tag=absent&source=bookmark')
assert.equal(staleTagResponse.status, 302, '失效标签的旧链接应临时重定向')
assert.equal(staleTagResponse.headers.get('location'), '/projects-list?category=7&source=bookmark', '只移除失效的标签参数')
assert.match(staleTagResponse.headers.get('cache-control') ?? '', /no-store/, '失效标签重定向不应缓存')
const recoveredMarkup = (await (await request(staleTagResponse.headers.get('location')!)).text()).split('window.__MEIKEN_STATE__=')[0]
assert.match(recoveredMarkup, /<option value="7" selected>实用工具<\/option>/, '清除失效标签后保留分类选中状态')
assert.match(recoveredMarkup, /href="\/projects\/wawawa\?category=7"/, '清除失效标签后显示该分类的项目')

const otherCategoryTag = new URLSearchParams({ category: '7', tag: '其他项目标签' })
const noMatchPage = await request(`/projects-list?${otherCategoryTag}`)
assert.equal(noMatchPage.status, 200, '其他已发布项目使用的标签仍然有效')
const noMatchMarkup = (await noMatchPage.text()).split('window.__MEIKEN_STATE__=')[0]
assert.doesNotMatch(noMatchMarkup, /class="project-card"/, 'SSR 应只渲染满足分类与标签的项目')
assert.match(noMatchMarkup, /没有符合筛选条件的项目/, '有效标签在当前分类无匹配项时保留筛选空状态')

for (const [tag, exists] of [['穿戴设备', true], ['穿戴', false], ['absent', false]] as const) {
  const response = await request(`/api/project-tags/exists?${new URLSearchParams({ tag })}`)
  assert.equal(response.status, 200)
  assert.deepEqual(await response.json(), { exists }, '标签校验需要精确匹配已发布项目的原始标签键')
}

const projectDetailPage = await request('/projects/wawawa')
const projectDetailBody = await projectDetailPage.text()
assert.equal(projectDetailPage.status, 200, '/projects/wawawa 状态码')
assert.match(projectDetailBody, /<section class="site-banner banner-hero has-banner-background" style="--hero-image:[^"]*\/api\/projects\/wawawa\/cover\?v=/, '项目详情应将上传封面用作横幅背景')
assert.doesNotMatch(projectDetailBody, /class="banner-square"|class="banner-side-image"/, '项目详情不应显示右侧图片区')
assert.match(projectDetailBody, /\/api\/projects\/wawawa\/download/, '具有可执行文件的项目详情应显示下载入口')
assert.match(projectDetailBody, /下载项目文件/, '项目详情下载按钮应有清晰文案')

projectFilterQuery.set('page', '2')
const detailWithFilters = await (await request(`/projects/wawawa?${projectFilterQuery}`)).text()
const returnHref = detailWithFilters.match(/<a\b(?=[^>]*class="project-crumb")[^>]*href="([^"]+)"/)?.[1]
assert.equal(returnHref?.replace(/&amp;/g, '&'), `/projects-list?${projectFilterQuery}`, '从详情返回应恢复分类、标签和页码')

const projectDetailApi = await request('/api/projects/wawawa?locale=zh-CN')
assert.equal(projectDetailApi.status, 200, '项目详情 API 状态码')
const projectDetailData = await projectDetailApi.json() as {
  project: {
    hasExecutable: boolean
    executableFileName: string
    executableSize: number
    executableObjectKey?: string
    hasCover: boolean
    coverUrl: string
    coverObjectKey?: string
  }
}
assert.equal(projectDetailData.project.hasExecutable, true, '项目 API 应标记已上传可执行文件')
assert.equal(projectDetailData.project.executableFileName, 'wawawa.apk', '项目 API 应返回下载文件名')
assert.equal(projectDetailData.project.executableSize, executableBody.byteLength, '项目 API 应返回文件大小')
assert.equal(projectDetailData.project.executableObjectKey, undefined, '项目 API 不应暴露 R2 对象键')
assert.equal(projectDetailData.project.hasCover, true, '项目 API 应标记已上传封面')
assert.match(projectDetailData.project.coverUrl, /^\/api\/projects\/wawawa\/cover\?v=/, '项目 API 应返回可缓存失效的同源封面 URL')
assert.equal(projectDetailData.project.coverObjectKey, undefined, '项目 API 不应暴露封面 R2 对象键')

const projectCover = await request('/api/projects/wawawa/cover')
assert.equal(projectCover.status, 200, '项目封面状态码')
assert.equal(await projectCover.text(), 'mock-cover-image', '项目封面应流式返回 R2 对象内容')
assert.equal(projectCover.headers.get('content-type'), 'image/webp', '项目封面应保留图片 MIME')
assert.equal(projectCover.headers.get('etag'), '"mock-etag"', '项目封面应返回 R2 HTTP ETag')
assert.match(projectCover.headers.get('cache-control') || '', /immutable/, '带版本参数的项目封面应允许长期缓存')
assert.equal(projectCover.headers.get('x-content-type-options'), 'nosniff', '项目封面应禁止 MIME 嗅探')

const projectDownload = await request('/api/projects/wawawa/download')
assert.equal(projectDownload.status, 200, '项目文件下载状态码')
assert.equal(await projectDownload.text(), 'mock-apk-download', '下载响应应流式返回 R2 对象内容')
assert.match(projectDownload.headers.get('content-disposition') || '', /attachment/, '下载响应应强制保存为附件')
assert.match(projectDownload.headers.get('content-disposition') || '', /wawawa\.apk/, '下载响应应保留管理员上传的文件名')
assert.equal(projectDownload.headers.get('x-content-type-options'), 'nosniff', '下载响应应禁止 MIME 嗅探')

const adminBackgroundTasks: Promise<unknown>[] = []
async function adminRequest(pathname: string, init: RequestInit = {}) {
  const headers = new Headers(init.headers)
  headers.set('origin', origin)
  headers.set('cookie', 'meiken_admin_session=mock-admin-token')
  return worker.fetch(
    new Request(`${origin}${pathname}`, { ...init, headers }),
    turnstileEnv,
    { waitUntil: (task: Promise<unknown>) => { adminBackgroundTasks.push(task) } } as ExecutionContext
  )
}

const replacementBody = new TextEncoder().encode('replacement-apk')
const uploadResponse = await adminRequest('/api/admin/projects/1/executable', {
  method: 'PUT',
  headers: {
    'content-type': 'application/vnd.android.package-archive',
    'x-project-file-name': encodeURIComponent('新版 Wawawa.apk')
  },
  body: replacementBody
})
assert.equal(uploadResponse.status, 200, '管理员应能上传并替换项目可执行文件')
const uploadData = await uploadResponse.json() as { fileName: string; size: number }
assert.equal(uploadData.fileName, '新版 Wawawa.apk', '上传响应应保留原始文件名')
assert.equal(uploadData.size, replacementBody.byteLength, '上传响应应返回 R2 实际对象大小')
assert.equal(mockR2Values.has('projects/1/wawawa.apk'), false, '替换成功后应删除旧 R2 对象')
assert.ok(projectRow.executable_object_key && mockR2Values.has(projectRow.executable_object_key), 'D1 应关联新 R2 对象键')

const replacementDownload = await request('/api/projects/wawawa/download')
assert.equal(await replacementDownload.text(), 'replacement-apk', '公开下载应立即返回替换后的 R2 对象')
assert.match(replacementDownload.headers.get('content-disposition') || '', /%E6%96%B0%E7%89%88%20Wawawa\.apk/, '中文文件名应使用 RFC 5987 编码')

const removeResponse = await adminRequest('/api/admin/projects/1/executable', { method: 'DELETE' })
assert.equal(removeResponse.status, 200, '管理员应能移除项目可执行文件')
assert.equal(projectRow.executable_object_key, null, '移除后 D1 不应继续标记项目具有可执行文件')
assert.equal([...mockR2Values.values()].some((value) => value.contentType === 'application/vnd.android.package-archive'), false, '移除后 R2 不应残留当前项目可执行文件')

const removedDownload = await request('/api/projects/wawawa/download')
assert.equal(removedDownload.status, 404, '没有可执行文件的项目下载接口应返回 404')
const projectWithoutDownload = await request('/projects/wawawa')
assert.doesNotMatch(await projectWithoutDownload.text(), /\/api\/projects\/wawawa\/download/, '移除文件后项目详情不应显示下载按钮')

const invalidCover = await adminRequest('/api/admin/projects/1/cover', {
  method: 'PUT',
  headers: {
    'content-type': 'text/html',
    'x-project-file-name': encodeURIComponent('not-an-image.html')
  },
  body: '<script>alert(1)</script>'
})
assert.equal(invalidCover.status, 415, '项目封面应拒绝非图片 MIME')

const replacementCoverBody = new TextEncoder().encode('replacement-cover')
const oldCoverKey = projectRow.cover_object_key
const uploadCoverResponse = await adminRequest('/api/admin/projects/1/cover', {
  method: 'PUT',
  headers: {
    'content-type': 'image/jpeg',
    'x-project-file-name': encodeURIComponent('新版封面.jpg')
  },
  body: replacementCoverBody
})
assert.equal(uploadCoverResponse.status, 200, '管理员应能上传并替换项目封面')
const uploadCoverData = await uploadCoverResponse.json() as { fileName: string; size: number; coverUrl: string }
assert.equal(uploadCoverData.fileName, '新版封面.jpg', '封面上传响应应保留原始文件名')
assert.equal(uploadCoverData.size, replacementCoverBody.byteLength, '封面上传响应应返回 R2 实际对象大小')
assert.match(uploadCoverData.coverUrl, /^\/api\/projects\/wawawa\/cover\?v=/, '封面上传响应应返回新版本 URL')
assert.equal(oldCoverKey ? mockR2Values.has(oldCoverKey) : true, false, '替换成功后应删除旧封面 R2 对象')
assert.ok(projectRow.cover_object_key && mockR2Values.has(projectRow.cover_object_key), 'D1 应关联新封面 R2 对象键')

const replacementCover = await request('/api/projects/wawawa/cover')
assert.equal(await replacementCover.text(), 'replacement-cover', '公开封面应立即返回替换后的 R2 对象')
assert.equal(replacementCover.headers.get('content-type'), 'image/jpeg', '替换封面应更新响应 MIME')

const removeCoverResponse = await adminRequest('/api/admin/projects/1/cover', { method: 'DELETE' })
assert.equal(removeCoverResponse.status, 200, '管理员应能移除项目封面')
assert.equal(projectRow.cover_object_key, null, '移除封面后 D1 不应继续标记项目具有封面')
assert.equal(mockR2Values.size, 0, '移除可执行文件和封面后 R2 不应残留项目对象')

const removedCover = await request('/api/projects/wawawa/cover')
assert.equal(removedCover.status, 404, '没有封面的项目图片接口应返回 404')
const projectWithoutCover = await request('/projects/wawawa')
const projectWithoutCoverBody = await projectWithoutCover.text()
assert.match(projectWithoutCoverBody, /style="--hero-image:[^"]*\/images\/wawawa-watch.webp/, 'Wawawa 移除上传封面后应使用内置示意图作横幅背景')
assert.doesNotMatch(projectWithoutCoverBody, /\/api\/projects\/wawawa\/cover|class="banner-square"/, '移除封面后不应引用旧图或显示侧图')
projectRow.slug = 'plain-project'
const plainProject = await request('/projects/plain-project')
assert.doesNotMatch(await plainProject.text(), /class="banner-square"|has-banner-background/, '未上传封面的其他项目应使用默认横幅且不显示侧图')
projectRow.slug = 'wawawa'

const aiTranslationCases = [
  ['/api/translations/ui?locale=en', 'messages', '[en] 首页'],
  ['/api/about?locale=ja', 'content', '[ja] 把复杂的事，'],
  ['/api/projects/wawawa?locale=en', 'project', '[en] ## 主要功能']
] as const

for (const [pathname, key, expected] of aiTranslationCases) {
  const response = await request(pathname)
  assert.equal(response.status, 200, `${pathname} 翻译状态码`)
  const data = await response.json() as Record<string, unknown>
  assert.match(JSON.stringify(data[key]), new RegExp(expected.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')), `${pathname} 翻译内容`)
}
assert.equal(aiCalls, aiTranslationCases.length, '英语和日语内容首次请求各调用一次 AI')
assert.ok(aiModels.every((model) => model === '@cf/google/gemma-4-26b-a4b-it'), '英语和日语翻译使用 Gemma 4')
assert.equal(resolveFooterContent(null, 'en').footerCredit, 'This site was built with help from AI.')
assert.deepEqual(resolveFooterContent(null, 'ja'), {
  footerTitle: 'フォローする',
  footerCredit: 'このサイトはAIの支援を受けて制作しました。',
  footerCopyright: '©2027 MEIKEN. 無断転載を禁じます。'
})

const traditionalResponse = await request('/api/projects?page=1&locale=zh-TW')
assert.equal(traditionalResponse.status, 200, '繁体中文项目状态码')
const traditionalData = await traditionalResponse.json() as { projects: Array<{ name: string; desc: string }> }
assert.equal(traditionalData.projects[0]?.name, '搖晃發聲程式', '繁体中文标题使用台湾词汇转换')
assert.equal(traditionalData.projects[0]?.desc, '檢測搖晃動作並播放音效。', '繁体中文说明使用台湾词汇转换')

for (const [pathname, key, expected] of [
  ['/api/translations/ui?locale=zh-TW', 'messages', '首頁'],
  ['/api/about?locale=zh-TW', 'content', '把複雜的事，'],
  ['/api/projects/wawawa?locale=zh-TW', 'project', '檢測搖晃動作並播放音效。'],
  ['/api/site-methods?category=donation&locale=zh-TW', 'methods', '通過愛發電支援本站']
] as const) {
  const response = await request(pathname)
  assert.equal(response.status, 200, `${pathname} 繁体中文状态码`)
  const data = await response.json() as Record<string, unknown>
  assert.match(JSON.stringify(data[key]), new RegExp(expected), `${pathname} 使用台湾词汇转换`)
}
assert.equal(aiCalls, aiTranslationCases.length, '繁体中文转换不调用 AI')

const contactResponse = await request('/api/site-methods?category=contact&locale=en')
assert.equal(contactResponse.status, 200, '联系方式状态码')
const contactData = await contactResponse.json() as { methods: Array<{ name: string; description: string }> }
assert.deepEqual(
  contactData.methods.map(({ name, description }) => ({ name, description })),
  [{ name: siteMethodRow.name, description: siteMethodRow.description }],
  '联系方式的 strong 和 small 内容保持简体中文'
)
assert.equal(aiCalls, aiTranslationCases.length, '联系方式无需调用 AI 翻译')

const donationResponse = await request('/api/site-methods?category=donation&locale=en')
assert.equal(donationResponse.status, 200, '捐助方式状态码')
const donationData = await donationResponse.json() as { methods: Array<{ name: string; description: string }> }
assert.equal(donationData.methods[0]?.name, donationMethodRow.name, '捐助方式 h2 保持简体中文')
assert.equal(donationData.methods[0]?.description, `[en] ${donationMethodRow.description}`, '捐助方式说明按语言翻译')
assert.equal(aiCalls, aiTranslationCases.length + 1, '捐助方式首次请求只翻译说明')

await request('/api/translations/ui?locale=en')
assert.equal(aiCalls, aiTranslationCases.length + 1, '相同源内容和语言应命中 D1 翻译缓存')

type ProjectListResponse = { projects: Project[]; pagination: ProjectPagination; categories: PublicProjectCategory[] }
const filteredProjects = await request('/api/projects?page=1&category=7&locale=en')
assert.equal(filteredProjects.status, 200)
const filteredData = await filteredProjects.json() as ProjectListResponse
assert.deepEqual(filteredData.categories, [publishedCategory], '分类选项沿用后台名称')
assert.equal(filteredData.pagination.total, 1, '筛选后的分页总数来自匹配分类')
assert.equal(filteredData.projects[0]?.categoryName, publishedCategory.name, '翻译后卡片保留分类名称')
assert.equal(filteredData.projects[0]?.name, '[en] 摇晃发声程序')
assert.deepEqual(filteredData.projects[0]?.tags, [
  { key: '安卓应用', label: '[en] 安卓应用' },
  { key: '穿戴设备', label: 'Wearables, accessories' }
], '按分类加载英语标签时应保留原始键，并将译文标点保留在同一个标签中')
const japaneseFiltered = await (await request('/api/projects?page=1&category=7&locale=ja')).json() as ProjectListResponse
assert.deepEqual(japaneseFiltered.projects[0]?.tags, [
  { key: '安卓应用', label: '[ja] 安卓应用' },
  { key: '穿戴设备', label: 'ウェアラブル / 周辺機器' }
], '切换日语后标签键应与英语保持一致')
const sourceFiltered = await (await request('/api/projects?page=1&category=7&locale=zh-CN')).json() as ProjectListResponse
assert.deepEqual(sourceFiltered.projects[0]?.tags, [
  { key: '安卓应用', label: '安卓应用' },
  { key: '穿戴设备', label: '穿戴设备' }
], '简体标签应与译文共享相同的筛选键')
assert.ok(translationCache.has('project-list|category:7:page:1|en'), '分类列表与全站列表的翻译缓存分开')
const unknownCategory = await (await request('/api/projects?category=999&locale=en')).json() as ProjectListResponse
assert.deepEqual(unknownCategory.projects, [])
assert.equal(unknownCategory.pagination.total, 0)
assert.deepEqual(unknownCategory.categories, [publishedCategory], '所选分类没有项目时仍可选择其他分类')
assert.equal((await request('/api/projects?category=-7')).status, 400, '拒绝无效分类 ID')

assert.equal((await request('/api/admin/home', false)).status, 404, '未登录应无法读取首页编辑接口')
assert.deepEqual(await (await adminRequest('/api/admin/home')).json(), { content: DEFAULT_HOME_CONTENT }, '新数据库默认编辑值')
const saveHome = (content: Partial<HomeContent>) => adminRequest('/api/admin/home', {
  method: 'POST',
  headers: { 'content-type': 'application/json' },
  body: JSON.stringify(content)
})
assert.equal((await saveHome({ ...DEFAULT_HOME_CONTENT, bannerTitle: '   ' })).status, 400, '空白标题应拒绝保存')
assert.equal((await saveHome({ ...DEFAULT_HOME_CONTENT, viewAbout: '长'.repeat(37) })).status, 400, '超长按钮文案应拒绝保存')
assert.equal((await saveHome({ ...DEFAULT_HOME_CONTENT, projectListSubtitle: '长'.repeat(161) })).status, 400, '超长横幅副标题应拒绝保存')
assert.equal((await saveHome({ ...DEFAULT_HOME_CONTENT, footerTranslations: { en: { footerTitle: 'x'.repeat(61) } } })).status, 400, '其他语言的页脚字段也校验长度')
assert.equal((await saveHome({ ...DEFAULT_HOME_CONTENT, footerTranslations: { ja: [] } } as unknown as HomeContent)).status, 400, '拒绝无效的页脚语言数据')
assert.equal(hasHomeTable, false, '无效提交不创建表')
const changedHome = {
  ...DEFAULT_HOME_CONTENT,
  bannerTitle: '首页新标题 <示例>',
  bannerSubtitle: '首页专用横幅副标题',
  projectListSubtitle: '项目列表专用横幅副标题',
  aboutBannerSubtitle: '关于我专用横幅副标题',
  aboutTileTitle: '新版关于入口',
  footerTitle: '关注作者 <示例>',
  footerCredit: '由站长制作',
  footerCopyright: '©2028 MEIKEN. All rights reserved.',
  footerTranslations: {
    'zh-TW': { footerTitle: '追蹤作者', footerCopyright: '©2028 版權所有' },
    en: { footerTitle: 'Find me online', footerCredit: 'Made by the site owner', footerCopyright: '©2028 English original' },
    ja: { footerTitle: 'フォローする' }
  }
} satisfies HomeContent
assert.deepEqual(await (await saveHome(changedHome)).json(), { content: changedHome }, '首页发布结果')
await Promise.all(adminBackgroundTasks)
assert.deepEqual(await (await adminRequest('/api/admin/home')).json(), { content: changedHome }, '重新打开后台应读到已保存文案')
assert.deepEqual(await (await request('/api/home?locale=zh-CN', false)).json(), { content: changedHome }, '公开首页文案已更新')
const publishedHome = await (await request('/')).text()
assert.ok(publishedHome.includes('首页新标题 &lt;示例&gt;'), 'SSR 应渲染并转义首页标题')
assert.ok(publishedHome.includes('新版关于入口'), 'SSR 应渲染已发布的卡片文案')
for (const pathname of ['/', '/about', '/projects-list', '/projects/wawawa']) {
  const html = await (await request(pathname)).text()
  assert.match(html, /<footer class="site-footer".*?<h2>关注作者 &lt;示例&gt;<\/h2>/s, `${pathname} 应显示可编辑的全站页脚标题`)
  assert.match(html, /class="copyright"[^>]*>由站长制作<br>©2028 MEIKEN\. All rights reserved\.<\/p>/, `${pathname} 应显示两行版权`)
}
for (const [pathname, subtitle] of [
  ['/', changedHome.bannerSubtitle], ['/projects-list', changedHome.projectListSubtitle],
  ['/about', changedHome.aboutBannerSubtitle], ['/projects/wawawa', projectRow.banner_subtitle]
]) {
  const html = (await (await request(pathname)).text()).split('window.__MEIKEN_STATE__=')[0]
  assert.ok(html.includes(subtitle), `${pathname} 应在 SSR 中显示独立的横幅副标题`)
}
const translatedHome = await (await request('/api/home?locale=en', false)).json() as { content: HomeContent }
assert.equal(translatedHome.content.aboutTileTitle, '[en] 新版关于入口', '已保存的首页文案支持翻译')
assert.equal(translatedHome.content.projectListSubtitle, `[en] ${changedHome.projectListSubtitle}`)
const japaneseProject = await (await request('/api/projects/wawawa?locale=ja', false)).json()
assert.equal((japaneseProject as { project: { bannerSubtitle: string } }).project.bannerSubtitle, `[ja] ${projectRow.banner_subtitle}`)
for (const [locale, overrides] of Object.entries(changedHome.footerTranslations)) {
  const { content } = await (await request(`/api/home?locale=${locale}`, false)).json() as { content: HomeContent }
  assert.equal(content.footerTitle, overrides.footerTitle, `${locale} 页脚显示手动标题`)
  assert.equal(content.footerCredit, 'footerCredit' in overrides ? overrides.footerCredit : changedHome.footerCredit, `${locale} 页脚说明支持回退`)
  assert.equal(content.footerCopyright, 'footerCopyright' in overrides ? overrides.footerCopyright : changedHome.footerCopyright, `${locale} 页脚版权支持回退`)
}
const updatedHome = { ...changedHome, bannerTitle: '再次编辑的首页标题' }
const legacyPayload = Object.fromEntries(Object.entries(updatedHome)
  .filter(([key]) => !key.startsWith('footer') && key !== 'projectListSubtitle' && key !== 'aboutBannerSubtitle'))
assert.equal((await saveHome(legacyPayload)).status, 200, '旧版编辑器仍可保存首页文案')
await Promise.all(adminBackgroundTasks)
assert.deepEqual(await (await request('/api/home', false)).json(), { content: updatedHome }, '旧版提交应保留已保存的副标题和全站页脚')
const resetSubtitle = await saveHome({ ...updatedHome, projectListSubtitle: '   ' })
assert.equal(resetSubtitle.status, 200)
assert.equal((await resetSubtitle.json() as { content: HomeContent }).content.projectListSubtitle, undefined)
const resetList = (await (await request('/projects-list')).text()).split('window.__MEIKEN_STATE__=')[0]
assert.ok(resetList.includes(DEFAULT_HOME_CONTENT.bannerSubtitle), '清空自定义副标题应恢复默认')
await Promise.all(adminBackgroundTasks)
assert.equal((await saveHome(updatedHome)).status, 200)
await Promise.all(adminBackgroundTasks)
const aiCallsBeforeFooterUpdate = aiCalls
assert.equal((await saveHome({ ...updatedHome, footerTranslations: { en: { footerTitle: '   ' } } })).status, 200, '清空其他语言可恢复回退')
await Promise.all(adminBackgroundTasks)
const clearedFooter = await (await request('/api/home?locale=en', false)).json() as { content: HomeContent }
assert.equal(clearedFooter.content.footerTitle, changedHome.footerTitle)
assert.equal(clearedFooter.content.footerCopyright, changedHome.footerCopyright)
assert.equal(aiCalls, aiCallsBeforeFooterUpdate, '单独修改页脚可继续复用首页自动翻译缓存')
// 升级前保存的首页 JSON 没有页脚字段，仍应读取原有首页和默认页脚。
homeContentJson = JSON.stringify(legacyPayload)
assert.deepEqual(await (await adminRequest('/api/admin/home')).json(), {
  content: { ...DEFAULT_HOME_CONTENT, ...legacyPayload }
})
await request('/api/home?locale=en', false)

const uploadBackground = (slot: string, contentType = 'image/webp') => adminRequest(`/api/admin/site-backgrounds/${slot}`, {
  method: 'PUT', headers: { 'content-type': contentType }, body: coverBody
})
const removeBackground = (slot: SiteBackgroundSlot) => adminRequest(`/api/admin/site-backgrounds/${slot}`, { method: 'DELETE' })
const anonymousBackgroundUpload = await worker.fetch(new Request(`${origin}/api/admin/site-backgrounds/homeAbout`, {
  method: 'PUT', headers: { origin, 'content-type': 'image/webp' }, body: coverBody
}), turnstileEnv, {} as ExecutionContext)
assert.equal(anonymousBackgroundUpload.status, 404, '未登录不能更新卡片背景')
assert.equal((await uploadBackground('latestProject')).status, 400, '最新项目卡片背景不能单独覆盖')
assert.equal((await uploadBackground('projectDetailImage')).status, 400, '项目详情不应接受横幅右图')
assert.equal((await uploadBackground('homeAbout', 'image/svg+xml')).status, 415, '拒绝未支持的背景格式')

let backgroundContent: HomeContent
for (const [slot, pathname, sideImage] of [
  ['homeBanner', '/', false], ['homeAbout', '/', false], ['projectList', '/projects-list', false], ['aboutBanner', '/about', false],
  ['homeBannerImage', '/', true], ['projectListImage', '/projects-list', true], ['aboutBannerImage', '/about', true]
] as const) {
  const uploaded = await uploadBackground(slot)
  assert.equal(uploaded.status, 200)
  backgroundContent = (await uploaded.json() as { content: HomeContent }).content
  const url = siteBackgroundUrl(slot, backgroundContent.backgrounds?.[slot])
  assert.ok(url, `${slot} 应有版本化 URL`)
  const page = await (await request(pathname)).text()
  assert.match(page.split('window.__MEIKEN_STATE__=')[0], new RegExp(url), `${pathname} 应在 SSR 时直接应用 ${slot}`)
  if (sideImage) assert.ok(page.includes(`class="banner-side-image" src="${url}"`), `${slot} 应独立渲染为横幅右图`)
  const image = await request(url, false)
  assert.equal(image.status, 200)
  assert.match(image.headers.get('cache-control') || '', /immutable/)
  assert.deepEqual(new Uint8Array(await image.arrayBuffer()), coverBody)
}
const existingBackgrounds = backgroundContent!.backgrounds
const previousBackgroundUrl = siteBackgroundUrl('homeAbout', existingBackgrounds?.homeAbout)!
const replacement = await uploadBackground('homeAbout')
assert.equal(replacement.status, 200)
backgroundContent = (await replacement.json() as { content: HomeContent }).content
const replacementBgUrl = siteBackgroundUrl('homeAbout', backgroundContent.backgrounds?.homeAbout)!
assert.notEqual(replacementBgUrl, previousBackgroundUrl, '替换背景应刷新图片 URL')
assert.equal((await request(previousBackgroundUrl, false)).status, 404, '应清理被替换的背景图片')
assert.equal(backgroundContent.backgrounds?.aboutBanner, existingBackgrounds?.aboutBanner, '替换独立卡片不影响其他背景')

const aiCallsBeforeBackground = aiCalls
const translatedWithBackground = await (await request('/api/home?locale=en', false)).json() as { content: HomeContent }
assert.deepEqual(translatedWithBackground.content.backgrounds, backgroundContent.backgrounds, '各语言使用相同的背景')
assert.equal(aiCalls, aiCallsBeforeBackground, '改背景无需重新翻译文案')
assert.equal((await saveHome({ ...DEFAULT_HOME_CONTENT, bannerTitle: '文字修改' })).status, 200)
await Promise.all(adminBackgroundTasks)
const editedCopy = await (await request('/api/home', false)).json() as { content: HomeContent }
assert.deepEqual(editedCopy.content.backgrounds, backgroundContent.backgrounds, '文本保存应持久保留背景')
const removed = await removeBackground('homeAbout')
assert.equal(removed.status, 200)
const removedCopy = (await removed.json() as { content: HomeContent }).content
assert.equal(removedCopy.backgrounds?.homeAbout, undefined)
assert.equal(removedCopy.backgrounds?.homeBanner, backgroundContent.backgrounds?.homeBanner)
assert.equal((await request(replacementBgUrl, false)).status, 404, '恢复默认应移除旧自定义图片')
assert.ok(!(await (await request('/')).text()).includes(replacementBgUrl), '恢复默认后 SSR 不再引用已清除的图')
const homeSideUrl = siteBackgroundUrl('homeBannerImage', editedCopy.content.backgrounds?.homeBannerImage)!
assert.equal((await removeBackground('homeBannerImage')).status, 200)
const homeWithoutSideImage = (await (await request('/')).text()).split('window.__MEIKEN_STATE__=')[0]
assert.doesNotMatch(homeWithoutSideImage, /class="banner-square"/, '清除首页右图后不显示空白占位')
assert.ok(homeWithoutSideImage.includes(siteBackgroundUrl('homeBanner', editedCopy.content.backgrounds?.homeBanner)!), '清除右图不影响横幅背景')
assert.equal((await request(homeSideUrl, false)).status, 404)
const listAfterHomeImageRemoval = (await (await request('/projects-list')).text()).split('window.__MEIKEN_STATE__=')[0]
assert.ok(listAfterHomeImageRemoval.includes(siteBackgroundUrl('projectListImage', editedCopy.content.backgrounds?.projectListImage)!), '清除首页右图不影响项目列表右图')

for (const [pathname, expectedText] of [
  ['/admin', '正在检查登录状态'],
  ['/admin/home', '正在加载首页文案'],
  ['/admin/about', '正在加载关于页面内容'],
  ['/admin/categories', '正在加载分类'],
  ['/admin/projects/new', '正在加载编辑器'],
  ['/admin/projects/1/edit', '正在加载编辑器'],
  ['/admin/methods/new', '正在加载表单'],
  ['/admin/methods/1/edit', '正在加载表单']
]) {
  const response = await request(pathname, false)
  assert.equal(response.status, 404, `${pathname} 未授权状态码`)
  assert.match(await response.text(), new RegExp(expectedText), `${pathname} SSR 内容`)
}

await assertErrorPage('/route-that-does-not-exist', 404, 404)
await assertErrorPage('/500', 500, 500)
await assertErrorPage('/projects/database-error', 500, 500)
for (const path of ['/projects/missing', '/projects/missing/', '/projects/%E0%A4%A']) {
  const missing = await request(path)
  assert.equal(missing.status, 404, `${path} 应返回 HTTP 404`)
  assert.match(await missing.text(), /<h1>项目不存在<\/h1>/, `${path} 应预渲染项目不存在提示`)
}

const originalMarkdown = projectRow.markdown
try {
  projectRow.markdown = '## 原样保留 $&'
  const literalDetail = await request('/projects/wawawa/')
  assert.equal(literalDetail.status, 200, '带尾斜线的详情链接应正常打开')
  const html = await literalDetail.text()
  assert.match(html, /<h2>原样保留 \$&amp;<\/h2>/, 'SSR 应保留原始文本')
  const state = html.match(/<script>window\.__MEIKEN_STATE__=(.*?)<\/script>/s)?.[1]
  assert.ok(state, '应注入有效的 hydration 数据')
  assert.equal(JSON.parse(state).projects[0].markdown, projectRow.markdown)
} finally {
  projectRow.markdown = originalMarkdown
}

const asset = await request('/fonts/verify.woff2', false)
assert.equal(asset.status, 206, '静态资源回退状态码')
assert.equal(await asset.text(), 'static asset fallback', '静态资源回退响应')

const prewarmRequests: string[] = []
const fetchPrewarm: typeof fetch = async (input) => {
  const url = new URL(input instanceof Request ? input.url : input)
  prewarmRequests.push(`${url.pathname}${url.search}`)
  return request(`${url.pathname}${url.search}`, false)
}
const prewarmResult = await prewarmTranslations(origin, fetchPrewarm)
assert.deepEqual(prewarmResult, { origin, requests: 21, projects: 1, pages: 1 }, '预热摘要')
assert.equal(prewarmRequests.length, 22, '预热应先读取简体中文项目索引，再覆盖全部目标语言内容')
for (const locale of ['zh-TW', 'en', 'ja']) {
  assert.ok(prewarmRequests.includes(`/api/home?locale=${locale}`), `预热应覆盖 ${locale} 首页正文`)
}
assert.ok(prewarmRequests.includes('/api/projects/wawawa?locale=ja'), '预热应覆盖项目详情')
assert.ok(prewarmRequests.includes('/api/site-methods?category=donation&locale=en'), '预热应覆盖捐助方式')

prewarmRequests.length = 0
const invalidPrewarmPath = '/api/translations/ui?locale=zh-TW'
await assert.rejects(prewarmTranslations(origin, async (input, init) => {
  const url = new URL(input instanceof Request ? input.url : input)
  if (`${url.pathname}${url.search}` === invalidPrewarmPath) {
    prewarmRequests.push(invalidPrewarmPath)
    return new Response('<html>维护中</html>', { headers: { 'content-type': 'text/html' } })
  }
  return fetchPrewarm(input, init)
}), /响应缺少预期的 JSON 数据/)
assert.equal(prewarmRequests.filter(path => path === invalidPrewarmPath).length, 3, '无效响应应重试')
assert.ok(prewarmRequests.includes('/api/projects/wawawa?locale=ja'), '部分失败后仍应预热其余目标')

console.log('✓ 已知路由返回 SSR 200')
console.log('✓ Turnstile 校验要求正确 action、hostname、token 与 Worker secret')
console.log('✓ 公开页面在 Turnstile 验证前不返回 SSR 内容，验证后使用签名 HttpOnly Cookie 放行')
console.log('✓ 项目详情按 D1 元数据显示下载按钮，并通过私有 R2 binding 流式下载文件')
console.log('✓ 管理员可上传、替换和移除项目文件，D1 与 R2 状态同步更新')
console.log('✓ 项目列表和详情按 D1 元数据显示 R2 封面，管理员可上传、替换和移除')
console.log('✓ 界面、关于、项目列表、项目文章和捐助说明按语言翻译并命中缓存')
console.log('✓ 首页文案校验、首次保存、再次编辑、SSR、翻译和后台门禁')
console.log('✓ 最新项目封面、四处卡片背景的上传、替换、恢复默认及翻译缓存验证通过')
console.log('✓ 繁体中文使用 OpenCC 台湾词汇转换且不调用 AI')
console.log('✓ 英语与日语使用 Gemma 4 的结构化输出，并提供对应语言的默认页脚')
console.log('✓ 联系方式名称与说明、捐助方式标题保持简体中文')
console.log('✓ 未授权 Admin 与独立编辑路由返回 HTTP 404')
console.log('✓ 未知路由和不存在的项目返回 HTTP 404，SSR 原样保留文案')
console.log('✓ /500 渲染现有 500 页并返回 HTTP 500')
console.log('✓ SSR 异常渲染现有 500 页并返回 HTTP 500')
console.log('✓ 静态资源请求仍由 ASSETS binding 回退处理')
console.log('✓ 部署后预热覆盖三种目标语言，能识别无效响应并继续处理其余目标')
