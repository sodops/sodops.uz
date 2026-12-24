/* Reactions and comments under a post. A comment is shown only after the owner approves it. */

export const REACTIONS = {
  like: ['👍', 'Useful'], love: ['❤️', 'Love it'], fun: ['😂', 'Funny'], fire: ['🔥', 'Fire'], wow: ['🤯', 'Mind blown'],
} as const;
export type Reaction = keyof typeof REACTIONS;
export const isReaction = (kind: unknown): kind is Reaction => typeof kind === 'string' && Object.hasOwn(REACTIONS, kind);

export const MAX_NAME = 40;
export const MAX_COMMENT = 2000;
/** Unread comments over this are refused, so a flood can not fill the database. */
export const MAX_WAITING = 200;

/** Plain text without control or text-direction characters; line breaks stay, at most one empty line in a row. */
export const cleanText = (value: unknown): string => typeof value !== 'string' ? '' : value
  .replace(/\r\n?/g, '\n')
  .replace(/[\p{Cc}\u200E\u200F\u202A-\u202E\u2066-\u2069]/gu, (c) => (c === '\n' ? c : ''))
  .replace(/\n{3,}/g, '\n\n')
  .trim();

export async function publishedPostId(db: D1Database, slug: string): Promise<string | null> {
  const row = await db.prepare('SELECT id FROM posts WHERE slug = ? AND published = 1').bind(slug).first<{ id: string }>();
  return row?.id ?? null;
}

export async function getTalk(db: D1Database, postId: string, visitor: string | null) {
  const [counts, mine, comments] = await db.batch<any>([
    db.prepare('SELECT kind, COUNT(*) AS n FROM reactions WHERE post_id = ? GROUP BY kind').bind(postId),
    db.prepare('SELECT kind FROM reactions WHERE post_id = ? AND visitor = ?').bind(postId, visitor ?? ''),
    // shortcut: the first 200 comments and no paging, add paging when a post gets near that
    db.prepare('SELECT name, body, created_at FROM comments WHERE post_id = ? AND approved = 1 ORDER BY id LIMIT 200').bind(postId),
  ]);
  return {
    reactions: Object.fromEntries(counts.results.map((row) => [row.kind, row.n])),
    mine: mine.results.map((row) => row.kind),
    comments: comments.results,
  };
}

export async function react(db: D1Database, postId: string, kind: Reaction, visitor: string, on: boolean) {
  const sql = on
    ? 'INSERT OR IGNORE INTO reactions (post_id, kind, visitor) VALUES (?, ?, ?)'
    : 'DELETE FROM reactions WHERE post_id = ? AND kind = ? AND visitor = ?';
  await db.prepare(sql).bind(postId, kind, visitor).run();
}

/** False when too many comments are waiting for the owner. */
export async function addComment(db: D1Database, postId: string, name: string, body: string): Promise<boolean> {
  const { meta } = await db.prepare(
    `INSERT INTO comments (post_id, name, body)
     SELECT ?, ?, ? WHERE (SELECT COUNT(*) FROM comments WHERE approved = 0) < ${MAX_WAITING}`
  ).bind(postId, name, body).run();
  return meta.changes > 0;
}

/** For the owner: waiting ones first, then the newest. */
export async function listComments(db: D1Database) {
  const { results } = await db.prepare(
    `SELECT c.id, c.name, c.body, c.approved, c.created_at, p.title, p.slug
     FROM comments c LEFT JOIN posts p ON p.id = c.post_id
     ORDER BY c.approved, c.id DESC LIMIT 500`
  ).all();
  return results;
}
