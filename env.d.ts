/// <reference types="vite/client" />

import type { AboutContent, Project, ProjectPagination, PublicProjectCategory, SiteMethod } from './src/types'
import type { HomeContentState } from './src/data/home'

declare global {
  interface Window {
    __MEIKEN_STATE__?: {
      projects?: Project[]
      projectPagination?: ProjectPagination
      projectCategories?: PublicProjectCategory[]
      missingProjectSlug?: string
      siteMethods?: SiteMethod[]
      aboutContent?: AboutContent | null
      homeContent?: HomeContentState | null
    }
  }
}

export {}
