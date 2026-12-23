export const SITE_BACKGROUND_FIELDS = [
  { key: 'homeBanner', label: '首页首屏' },
  { key: 'homeAbout', label: '首页「关于我」卡片' },
  { key: 'projectList', label: '项目列表横幅' },
  { key: 'aboutBanner', label: '关于我页面横幅' }
] as const

export type SiteBackgroundSlot = typeof SITE_BACKGROUND_FIELDS[number]['key']
export type SiteBackgrounds = Partial<Record<SiteBackgroundSlot, string>>

export const BACKGROUND_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/avif']
export const MAX_BACKGROUND_BYTES = 10_000_000

export function isSiteBackgroundSlot(value: string): value is SiteBackgroundSlot {
  return SITE_BACKGROUND_FIELDS.some(({ key }) => key === value)
}

export function isBackgroundVersion(value: unknown): value is string {
  return typeof value === 'string' && /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(value)
}

export function siteBackgroundUrl(slot: SiteBackgroundSlot, version?: string) {
  return version ? `/api/site-backgrounds/${slot}/${version}` : undefined
}

export function bannerBackgroundStyle(url?: string | null) {
  return url ? { '--hero-image': `url(${JSON.stringify(url)})` } : undefined
}
