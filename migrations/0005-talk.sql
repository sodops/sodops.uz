-- Reactions and comments under posts. Only adds tables. Apply BEFORE deploying the code that uses it:
--   pnpm exec wrangler d1 execute sodops-db --remote --file migrations/0005-talk.sql
-- No foreign keys on purpose: a deleted post can be restored from the history, and its comments come back with it.
CREATE TABLE IF NOT EXISTS comments (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  post_id TEXT NOT NULL,
  name TEXT NOT NULL,
  body TEXT NOT NULL,
  approved INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
CREATE INDEX IF NOT EXISTS idx_comments_post ON comments(post_id, approved, id);
CREATE INDEX IF NOT EXISTS idx_comments_waiting ON comments(approved, id DESC);
CREATE TABLE IF NOT EXISTS reactions (
  post_id TEXT NOT NULL,
  kind TEXT NOT NULL,
  visitor TEXT NOT NULL,
  PRIMARY KEY (post_id, kind, visitor)
) WITHOUT ROWID;
