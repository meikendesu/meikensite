import assert from 'node:assert/strict'
import { createServer } from 'vite'

// 使用真实 Vue SSR 和路由验证界面仍能读取后台内容。
const server = await createServer({ server: { middlewareMode: true }, appType: 'custom' })
try {
  const { render } = await server.ssrLoadModule('/src/entry-server.ts')
  const { createApp } = await server.ssrLoadModule('/src/app.ts')
  const { createSiteMethodStore } = await server.ssrLoadModule('/src/data/siteMethods.ts')
  const { locale, setLocale, t, initLocale } = await server.ssrLoadModule('/src/i18n/index.ts')
  const about = {
    locale: 'zh-CN', heroTitleLine1: '真实个人介绍，', heroTitleLine2: '来自后台。',
    heroCopy: '个人说明', introHeading: '自我介绍', introParagraph1: '后台维护的介绍正文。',
    introParagraph2: '第二段内容。', factsJson: '[{"label":"身份","value":"开发者"}]'
  }
  const project = {
    id: 1, slug: 'real-project', name: '后台项目', tag: '应用', desc: '项目介绍', markdown: '## 正文',
    published: 1, publishedAt: '2026-11-01', updatedAt: '2026-11-02', hasCover: 0, hasExecutable: 0
  }
  const methods = [
    { id: 1, category: 'contact', methodKey: 'email', name: '电子邮箱', description: '邮件联系', value: 'hello@example.com', actionType: 'email', icon: 'fa-regular fa-envelope', enabled: 1, qrEnabled: 0, sortOrder: 30 },
    { id: 2, category: 'donation', methodKey: 'support', name: '支持入口', description: '支持创作', value: 'fixture-donation-address', actionType: 'crypto', icon: 'fa-solid fa-heart', enabled: 1, qrEnabled: 1, sortOrder: 10 },
    { id: 3, category: 'contact', methodKey: 'social', name: '站外主页', description: '', value: 'https://example.com/social', actionType: 'link', icon: 'fa-brands fa-github', enabled: 1, qrEnabled: 0, sortOrder: 10 },
    { id: 4, category: 'contact', methodKey: 'copy', name: '复制账号', description: '', value: 'example-account', actionType: 'copy', icon: 'fa-regular fa-copy', enabled: 1, qrEnabled: 0, sortOrder: 20 },
    { id: 5, category: 'contact', methodKey: 'hidden', name: '隐藏条目', description: '', value: 'https://example.com/hidden', actionType: 'link', icon: 'fa-solid fa-lock', enabled: 0, qrEnabled: 0, sortOrder: 0 }
  ]
  const env = { DB: { prepare(sql: string) {
    let params: unknown[] = []
    return {
      bind(...values: unknown[]) { params = values; return this },
      async first() {
        if (sql.includes('about_content')) return about
        if (sql.includes('COUNT(*)')) return { count: 1 }
        if (sql.includes('FROM projects')) return project
        return null
      },
      async all() {
        if (sql.includes('FROM projects')) return { results: [project] }
        if (sql.includes('FROM site_methods')) return {
          results: methods.filter(m => m.enabled && (!params[0] || m.category === params[0])).sort((a, b) => a.sortOrder - b.sortOrder || a.id - b.id)
        }
        return { results: [] }
      }
    }
  } } }
  const home = await render('/', undefined, env)
  assert.ok(!home.html.includes('class="page-loading"'), '首页 SSR 已有正文时不应覆盖加载提示')
  let previous = -1
  for (const id of ['home', 'projects', 'about', 'contact']) {
    const position = home.html.indexOf(`id="${id}"`)
    assert.ok(position > previous, `主页应依次渲染 ${id} 区块`)
    previous = position
  }
  for (const text of ['MEIKENです', '最新项目', '后台维护的介绍正文。', '后台项目', 'mailto:hello@example.com', '浏览全部项目', 'FOLLOW ME']) {
    assert.ok(home.html.includes(text), `首页 SSR 应提供真实内容及入口：${text}`)
  }
  assert.ok(home.html.includes('href="/projects-list"'), '浏览全部项目应进入独立列表路径')
  assert.ok(home.html.includes('/projects/real-project'), '精选项目应链接独立详情')
  assert.equal(home.projects.length, 1)
  assert.equal(home.siteMethods.length, 3, '首页只预加载已启用的联系方式')
  assert.ok(!home.html.includes('id="support"'), '捐助区只在关于页展示')
  assert.match(home.html, /<header class="site-header".*?class="locale-switcher-trigger".*?<\/header>/s, '语言选择应位于公开页头')
  assert.match(home.html, /id="site-language-menu"[^>]*role="group"[^>]*style="display:none;?"/, '收起的语言选项应隐藏并保留控件关联')
  assert.match(home.html, /lang="zh-CN" aria-pressed="true"/, '当前语言应提供选中状态')
  const footer = home.html.match(/<footer class="site-footer".*?<\/footer>/s)?.[0] || ''
  assert.ok(footer)
  const contactIcons = [...footer.matchAll(/<(a|button) ([^>]+)><i class="([^"]+)" aria-hidden="true"><\/i><\/\1>/g)]
  assert.deepEqual(contactIcons.map(([, tag, attrs, icon]) => [
    tag, attrs.match(/aria-label="([^"]+)"/)?.[1], icon, attrs.match(/href="([^"]+)"/)?.[1]
  ]), [
    ['a', '站外主页', 'fa-brands fa-github', 'https://example.com/social'],
    ['button', '复制账号', 'fa-regular fa-copy', undefined],
    ['a', '电子邮箱', 'fa-regular fa-envelope', 'mailto:hello@example.com']
  ], '页脚按后台顺序显示已启用的图标，并应用配置的操作')
  assert.doesNotMatch(footer, /href="\/#contact"|href="\/about#support"|locale-switcher/, '页脚仅保留社交图标和版权')
  assert.equal(home.aboutContent.introParagraph1, about.introParagraph1)
  for (const [path, target, hash] of [['/contact', '/', '#contact'], ['/support', '/about', '#support']]) {
    const { router } = createApp({ url: path })
    await router.push(path)
    await router.isReady()
    assert.equal(router.currentRoute.value.path, target)
    assert.equal(router.currentRoute.value.hash, hash)
    const legacy = await render(path, undefined, env)
    assert.ok(legacy.html.includes('后台维护的介绍正文。'), '旧链接也应预加载整页内容')
  }
  for (const path of ['/about', '/projects-list', '/projects/real-project']) {
    const { router } = createApp({ url: path })
    await router.push(path)
    assert.equal(router.currentRoute.value.path, path, '项目列表和详情应独立保留')
  }
  const { router: legacyProjectsRouter } = createApp({ url: '/projects' })
  await legacyProjectsRouter.push('/projects')
  assert.equal(legacyProjectsRouter.currentRoute.value.path, '/projects-list', '旧项目列表链接应转到新路径')
  const list = await render('/projects-list', undefined, env)
  assert.equal(list.projects.length, 1, '新列表路径应继续预加载项目数据')
  assert.ok(list.html.includes('后台项目'), '新列表路径应正常渲染项目')
  assert.ok(list.html.includes('class="site-nav"'), '独立列表使用统一顶部导航')
  assert.ok(list.html.includes('class="project-filters"'), '列表应渲染标签筛选入口')
  assert.match(list.html, /<a\b(?=[^>]*href="\/projects\/real-project")(?=[^>]*class="project-card")[^>]*>.*?class="card-cover".*?class="project-card-copy"/s,
    '项目封面和正文应位于同一个可点击卡片中')
  function hrefForLabel(html: string, label: string) {
    const link = [...html.matchAll(/<a\b([^>]*)>(.*?)<\/a>/gs)].find(match => match[2].replace(/<[^>]*>/g, '').trim() === label)
    return link?.[1].match(/href="([^"]*)"/)?.[1]
  }
  assert.equal(hrefForLabel(list.html, 'MEIKEN’s Site'), '/', '站名入口应回到主页')
  const aboutPage = await render('/about', undefined, env)
  assert.ok(aboutPage.html.includes('<h1>关于我</h1>'))
  assert.ok(aboutPage.html.includes(about.introParagraph1))
  assert.ok(aboutPage.html.includes('mailto:hello@example.com'))
  assert.match(aboutPage.html, /class="about-copy".*?开发者.*?<\/div><aside id="support" class="support-section"/s)
  assert.equal(hrefForLabel(aboutPage.html, '浏览全部项目'), undefined, '独立关于页应移除浏览全部项目按钮')
  assert.match(aboutPage.html, /aria-labelledby="support-heading"><h2 id="support-heading">请我喝一杯咖啡吧<\/h2><div class="payment-list">(?:<!--\[-->)?<article class="payment-card">/)
  assert.ok(aboutPage.html.includes('支持创作'), '关于页应渲染后台维护的捐助方式')
  assert.doesNotMatch(aboutPage.html, /fixture-donation-address|每一份小小的支持/, '捐助区应隐藏地址和介绍文案')
  assert.match(aboutPage.html, /class="qr-show-btn"[^>]*aria-label="展示二维码 · 支持入口"><i class="fa-solid fa-qrcode" aria-hidden="true"><\/i><\/button>/)
  assert.match(aboutPage.html, /class="payment-action-btn"[^>]*aria-label="复制 · 支持入口"><i class="fa-regular fa-copy" aria-hidden="true"><\/i><\/button>/)
  assert.ok((await render('/support', undefined, env)).html.includes('支持创作'), '旧捐助路径预渲染关于页的捐助区')
  const detail = await render('/projects/real-project', undefined, env)
  assert.equal(hrefForLabel(detail.html, 'MEIKEN’s Site'), '/', '详情应保留主页入口')
  assert.equal(hrefForLabel(detail.html, '项目列表'), '/projects-list', '详情页应提供新的项目列表入口')
  assert.ok(detail.html.includes('<h2>正文</h2>'), '详情应渲染真实 Markdown 正文')
  const admin = await render('/admin', undefined, env)
  assert.ok(admin.html.includes('aria-label="管理导航"'))
  assert.ok(!admin.html.includes('FOLLOW ME'), '后台保留独立管理导航')
  const { router: anchorRouter } = createApp({ url: '/' })
  await anchorRouter.push('/')
  const current = anchorRouter.currentRoute.value
  assert.deepEqual(await anchorRouter.options.scrollBehavior({ ...current, hash: '#access=local-test-only' }, current, null), { top: 0 }, '私有入口片段不应交给 CSS 选择器解析')
  assert.equal((await anchorRouter.options.scrollBehavior({ ...current, hash: '#about' }, current, null)).el, '#about', '已知区块应正常定位')
  const empty = await render('/')
  assert.ok((await render('/about')).html.includes('id="support"'), '数据未就绪时仍应保留捐助导航目标')
  assert.ok(!empty.html.includes('后台项目'), '空数据不能展示虚构项目')
  const initialContact = { ...methods[0], enabled: true }
  const updatedContact = { ...initialContact, name: '新名称', icon: 'fa-solid fa-at' }
  const store = createSiteMethodStore([initialContact])
  const originalFetch = globalThis.fetch
  const pending: Array<(response: Response) => void> = []
  globalThis.fetch = (_url, options) => {
    assert.equal(options?.cache, 'no-store')
    return new Promise<Response>(resolve => pending.push(resolve))
  }
  try {
    const oldRequest = store.loadMethods('contact', true)
    store.invalidateMethods('contact')
    const freshRequest = store.loadMethods('contact')
    pending[1](Response.json({ methods: [updatedContact] }))
    await freshRequest
    pending[0](Response.json({ methods: [initialContact] }))
    await oldRequest
    assert.deepEqual(store.methods.value, [updatedContact], '较晚返回的旧请求不能覆盖后台已保存的配置')
  } finally {
    globalThis.fetch = originalFetch
  }

  pending.length = 0
  globalThis.fetch = () => new Promise<Response>(resolve => pending.push(resolve))
  try {
    const savedLocaleRequest = setLocale('ja')
    const chosenLocaleRequest = setLocale('en')
    pending[1](Response.json({ messages: { language: { label: 'Language' } } }))
    await chosenLocaleRequest
    pending[0](Response.json({ messages: { language: { label: '言語' } } }))
    await savedLocaleRequest
    assert.equal(locale.value, 'en', '延迟返回的旧语言请求不能覆盖最新选择')
    assert.equal(t('language.label'), 'Language')
  } finally {
    initLocale()
    globalThis.fetch = originalFetch
  }
  console.log('✓ SSR 布局、后台数据、旧链接、独立页面、空状态和语言请求顺序验证通过')
} finally {
  await server.close()
}
