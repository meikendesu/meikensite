import type { Locale } from '../types'

export const TRANSLATION_VERSION = '2026-11-09-projects-list-v3'

export const LOCALE_OPTIONS = [
  { code: 'zh-CN', label: '简体中文', short: '简' },
  { code: 'zh-TW', label: '繁體中文', short: '繁' },
  { code: 'en', label: 'English', short: 'EN' },
  { code: 'ja', label: '日本語', short: '日' }
] as const satisfies ReadonlyArray<{ code: Locale; label: string; short: string }>

export function isLocale(value: string): value is Locale {
  return LOCALE_OPTIONS.some(option => option.code === value)
}

export function versionedTranslationUrl(path: string) {
  const separator = path.includes('?') ? '&' : '?'
  return `${path}${separator}translationVersion=${encodeURIComponent(TRANSLATION_VERSION)}`
}
