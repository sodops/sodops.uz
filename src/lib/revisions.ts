export type ItemKind = 'post' | 'project' | 'text';
export type RevisionAction = 'update' | 'delete' | 'restore' | 'import';

/** `state` is the row as JSON. A text without an override has no row: its state is {"value": null}. */
const SNAPSHOT_SQL: Record<ItemKind, string> = {
  post: `json_object('slug', p.slug, 'title', p.title, 'content', p.content, 'excerpt', p.excerpt,
      'cover_image', p.cover_image, 'published', p.published, 'published_at', p.published_at, 'created_at', p.created_at,
      'tags', json((SELECT json_group_array(t.name) FROM post_tags pt JOIN tags t ON t.id = pt.tag_id WHERE pt.post_id = p.id)))
    FROM posts p WHERE p.id = ?1 AND (?4 IS NULL OR p.updated_at = ?4)`,
  project: `json_object('name', p.name, 'description', p.description, 'url', p.url, 'repo_url', p.repo_url,
      'status_url', p.status_url, 'tech_tags', p.tech_tags, 'featured', p.featured, 'sort_order', p.sort_order,
      'allow_iframe', p.allow_iframe, 'screenshot_url', p.screenshot_url, 'check_type', p.check_type,
      'check_host', p.check_host, 'check_port', p.check_port, 'status', p.status)
    FROM projects p WHERE p.id = ?1 AND ?4 IS NULL`,
  text: `json_object('value', (SELECT value FROM site_content WHERE key = ?1)) WHERE ?4 IS NULL`,
};

/**
 * Stores the current state of an item. Put it in the same batch as the change, before it:
 * the two commit together. With `version`, a post that changed meanwhile is not recorded.
 */
export function snapshot(
  db: D1Database, kind: ItemKind, id: string, action: RevisionAction, actor: string, version: string | null = null
): D1PreparedStatement {
  return db
    .prepare(`INSERT INTO revisions (kind, item_id, action, actor, snapshot) SELECT '${kind}', ?1, ?2, ?3, ${SNAPSHOT_SQL[kind]}`)
    .bind(id, action, actor, version);
}

export interface Revision {
  id: number;
  kind: ItemKind;
  item_id: string;
  action: RevisionAction;
  created_at: string;
  /** The item no longer exists, so restoring brings it back. */
  gone: number;
  /** Everything but a post's full text, which is cut to a preview. */
  state: Record<string, unknown>;
}

/** Newest first: the history of one item, or of everything. */
export async function listRevisions(db: D1Database, kind?: ItemKind, id?: string): Promise<Revision[]> {
  const { results } = await db.prepare(`
    SELECT r.id, r.kind, r.item_id, r.action, r.created_at,
      CASE r.kind WHEN 'post' THEN NOT EXISTS (SELECT 1 FROM posts WHERE id = r.item_id)
        WHEN 'project' THEN NOT EXISTS (SELECT 1 FROM projects WHERE id = r.item_id) ELSE 0 END AS gone,
      CASE r.kind WHEN 'post' THEN json_set(r.snapshot, '$.content', substr(json_extract(r.snapshot, '$.content'), 1, 400)) ELSE r.snapshot END AS state
    FROM revisions r ${kind && id ? 'WHERE r.kind = ? AND r.item_id = ?' : ''}
    ORDER BY r.id DESC LIMIT 50`).bind(...(kind && id ? [kind, id] : [])).all<any>();
  return results.map((row) => ({ ...row, state: JSON.parse(row.state) }));
}

export async function getRevision(db: D1Database, id: number) {
  const row = await db.prepare('SELECT kind, item_id, snapshot FROM revisions WHERE id = ?').bind(id)
    .first<{ kind: ItemKind; item_id: string; snapshot: string }>();
  return row && { kind: row.kind, item_id: row.item_id, state: JSON.parse(row.snapshot) as Record<string, any> };
}

/** The present address of a published post that used to live at `slug`. */
export async function findMovedPost(db: D1Database, slug: string): Promise<string | null> {
  const row = await db.prepare(`
    SELECT p.slug FROM revisions r JOIN posts p ON p.id = r.item_id AND p.published = 1
    WHERE r.kind = 'post' AND json_extract(r.snapshot, '$.slug') = ? AND json_extract(r.snapshot, '$.published') = 1
    ORDER BY r.id DESC LIMIT 1`).bind(slug).first<{ slug: string }>();
  return row?.slug ?? null;
}
