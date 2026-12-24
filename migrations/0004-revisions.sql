-- One history for everything the admin edits: the state BEFORE each change, so any
-- change or deletion can be undone. No foreign keys on purpose: history outlives the row.
-- Only adds tables and copies the old history; nothing existing is altered or removed.
-- Apply BEFORE deploying the code that uses it:
--   pnpm exec wrangler d1 execute sodops-db --remote --file migrations/0004-revisions.sql
CREATE TABLE revisions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  kind TEXT NOT NULL CHECK (kind IN ('post', 'project', 'text')),
  item_id TEXT NOT NULL,
  action TEXT NOT NULL CHECK (action IN ('update', 'delete', 'restore', 'import')),
  snapshot TEXT NOT NULL CHECK (json_valid(snapshot)),
  actor TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
CREATE INDEX idx_revisions_item ON revisions(kind, item_id, id DESC);
-- Finds the post behind an address it no longer has (old links redirect).
CREATE INDEX idx_revisions_slug ON revisions(json_extract(snapshot, '$.slug')) WHERE kind = 'post';

-- Older databases create these two on the first text edit; make sure they exist.
CREATE TABLE IF NOT EXISTS site_content (
  key TEXT PRIMARY KEY, value TEXT NOT NULL,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, updated_by TEXT NOT NULL DEFAULT ''
);
CREATE TABLE IF NOT EXISTS site_content_history (
  id INTEGER PRIMARY KEY AUTOINCREMENT, key TEXT NOT NULL, old_value TEXT, new_value TEXT,
  updated_by TEXT NOT NULL, changed_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
-- Old project keys look like 'project.<id>.<field>' and hold one field, so a restore merges.
INSERT INTO revisions (kind, item_id, action, snapshot, actor, created_at)
SELECT
  CASE WHEN key LIKE 'project.%' THEN 'project' ELSE 'text' END,
  CASE WHEN key LIKE 'project.%' THEN substr(key, 9, instr(substr(key, 9), '.') - 1) ELSE key END,
  'update',
  CASE WHEN key LIKE 'project.%'
    THEN json_object(substr(key, 9 + instr(substr(key, 9), '.')), old_value)
    ELSE json_object('value', old_value) END,
  updated_by, strftime('%Y-%m-%dT%H:%M:%fZ', changed_at)
FROM site_content_history ORDER BY id;
