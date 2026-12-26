import type { LocationQuery } from 'vue-router'

export interface ProjectListFilters {
  categoryId: number | null
  tagKey: string
  page: number
}

export const MAX_PROJECT_PAGE = 100000

function readParam(query: LocationQuery | URLSearchParams, key: string) {
  if (query instanceof URLSearchParams) return query.get(key) ?? ''
  const value = query[key]
  return (Array.isArray(value) ? value[0] : value) ?? ''
}

function readPositiveInteger(value: string) {
  if (!/^\d+$/.test(value)) return null
  const number = Number(value)
  return Number.isSafeInteger(number) && number > 0 ? number : null
}

export function readProjectListQuery(query: LocationQuery | URLSearchParams): ProjectListFilters {
  const page = readPositiveInteger(readParam(query, 'page')) ?? 1
  return {
    categoryId: readPositiveInteger(readParam(query, 'category')),
    tagKey: readParam(query, 'tag').trim(),
    page: page <= MAX_PROJECT_PAGE ? page : 1
  }
}

export function writeProjectListQuery({ categoryId, tagKey, page }: ProjectListFilters) {
  return {
    category: categoryId === null ? undefined : String(categoryId),
    tag: tagKey || undefined,
    page: page > 1 ? String(page) : undefined
  }
}
