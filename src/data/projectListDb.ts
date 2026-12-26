import type { Project, PublicProjectCategory } from '../types'
import { projectTags } from '../content/projectTags'

export interface ProjectRow extends Omit<Project, 'published' | 'hasExecutable' | 'hasCover' | 'coverUrl'> {
  published: number
  hasExecutable: number
  hasCover: number
}

export function normalizeProjectRow(project: ProjectRow): Project {
  const hasCover = Boolean(project.hasCover)
  return {
    ...project,
    published: Boolean(project.published),
    hasExecutable: Boolean(project.hasExecutable),
    hasCover,
    coverUrl: hasCover
      ? `/api/projects/${encodeURIComponent(project.slug)}/cover?v=${encodeURIComponent(project.coverUploadedAt || '')}`
      : null
  }
}

export async function listPublishedProjectPage(db: D1Database, page: number, categoryId: number | null = null) {
  const pageSize = 10
  const offset = (page - 1) * pageSize
  const conditions = categoryId === null ? 'is_published = 1' : 'is_published = 1 AND category_id = ?'
  const categoryParams = categoryId === null ? [] : [categoryId]
  const [result, countRow] = await Promise.all([
    db.prepare(`SELECT id, slug, tag, title AS name, description AS desc, '' AS markdown,
      is_published AS published, published_at AS publishedAt, created_at AS createdAt, updated_at AS updatedAt,
      0 AS hasExecutable, NULL AS executableFileName, NULL AS executableSize, NULL AS executableUploadedAt,
      CASE WHEN cover_object_key IS NOT NULL THEN 1 ELSE 0 END AS hasCover,
      cover_file_name AS coverFileName, cover_size AS coverSize, cover_uploaded_at AS coverUploadedAt,
      category_id AS categoryId, (SELECT name FROM project_categories WHERE id = projects.category_id) AS categoryName
      FROM projects WHERE ${conditions} ORDER BY published_at DESC, updated_at DESC, id DESC LIMIT ? OFFSET ?`)
      .bind(...categoryParams, pageSize, offset).all<ProjectRow>(),
    db.prepare(`SELECT COUNT(*) AS count FROM projects WHERE ${conditions}`)
      .bind(...categoryParams).first<{ count: number }>()
  ])
  const total = Number(countRow?.count || 0)
  return {
    projects: result.results.map(row => ({ ...normalizeProjectRow(row), tags: projectTags(row.tag) })),
    pagination: { page, pageSize, total, totalPages: Math.max(1, Math.ceil(total / pageSize)) }
  }
}

export async function listPublishedProjectCategories(db: D1Database) {
  const { results } = await db.prepare(`SELECT c.id, c.name FROM project_categories c
    WHERE EXISTS (SELECT 1 FROM projects WHERE category_id = c.id AND is_published = 1)
    ORDER BY c.name, c.id`).all<PublicProjectCategory>()
  return results
}

export async function hasPublishedProjectTag(db: D1Database, key: string) {
  if (!key) return false
  const { results } = await db.prepare(
    'SELECT DISTINCT tag FROM projects WHERE is_published = 1 AND instr(tag, ?) > 0'
  ).bind(key).all<{ tag: string }>()
  return results.some(({ tag }) => projectTags(tag).some(candidate => candidate.key === key))
}
