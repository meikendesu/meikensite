export type Locale = 'zh-CN' | 'zh-TW' | 'en' | 'ja'
export type SiteMethodCategory = 'contact' | 'donation'
export type SiteMethodAction = 'email' | 'link' | 'copy' | 'crypto'

export interface ProjectTag {
  key: string
  label: string
}

export interface Project {
  id: number
  slug: string
  tag: string
  tags?: ProjectTag[]
  bannerSubtitle?: string
  categoryId?: number | null
  categoryName?: string | null
  name: string
  desc: string
  markdown: string
  published: boolean
  publishedAt: string
  createdAt?: string
  updatedAt: string
  hasExecutable: boolean
  executableFileName: string | null
  executableSize: number | null
  executableUploadedAt: string | null
  hasCover: boolean
  coverUrl: string | null
  coverFileName: string | null
  coverSize: number | null
  coverUploadedAt: string | null
}

export interface ProjectCategory {
  id: number
  name: string
  projectCount: number
}

export type PublicProjectCategory = Pick<ProjectCategory, 'id' | 'name'>

export interface ProjectPagination {
  page: number
  pageSize: number
  total: number
  totalPages: number
}

export interface AboutFact {
  label: string
  value: string
}

export interface AboutContent {
  locale: Locale
  heroTitleLine1: string
  heroTitleLine2: string
  heroCopy: string
  introHeading: string
  introParagraph1: string
  introParagraph2: string
  facts: AboutFact[]
  updatedAt?: string
}

export interface SiteMethod {
  id: number | null
  category: SiteMethodCategory
  methodKey: string
  name: string
  description: string
  value: string
  icon: string
  actionType: SiteMethodAction
  qrEnabled: boolean
  enabled: boolean
  sortOrder?: number | null
}

export interface AdminSession {
  authenticated: boolean
  mustChangePassword: boolean
}
