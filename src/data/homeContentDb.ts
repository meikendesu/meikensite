import { DEFAULT_FOOTER_CONTENT, validateHomeContent, type HomeContent } from '../content/home'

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
  await db.batch([
    db.prepare(`CREATE TABLE IF NOT EXISTS home_content (
      id INTEGER PRIMARY KEY CHECK (id = 1),
      content_json TEXT NOT NULL
    )`),
    db.prepare(`INSERT INTO home_content (id, content_json) VALUES (1, ?)
      ON CONFLICT(id) DO UPDATE SET content_json = excluded.content_json`).bind(JSON.stringify(content))
  ])
}
