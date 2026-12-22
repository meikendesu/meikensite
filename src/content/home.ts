export const DEFAULT_FOOTER_CONTENT = {
  footerTitle: 'FOLLOW ME',
  footerCredit: '本网站由AI辅助制作',
  footerCopyright: '©2027 MEIKEN. All rights reserved.'
} satisfies Record<string, string>

export const DEFAULT_HOME_PAGE_CONTENT = {
  bannerTitle: 'MEIKENです',
  bannerSubtitle: '一个不正经的???',
  latestProject: '最新项目',
  viewLatest: '查看最新项目',
  browseProjects: '浏览全部项目',
  aboutTileTitle: '谁这么神秘?',
  aboutTileSubtitle: '想视奸我么',
  viewAbout: '去看看',
  noProjects: '新的作品正在路上。'
} satisfies Record<string, string>

export const DEFAULT_HOME_CONTENT = { ...DEFAULT_HOME_PAGE_CONTENT, ...DEFAULT_FOOTER_CONTENT }
export type HomePageContent = typeof DEFAULT_HOME_PAGE_CONTENT
export type HomeContent = typeof DEFAULT_HOME_CONTENT

export const HOME_CONTENT_FIELDS = [
  { key: 'bannerTitle', label: '首屏标题', maxLength: 100 },
  { key: 'bannerSubtitle', label: '首屏副标题', maxLength: 160 },
  { key: 'latestProject', label: '最新项目卡片标题', maxLength: 60 },
  { key: 'noProjects', label: '暂无项目时的提示', maxLength: 100 },
  { key: 'viewLatest', label: '查看最新项目按钮', maxLength: 36 },
  { key: 'browseProjects', label: '浏览全部项目按钮', maxLength: 36 },
  { key: 'aboutTileTitle', label: '关于卡片标题', maxLength: 60 },
  { key: 'aboutTileSubtitle', label: '关于卡片副标题', maxLength: 100 },
  { key: 'viewAbout', label: '打开关于页按钮', maxLength: 36 }
] as const satisfies ReadonlyArray<{ key: keyof HomePageContent; label: string; maxLength: number }>

export const FOOTER_CONTENT_FIELDS = [
  { key: 'footerTitle', label: '页脚标题', maxLength: 60 },
  { key: 'footerCredit', label: '版权上方说明', maxLength: 120 },
  { key: 'footerCopyright', label: '版权文字', maxLength: 160 }
] as const satisfies ReadonlyArray<{ key: keyof typeof DEFAULT_FOOTER_CONTENT; label: string; maxLength: number }>

export function validateHomeContent(body: Record<string, unknown> | null | undefined) {
  const content = { ...DEFAULT_HOME_CONTENT }
  for (const { key, label, maxLength } of [...HOME_CONTENT_FIELDS, ...FOOTER_CONTENT_FIELDS]) {
    const value = body?.[key]
    if (typeof value !== 'string' || !value.trim()) return { error: `${label}不能为空。` }
    if (value.trim().length > maxLength) return { error: `${label}最多 ${maxLength} 个字符。` }
    content[key] = value.trim()
  }
  return { content }
}
