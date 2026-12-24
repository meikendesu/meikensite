import type { Locale } from '../types'
import { isLocale, LOCALE_OPTIONS } from './translationConfig'
import { isBackgroundVersion, SITE_IMAGE_FIELDS, type SiteBackgrounds } from './siteBackgrounds'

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
export type FooterContent = typeof DEFAULT_FOOTER_CONTENT
export type FooterTranslations = Partial<Record<Exclude<Locale, 'zh-CN'>, Partial<FooterContent>>>
export type HomeContent = typeof DEFAULT_HOME_CONTENT & {
  projectListSubtitle?: string
  aboutBannerSubtitle?: string
  footerTranslations?: FooterTranslations
  backgrounds?: SiteBackgrounds
}

const LOCALIZED_FOOTER_DEFAULTS: FooterTranslations = {
  'zh-TW': { footerCredit: '本網站由AI輔助製作' },
  en: { footerCredit: 'This site was built with help from AI.' },
  ja: {
    footerTitle: 'フォローする',
    footerCredit: 'このサイトはAIの支援を受けて制作しました。',
    footerCopyright: '©2027 MEIKEN. 無断転載を禁じます。'
  }
}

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

export const PAGE_BANNER_SUBTITLE_FIELDS = [
  { key: 'projectListSubtitle', label: '项目列表横幅副标题', maxLength: 160 },
  { key: 'aboutBannerSubtitle', label: '关于我横幅副标题', maxLength: 160 }
] as const satisfies ReadonlyArray<{ key: keyof HomeContent; label: string; maxLength: number }>

export const FOOTER_CONTENT_FIELDS = [
  { key: 'footerTitle', label: '页脚标题', maxLength: 60 },
  { key: 'footerCredit', label: '版权上方说明', maxLength: 120 },
  { key: 'footerCopyright', label: '版权文字', maxLength: 160 }
] as const satisfies ReadonlyArray<{ key: keyof typeof DEFAULT_FOOTER_CONTENT; label: string; maxLength: number }>

export function resolveFooterContent(content: HomeContent | null | undefined, locale: Locale): FooterContent {
  const footer = { ...DEFAULT_FOOTER_CONTENT }
  const localizedDefaults = locale === 'zh-CN' ? undefined : LOCALIZED_FOOTER_DEFAULTS[locale]
  const overrides = locale === 'zh-CN' ? undefined : content?.footerTranslations?.[locale]
  for (const { key } of FOOTER_CONTENT_FIELDS) {
    const source = content?.[key] ?? footer[key]
    const fallback = source === DEFAULT_FOOTER_CONTENT[key] ? localizedDefaults?.[key] ?? source : source
    footer[key] = overrides?.[key] ?? fallback
  }
  return footer
}

export function validateHomeContent(body: Record<string, unknown> | null | undefined) {
  const content: HomeContent = { ...DEFAULT_HOME_CONTENT }
  for (const { key, label, maxLength } of [...HOME_CONTENT_FIELDS, ...FOOTER_CONTENT_FIELDS]) {
    const value = body?.[key]
    if (typeof value !== 'string' || !value.trim()) return { error: `${label}不能为空。` }
    if (value.trim().length > maxLength) return { error: `${label}最多 ${maxLength} 个字符。` }
    content[key] = value.trim()
  }
  for (const { key, label, maxLength } of PAGE_BANNER_SUBTITLE_FIELDS) {
    const value = body?.[key]
    if (value === undefined) continue
    if (typeof value !== 'string' || value.trim().length > maxLength) {
      return { error: `${label}最多 ${maxLength} 个字符。` }
    }
    if (value.trim()) content[key] = value.trim()
  }

  const translations = body?.footerTranslations
  if (translations !== undefined) {
    if (!translations || typeof translations !== 'object' || Array.isArray(translations)) {
      return { error: '页脚多语言文案格式无效。' }
    }
    const overrides: FooterTranslations = {}
    for (const [code, fields] of Object.entries(translations)) {
      if (!isLocale(code) || code === 'zh-CN' || !fields || typeof fields !== 'object' || Array.isArray(fields)) {
        return { error: '页脚多语言文案格式无效。' }
      }
      const localeLabel = LOCALE_OPTIONS.find(option => option.code === code)?.label
      const copy: Partial<FooterContent> = {}
      for (const { key, label, maxLength } of FOOTER_CONTENT_FIELDS) {
        const value: unknown = fields[key]
        if (value === undefined) continue
        if (typeof value !== 'string' || value.trim().length > maxLength) {
          return { error: `${localeLabel}的${label}最多 ${maxLength} 个字符。` }
        }
        if (value.trim()) copy[key] = value.trim()
      }
      if (Object.keys(copy).length) overrides[code] = copy
    }
    if (Object.keys(overrides).length) content.footerTranslations = overrides
  }
  const backgrounds: SiteBackgrounds = {}
  const backgroundFields = body?.backgrounds
  if (backgroundFields && typeof backgroundFields === 'object') {
    for (const { key } of SITE_IMAGE_FIELDS) {
      const version: unknown = backgroundFields[key]
      if (isBackgroundVersion(version)) backgrounds[key] = version
    }
  }
  if (Object.keys(backgrounds).length) content.backgrounds = backgrounds
  return { content }
}
