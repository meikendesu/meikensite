import { DEFAULT_FOOTER_CONTENT, DEFAULT_HOME_CONTENT, validateHomeContent, type HomeContent } from '../content/home'
import type { SiteBackgroundSlot } from '../content/siteBackgrounds'

const CREATE_HOME_CONTENT = `CREATE TABLE IF NOT EXISTS home_content (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  content_json TEXT NOT NULL
)`

export async function readHomeContent(db: D1Database): Promise<HomeContent | null> {
  let row: { contentJson: string } | null
  try {
    row = await db.prepare('SELECT content_json AS contentJson FROM home_content WHERE id = 1')
      .first<{ contentJson: string }>()
  } catch (error) {
    // GitHub 部署无需预先初始化。第一次由管理员保存时创建表。
    const cause = error instanceof Error ? error.cause : undefined
    if (/no such table:\s*(?:main\.)?home_content\b/i.test(`${error} ${cause ?? ''}`)) return null
    throw error
  }
  if (!row) return null
  const result = validateHomeContent({ ...DEFAULT_FOOTER_CONTENT, ...JSON.parse(row.contentJson) })
  if (!result.content) throw new Error('INVALID_HOME_CONTENT')
  return result.content
}

export async function saveHomeContent(db: D1Database, content: HomeContent) {
  const { backgrounds, ...copy } = content
  await db.batch([
    db.prepare(CREATE_HOME_CONTENT),
    db.prepare(`INSERT INTO home_content (id, content_json) VALUES (1, ?)
      ON CONFLICT(id) DO UPDATE SET content_json = json_patch(
        excluded.content_json, json_object('backgrounds', json_extract(home_content.content_json, '$.backgrounds'))
      )`).bind(JSON.stringify(copy))
  ])
}

export async function replaceSiteBackground(
  db: D1Database, slot: SiteBackgroundSlot, previous: string | undefined, version: string | null
) {
  const path = `$.backgrounds.${slot}`
  const update = version
    ? db.prepare(`UPDATE home_content SET content_json = json_set(content_json, ?, ?)
        WHERE id = 1 AND json_extract(content_json, ?) IS ?`).bind(path, version, path, previous ?? null)
    : db.prepare(`UPDATE home_content SET content_json = json_remove(content_json, ?)
        WHERE id = 1 AND json_extract(content_json, ?) IS ?`).bind(path, path, previous ?? null)
  const results = await db.batch([
    db.prepare(CREATE_HOME_CONTENT),
    db.prepare('INSERT INTO home_content (id, content_json) VALUES (1, ?) ON CONFLICT(id) DO NOTHING')
      .bind(JSON.stringify(DEFAULT_HOME_CONTENT)),
    update
  ])
  return results[2].meta.changes === 1
}
