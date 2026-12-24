-- schema.sql
-- Cloudflare D1 SQLite Schema for sodops.uz

-- Posts Table
CREATE TABLE IF NOT EXISTS posts (
  id TEXT PRIMARY KEY,
  slug TEXT UNIQUE NOT NULL,
  title TEXT NOT NULL,
  content TEXT NOT NULL,
  content_html TEXT NOT NULL DEFAULT '',
  excerpt TEXT,
  cover_image TEXT,
  published INTEGER NOT NULL DEFAULT 0, -- 0 = draft, 1 = published
  published_at DATETIME,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  reading_time_minutes INTEGER DEFAULT 1
);
CREATE INDEX IF NOT EXISTS idx_posts_slug ON posts(slug);
CREATE INDEX IF NOT EXISTS idx_posts_published ON posts(published, published_at DESC);

-- Tags Table
CREATE TABLE IF NOT EXISTS tags (
  id TEXT PRIMARY KEY,
  name TEXT UNIQUE NOT NULL,
  slug TEXT UNIQUE NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_tags_slug ON tags(slug);

-- Post-Tags Junction Table
CREATE TABLE IF NOT EXISTS post_tags (
  post_id TEXT NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
  tag_id TEXT NOT NULL REFERENCES tags(id) ON DELETE CASCADE,
  PRIMARY KEY (post_id, tag_id)
);

-- Projects Table (Planned for Phase 4)
CREATE TABLE IF NOT EXISTS projects (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  description TEXT NOT NULL,
  url TEXT NOT NULL,
  repo_url TEXT,
  status_url TEXT,
  tech_tags TEXT NOT NULL, -- JSON array string: '["Docker", "k3s"]'
  featured INTEGER DEFAULT 0,
  sort_order INTEGER DEFAULT 0,
  allow_iframe INTEGER DEFAULT 0,
  screenshot_url TEXT,
  check_type TEXT NOT NULL DEFAULT 'http', -- 'http' | 'tcp' | 'minecraft'
  check_host TEXT,
  check_port INTEGER,
  status TEXT NOT NULL DEFAULT 'active' -- 'active' | 'paused'
);

-- Uptime Checks Table
CREATE TABLE IF NOT EXISTS uptime_checks (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  timestamp DATETIME DEFAULT CURRENT_TIMESTAMP,
  status TEXT NOT NULL, -- 'up', 'down', 'degraded'
  status_code INTEGER,
  latency_ms INTEGER,
  metadata TEXT -- JSON string for extra telemetry (e.g. {"version": "1.20", "players_online": 3, "players_max": 20})
);
CREATE INDEX IF NOT EXISTS idx_uptime_checks_project_time ON uptime_checks(project_id, timestamp DESC);
CREATE INDEX IF NOT EXISTS idx_uptime_checks_timestamp ON uptime_checks(timestamp);

-- Uptime Daily Aggregates Table (Optimized D1 storage & reads)
CREATE TABLE IF NOT EXISTS uptime_daily_aggregates (
  project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  date TEXT NOT NULL, -- 'YYYY-MM-DD'
  total_checks INTEGER NOT NULL DEFAULT 0,
  successful_checks INTEGER NOT NULL DEFAULT 0,
  avg_latency REAL NOT NULL DEFAULT 0,
  PRIMARY KEY (project_id, date)
);
CREATE INDEX IF NOT EXISTS idx_aggregates_project_date ON uptime_daily_aggregates(project_id, date DESC);

-- Editable page texts (plain text, no Markdown or HTML)
CREATE TABLE IF NOT EXISTS site_content (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_by TEXT NOT NULL DEFAULT ''
);

-- State of a post, project or text before each change (undo and history)
CREATE TABLE IF NOT EXISTS revisions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  kind TEXT NOT NULL CHECK (kind IN ('post', 'project', 'text')),
  item_id TEXT NOT NULL,
  action TEXT NOT NULL CHECK (action IN ('update', 'delete', 'restore', 'import')),
  snapshot TEXT NOT NULL CHECK (json_valid(snapshot)),
  actor TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
CREATE INDEX IF NOT EXISTS idx_revisions_item ON revisions(kind, item_id, id DESC);
CREATE INDEX IF NOT EXISTS idx_revisions_slug ON revisions(json_extract(snapshot, '$.slug')) WHERE kind = 'post';

-- Reactions and comments under posts. No foreign keys on purpose: a deleted post can be restored, and its comments with it.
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
