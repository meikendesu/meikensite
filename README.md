# MEIKEN 1.9.3 · Vue 3 + Vite SSR

Vue 3 + Cloudflare Workers SSR 个人站。项目文章、关于页面内容和管理员认证数据存储在 Cloudflare D1，项目封面与可执行文件存储在私有 Cloudflare R2 存储桶。

生产静态资源使用内容哈希与长期不可变缓存，内容页面保持服务端渲染，后台内容和按需翻译由 D1 与 Workers AI 提供。

公开界面采用半透明模糊页眉、蓝灰色页脚、深色横幅和方形控件，跟随系统浅色或深色模式。首页展示最新项目和关于入口。项目列表、项目详情和关于页各自独立，公开页头右侧提供语言切换，页脚显示社交图标和版权。历史设计和性能基线见 [DESIGN.md](./DESIGN.md) 与 [PERFORMANCE.md](./PERFORMANCE.md)。

## 技术栈

- Vue 3（`<script setup lang="ts">`）
- TypeScript 5.9（前端、SSR、构建脚本与 Cloudflare Worker）
- Tailwind CSS 4（Vite 插件、CSS-first 设计令牌与组件层）
- Vue Router 4（HTML5 history 路由）
- Vite 6（客户端 + SSR 构建）
- Cloudflare Workers + Assets
- Cloudflare Workers AI（访客选择语言后按需翻译公开内容）
- Cloudflare D1（项目文章、管理员密码哈希、登录会话）
- Cloudflare R2（管理员上传的页面背景、项目封面、可执行文件与安装包）
- Markdown It（安全模式，不执行文章中的原始 HTML）
- Font Awesome Free 7（本地依赖，不再依赖第三方 CDN）
- 系统字体优先，按语言选择中日韩字体，本地 Noto Sans CJK 用于缺字后备

## 主要目录

```text
meikensite/
├── worker.ts               # Worker SSR 与 API 入口
├── wrangler.jsonc          # Assets、D1、R2 和日志配置
├── migrations/             # D1 数据库迁移（项目、联系方式、捐助方式）
├── src/
│   ├── entry-client.ts     # 浏览器 hydration 入口
│   ├── entry-server.ts     # SSR 入口
│   ├── router.ts           # 页面路由与按需拆包
│   ├── fonts.css           # Noto Sans 与 Noto Sans CJK 单文件字体声明
│   ├── styles.css          # Tailwind 入口、设计令牌与语义组件层
│   ├── assets/fonts/noto/  # 本地 Noto Sans 可变 WOFF2 字体与许可证
│   ├── data/projects.ts    # 项目数据 store / API 客户端
│   ├── data/freeFontAwesomeIcons.ts # 构建前自动生成的免费图标目录
│   ├── components/         # 自定义下拉框、图标选择器等复用组件
│   └── views/              # 公开页面、Admin 列表与独立编辑页面
├── scripts/                # 字体/图标更新、Worker 回归验证
└── public/                 # 无需打包转换的静态资源
```

## 常用命令

```bash
npm ci                      # 按锁文件安装依赖，推荐使用 Node.js 24 LTS
npm run verify              # 依次执行类型、界面、动效、生产构建与 Worker 回归验证
npm run dev                 # 仅启动 Vite 客户端，不包含 Worker API
npm run typecheck           # 生成 Worker 绑定类型并检查全部 TypeScript/Vue 文件
npm run verify:ui           # 验证参考布局 SSR、真实内容注入、旧链接定位和独立页面
npm run verify:motion       # 验证动效弹簧、减少动态效果和资源清理
npm run fonts:update        # 从官方在线源更新两个本地 Noto 可变 WOFF2 字体
npm run build               # 更新免费图标目录并产出 dist/client 与 dist/server
npm run verify:worker       # 构建并执行 SSR、错误页和静态资源回归检查
npm run preview             # 预览 dist/client
npm run db:migrate:local    # 初始化本地 D1
npm run dev:worker          # 构建并启动完整 Worker + D1 环境
```

依赖审计可用 `npm audit --registry=https://registry.npmjs.org`，此命令使用 npm 官方审计接口。

## 页面路由

| 路径 | 用途 |
| --- | --- |
| `/` | 首页，展示最新项目和关于入口，继续支持旧的页面锚点 |
| `/about` | 关于页左侧显示介绍与个人信息，右侧显示捐助方式 |
| `/projects-list` | 已发布项目列表，每页 10 条，支持分类和当前页标签叠加筛选。分类、标签和页码同步到 URL，刷新或从详情页返回时可恢复 |
| `/projects` | 兼容旧列表链接，重定向至 `/projects-list` |
| `/projects/:slug` | Markdown 项目详情，已通过访问验证的访客请求不存在的项目时返回 HTTP 404 |
| `/contact` | 兼容旧链接，定位到 `/#contact` |
| `/support` | 与旧书签 `/#support` 一样，定位到 `/about#support` |
| `/admin` | 私有管理员入口；未授权访问返回 HTTP 404 |
| `/admin/home` | 编辑首页文案、卡片背景、项目列表与关于我横幅副标题、各页横幅右图和多语言页脚 |
| `/admin/about` | 简体中文关于页面编辑 |
| `/admin/categories` | 添加、重命名、删除项目分类并查看关联项目数量 |
| `/admin/projects/new` | 新建项目，设置 Markdown 正文、分类和横幅副标题 |
| `/admin/projects/:id/edit` | 编辑已有项目，支持设置、更换或取消分类 |
| `/admin/methods/new` | 独立的联系方式/捐助方式添加页面 |
| `/admin/methods/:id/edit` | 独立的联系方式/捐助方式编辑页面 |

## 本地使用 Admin

首次准备：

```bash
npm install
npm run db:migrate:local
Copy-Item .dev.vars.example .dev.vars # Windows PowerShell
npm run dev:worker
```

先把 `.dev.vars` 中的 `ADMIN_ENTRY_KEY` 换成长随机值，再打开：

```text
http://127.0.0.1:8787/admin#access=你的ADMIN_ENTRY_KEY
```

URL 片段不会发送到 Worker；页面会以同源请求换取最长 12 小时的 `HttpOnly` 门禁 Cookie，并立即从地址栏清除片段。直接访问 `/admin`、后台子路径或后台 API 会返回 404。

进入登录页后：

1. 完成 Cloudflare Turnstile 人机验证，再使用初始密码 `123456` 登录。
2. 首次登录会被强制要求设置至少 8 个字符的新密码。
3. 新建或编辑项目必须填写发布日期和更新日期；内置 Markdown 工具栏支持标题、粗体、斜体、链接、列表、引用和代码，并同步显示实时预览。
4. 项目编辑页可以上传一个不超过 10 MB 的 JPG、PNG、WebP 或 AVIF 横向封面。项目列表将其显示为缩略图，项目详情将其铺作横幅背景。
5. 项目编辑页可以选择一个不超过 100 MB 的可执行文件或安装包；封面和项目文件保存时都会直接流式上传到 R2，已有资源可以替换或显式移除，不重新选择时会保留原资源。
6. 勾选“公开发布”后保存，文章会出现在 `/projects-list`；只有已发布且已上传文件的项目详情会显示下载按钮。详情页可以通过站名回到主页，也有项目列表和相邻项目入口。
7. 联系方式和捐助方式在两个独立分组中管理；使用每张卡片左侧把手，只能在当前分组内拖动排序。
8. 方式编辑页可搜索并选择 Font Awesome 的全部免费图标，自定义下拉框不会调用浏览器原生弹层，表单下方会实时预览公开页面效果。
9. 加密货币捐助方式填写公开收款地址并勾选“自动生成二维码”后，Worker 会根据数据库中的当前地址生成 SVG 二维码。
10. 关于页面、项目文章、联系方式与捐助方式都只维护简体中文源内容。繁体中文由 Worker 使用 OpenCC 台湾词汇表即时转换；需要自动翻译的英语和日语文案由 Workers AI 的 Gemma 4 26B A4B 翻译并缓存到 D1。部署完成后会通过线上 Worker 预热缓存，包括首页正文。管理端保存内容后也会在响应返回后后台刷新相关翻译。翻译结果经过结构校验，源内容或翻译版本修改后缓存会自动失效，访客遇到冷缓存时仍有同步翻译兜底。
11. 在「首页文案」中可以编辑首屏标题和副标题、两个卡片的文案及按钮。全站页脚可按简体中文、繁體中文、English 和日本語分别填写标题、版权上方说明和版权文字。切换编辑语言会保留草稿，点击「保存首页文案」提交所有版本。首页文案按需翻译，页脚优先显示该语言的手填文案。字段留空时，内置文案使用对应语言的默认文字，已自定义的简体中文文案沿用原文。首次成功保存时，Worker 会在现有 D1 中初始化 `home_content` 表。最新项目名称通过「项目文章」编辑。

12. 在「首页文案与页面图片」中，可以为首页首屏、首页「关于我」卡片、项目列表横幅和关于页横幅分别上传或恢复默认背景。首页、项目列表和关于页的横幅右图也各自独立设置，清除后隐藏。图片支持 JPG、PNG、WebP、AVIF，最多 10 MB，通过 R2 提供并在操作成功后立即生效。首页「最新项目」卡片跟随最新已发布项目的封面。普通项目未设置封面时使用纯色，Wawawa 使用其内置封面。项目列表中各项目的封面仍在对应项目编辑页管理。

密码不会明文保存。Worker 使用 PBKDF2-SHA-256 和随机盐生成密码哈希；会话令牌只以 SHA-256 摘要写入 D1，并通过 `HttpOnly`、`Secure`、`SameSite=Strict` Cookie 发送。

管理员登录还会在 Worker 内调用 Turnstile Siteverify，并严格校验 `success`、`admin_login` action 和部署环境允许的 hostname。生产密钥存储为 Worker secret `TURNSTILE_SECRET`，不会提交到仓库；生产 hostname 通过 `TURNSTILE_HOSTNAMES=983765.xyz` 固定，本地开发则在 `.dev.vars` 中使用 `localhost,127.0.0.1`。

公开页面首次访问时也会先显示独立的 Turnstile 验证页。Cloudflare Assets 对 `/` 和 `/index.html` 启用 `run_worker_first`，避免缓存的 SPA 壳绕过门禁；Worker 在 Siteverify 严格校验 `site_access` action 与 hostname 后签发最长 24 小时的加密签名 `HttpOnly` Cookie，验证前不会执行或返回 Vue SSR 页面内容。其他静态资源和公开内容 API 不经过页面门禁，以保证资源缓存、翻译预热与部署流程正常；后台继续使用私有入口和登录 Turnstile，不重复显示全站验证。

## 添加并部署 Cloudflare D1 与 R2

先登录 Cloudflare，并创建生产数据库：

```bash
npx wrangler login
npx wrangler d1 create meikensite-db
npx wrangler r2 bucket create meiken-storage
```

Cloudflare R2 存储桶名称不能包含下划线，因此需求中的逻辑名称 `meiken_storage` 在配置中使用合法的实际桶名 `meiken-storage`。Worker 通过 `PROJECT_FILES` binding 访问该私有桶，不需要公开 R2 域名。

命令会输出 `database_id`。把它加入 `wrangler.jsonc` 的现有 `d1_databases[0]`：

```jsonc
{
  "binding": "DB",
  "database_name": "meikensite-db",
  "database_id": "这里填写命令返回的 UUID",
  "migrations_dir": "migrations"
}
```

初始化生产表、设置私有入口密钥并部署：

```bash
npm run db:migrate:remote
npx wrangler secret put ADMIN_ENTRY_KEY
npm run deploy
```

`migrations/0001_admin_projects.sql` 会创建管理员、会话、项目表并迁移原有 Wawawa 项目文章；`migrations/0004_site_methods.sql` 会创建联系方式和捐助方式表；`migrations/0005_about_content_and_project_dates.sql` 会加入关于页面内容以及项目发布日期字段；`migrations/0006_on_demand_translation_cache.sql` 会清理旧的非简体中文关于页副本，并建立按需翻译缓存；`migrations/0007_project_executables.sql` 会为项目加入 R2 可执行文件元数据；`migrations/0008_project_cover_images.sql` 会加入 R2 封面图片元数据。`wrangler.jsonc` 已声明 `AI` 与 `PROJECT_FILES` binding，不需要额外提供模型或 R2 API Key。生产站通过私有入口打开登录页后，首次仍使用 `123456`，登录后必须立刻修改。

`npm run deploy` 会先构建并部署 Worker，再运行 `scripts/prewarm-translations.ts` 请求线上公开接口；AI 调用始终发生在已部署的 Worker 内。Cloudflare Workers Builds 保持 Build command 为 `npm run build`，并将 Deploy command 设置为 `npm run deploy:worker`，避免重复构建，同时让 GitHub 后续每次推送都自动完成部署和预热。自定义域名变化时，可通过 `MEIKEN_SITE_URL=https://你的域名 npm run translations:prewarm` 指定预热地址。

升级到支持项目分类和横幅副标题的版本时，先运行 `npm run db:migrate:remote` 应用迁移 `0009`，再部署 Worker。

英语和日语翻译使用 Cloudflare Workers AI 的免费额度；繁体中文转换不消耗 AI 额度。额度耗尽或模型暂时不可用时，语言切换器会提示自动翻译失败。自动翻译的内容可以回退到简体中文，手动填写的页脚仍使用所选语言。相同源内容、语言和翻译版本会直接复用 D1 缓存。

生产私有入口格式如下，请勿公开或提交真实密钥：

```text
https://你的域名/admin#access=你的ADMIN_ENTRY_KEY
```

客户端路由与异步条目加载期间，顶部显示不遮挡页面的圆环提示，加载完成后立即隐藏。首页在 SSR 阶段读取关于、已发布项目和联系方式，关于页同时读取捐助方式。页脚按后台配置的顺序显示已启用联系方式的 Font Awesome 图标。后台保存、排序或删除后，返回公开页即可看到最新配置。

项目封面优先使用管理员上传的 R2 图片，URL 带上传版本用于刷新缓存。Wawawa 没有封面时使用内置示意图，其他无封面项目在网格中使用纯色封面。项目详情根据文件元数据决定是否显示下载按钮；下载请求由 Worker 校验已发布项目后从私有 R2 桶流式返回，并强制使用附件下载。参考横幅资源位于 `public/images/reference-banner.svg`。

备份生产文章：

```bash
npx wrangler d1 export meikensite-db --remote --output backup.sql
```

## 联系方式与捐助信息

- 联系方式和捐助方式均存储在 D1 的 `site_methods` 表，通过 `/admin` 管理，不再修改 Vue 页面中的硬编码数组。
- 关于页的捐助列表显示方式名称和网络说明，二维码、复制与打开链接使用图标按钮。收款地址可在后台编辑，也可通过公开页面的复制图标取得。
- USDT、ETH、BTC 初始值仍是醒目的“待填写”占位内容，且默认不开启二维码；填写真实公开地址后再启用二维码。
- 二维码由 `/api/site-methods/:id/qr` 按数据库中的当前地址动态生成，修改地址后不需要替换或提交静态二维码文件。
- 数据库只允许保存公开收款地址，不要写入钱包私钥、助记词、PayPal 密钥或真实后台密码。
