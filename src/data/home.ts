import type { InjectionKey, Ref } from 'vue'
import type { HomeContent } from '../content/home'
import type { Locale } from '../types'

export type HomeContentState = { locale: Locale; content: HomeContent | null }
export type HomeContentCache = Partial<Record<Locale, HomeContent | null>>
export const HomeContentKey: InjectionKey<Ref<HomeContentCache>> = Symbol('home-content')
