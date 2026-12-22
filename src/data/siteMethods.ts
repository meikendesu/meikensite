import { ref, type InjectionKey, type Ref } from 'vue'
import { locale, t } from '../i18n'
import { versionedTranslationUrl } from '../content/translationConfig'
import type { Locale, SiteMethod, SiteMethodCategory } from '../types'

export interface SiteMethodStore {
  methods: Ref<SiteMethod[]>
  loadMethods(category: SiteMethodCategory, force?: boolean): Promise<SiteMethod[]>
  invalidateMethods(category: SiteMethodCategory): void
}

export const SiteMethodStoreKey: InjectionKey<SiteMethodStore> = Symbol('site-method-store')

export function createSiteMethodStore(initialMethods: SiteMethod[] = []): SiteMethodStore {
  const methods = ref<SiteMethod[]>(initialMethods)
  const loadedLocales = new Map<SiteMethodCategory, Locale>(initialMethods.map(method => [method.category, 'zh-CN']))
  const requestVersions: Record<SiteMethodCategory, number> = { contact: 0, donation: 0 }

  function invalidateMethods(category: SiteMethodCategory) {
    requestVersions[category] += 1
    loadedLocales.delete(category)
    methods.value = methods.value.filter(method => method.category !== category)
  }

  async function loadMethods(category: SiteMethodCategory, force = false) {
    // 联系方式由后台直接配置，对所有语言使用同一份数据。
    const requestedLocale = category === 'contact' ? 'zh-CN' : locale.value
    if (loadedLocales.get(category) === requestedLocale && !force) return methods.value.filter(method => method.category === category)
    const version = ++requestVersions[category]
    const response = await fetch(versionedTranslationUrl(`/api/site-methods?category=${encodeURIComponent(category)}&locale=${encodeURIComponent(requestedLocale)}`), {
      cache: 'no-store'
    })
    if (!response.ok) throw new Error(category === 'contact' ? t('contact.loadFailed') : t('support.loadFailed'))
    const data = await response.json() as { methods?: SiteMethod[] }
    // 保存后，先前发出的请求可能才返回，不能将旧配置写回。
    if (version === requestVersions[category]) {
      methods.value = [
        ...methods.value.filter(method => method.category !== category),
        ...(data.methods || [])
      ]
      loadedLocales.set(category, requestedLocale)
    }
    return methods.value.filter((method) => method.category === category)
  }

  return { methods, loadMethods, invalidateMethods }
}
