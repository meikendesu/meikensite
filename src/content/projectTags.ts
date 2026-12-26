import type { ProjectTag } from '../types'

export function projectTags(source: string): ProjectTag[] {
  return source.split(/\s+\/\s+|[,，、|]/).map(label => label.trim()).filter(Boolean)
    .map(label => ({ key: label, label }))
}
