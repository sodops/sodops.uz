import { calculateReadingTimeMinutes } from './markdown-utils';
import { classifyMonitoringStatus } from './monitoring-state';
import { snapshot, type RevisionAction } from './revisions';

type D1Database = import('@cloudflare/workers-types').D1Database;

export interface Post {
  id: string;
  slug: string;
  title: string;
  content: string;
  content_html: string;
  excerpt: string;
  cover_image: string;
  published: number; // 0 = draft, 1 = published
  published_at: string;
  created_at: string;
  updated_at: string;
  reading_time_minutes: number;
}

export interface PostWithTags extends Post {
  tags: string[];
}

export type PostSummaryWithTags = Omit<PostWithTags, 'content' | 'content_html'>;

export interface Tag {
  id: string;
  name: string;
  slug: string;
}

/**
 * Retrieves all published posts ordered by published_at DESC.
 * Runs in < 2ms on Cloudflare D1.
 */
export async function getPublishedPosts(db?: D1Database): Promise<PostSummaryWithTags[]> {
  if (!db) return [];

  const query = `
    SELECT 
      p.id, p.slug, p.title, p.excerpt, 
      p.cover_image, p.published, p.published_at, p.created_at, p.updated_at, 
      p.reading_time_minutes,
      GROUP_CONCAT(t.name) as tags_str
    FROM posts p
    LEFT JOIN post_tags pt ON p.id = pt.post_id
    LEFT JOIN tags t ON pt.tag_id = t.id
    WHERE p.published = 1
    GROUP BY p.id
    ORDER BY p.published_at DESC;
  `;

  const { results } = await db.prepare(query).all();
  return (results || []).map((row: any) => ({
    ...row,
    tags: row.tags_str ? row.tags_str.split(',') : [],
  }));
}

/**
 * Reads from D1, and uses the bundled copy only when D1 is missing or fails.
 * An empty answer is an answer: a post removed in the admin must stay removed.
 */
export async function readOrFallback<T>(
  db: D1Database | undefined,
  read: (db: D1Database) => Promise<T>,
  fallback: () => Promise<T>
): Promise<T> {
  if (!db) return fallback();
  try {
    return await read(db);
  } catch (error) {
    console.warn('[D1] Read failed, using the bundled copy:', error);
    return fallback();
  }
}

/**
 * Retrieves all posts (including drafts) for the admin dashboard.
 */
export async function getAllPosts(db?: D1Database): Promise<PostWithTags[]> {
  if (!db) return [];

  const query = `
    SELECT 
      p.id, p.slug, p.title, p.content, p.content_html, p.excerpt, 
      p.cover_image, p.published, p.published_at, p.created_at, p.updated_at, 
      p.reading_time_minutes,
      GROUP_CONCAT(t.name) as tags_str
    FROM posts p
    LEFT JOIN post_tags pt ON p.id = pt.post_id
    LEFT JOIN tags t ON pt.tag_id = t.id
    GROUP BY p.id
    ORDER BY p.updated_at DESC;
  `;

  const { results } = await db.prepare(query).all();
  return (results || []).map((row: any) => ({
    ...row,
    tags: row.tags_str ? row.tags_str.split(',') : [],
  }));
}

/**
 * Admin list view only needs metadata. Fetch full content on edit via getPostById.
 */
export async function getAllPostSummaries(db?: D1Database): Promise<PostSummaryWithTags[]> {
  if (!db) return [];
  const { results } = await db.prepare(`
    SELECT p.id, p.slug, p.title, p.excerpt, p.cover_image, p.published,
           p.published_at, p.created_at, p.updated_at, p.reading_time_minutes,
           GROUP_CONCAT(t.name) as tags_str
    FROM posts p
    LEFT JOIN post_tags pt ON p.id = pt.post_id
    LEFT JOIN tags t ON pt.tag_id = t.id
    GROUP BY p.id
    ORDER BY p.updated_at DESC;
  `).all();
  return (results || []).map((row: any) => ({
    ...row,
    tags: row.tags_str ? row.tags_str.split(',') : [],
  }));
}

/**
 * Retrieves a single published post by slug.
 */
export async function getPostBySlug(
  db: D1Database | undefined,
  slug: string,
  includeDraft = false
): Promise<PostWithTags | null> {
  if (!db) return null;

  const whereClause = includeDraft ? 'p.slug = ?' : 'p.slug = ? AND p.published = 1';

  const query = `
    SELECT 
      p.id, p.slug, p.title, p.content, p.content_html, p.excerpt, 
      p.cover_image, p.published, p.published_at, p.created_at, p.updated_at, 
      p.reading_time_minutes,
      GROUP_CONCAT(t.name) as tags_str
    FROM posts p
    LEFT JOIN post_tags pt ON p.id = pt.post_id
    LEFT JOIN tags t ON pt.tag_id = t.id
    WHERE ${whereClause}
    GROUP BY p.id
    LIMIT 1;
  `;

  const row: any = await db.prepare(query).bind(slug).first();
  if (!row) return null;

  return {
    ...row,
    tags: row.tags_str ? row.tags_str.split(',') : [],
  };
}

const POST_BY_ID_SQL = `
    SELECT
      p.id, p.slug, p.title, p.content, p.content_html, p.excerpt,
      p.cover_image, p.published, p.published_at, p.created_at, p.updated_at,
      p.reading_time_minutes,
      GROUP_CONCAT(t.name) as tags_str
    FROM posts p
    LEFT JOIN post_tags pt ON p.id = pt.post_id
    LEFT JOIN tags t ON pt.tag_id = t.id
    WHERE p.id = ?
    GROUP BY p.id
    LIMIT 1;
  `;

/**
 * Retrieves a single post by id.
 */
export async function getPostById(
  db: D1Database | undefined,
  id: string
): Promise<PostWithTags | null> {
  if (!db) return null;
  const row: any = await db.prepare(POST_BY_ID_SQL).bind(id).first();
  return row ? { ...row, tags: row.tags_str ? row.tags_str.split(',') : [] } : null;
}

export interface PostInput {
  id?: string;
  title: string;
  slug: string;
  content: string;
  excerpt?: string;
  cover_image?: string;
  published?: boolean | number;
  published_at?: string;
  created_at?: string;
  tags?: string[];
}

/** Turns editor input into column values. HTML is rendered here, once, so a page view costs almost no CPU. */
async function toRow(data: PostInput, now: string) {
  // Loaded on demand: the Markdown pipeline is needed for admin writes only.
  const { renderAndSanitizeMarkdown } = await import('./markdown');
  return {
    slug: data.slug.trim().toLowerCase().replace(/[^a-z0-9-]/g, '-'),
    title: data.title.trim(),
    content: data.content,
    html: await renderAndSanitizeMarkdown(data.content),
    excerpt: data.excerpt || data.content.slice(0, 160).replace(/[#*_`]/g, '').trim(),
    cover: data.cover_image || '',
    published: data.published ? 1 : 0,
    publishedAt: data.published_at || (data.published ? now : ''),
    minutes: calculateReadingTimeMinutes(data.content),
  };
}

/** Replaces the tags, but only if this batch really wrote the post (its updated_at is `now`). */
function tagStatements(db: D1Database, id: string, tags: string[], now: string): D1PreparedStatement[] {
  const written = 'EXISTS (SELECT 1 FROM posts WHERE id = ? AND updated_at = ?)';
  const statements = [db.prepare(`DELETE FROM post_tags WHERE post_id = ? AND ${written}`).bind(id, id, now)];
  // Tags are read back as one comma-separated string, so a comma always separates two tags.
  for (const name of tags.flatMap((tag) => tag.split(',')).map((tag) => tag.trim()).filter(Boolean)) {
    const slug = name.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '-');
    statements.push(
      db.prepare('INSERT OR IGNORE INTO tags (id, name, slug) VALUES (?, ?, ?)').bind(`tag_${slug.replace(/-/g, '_')}`, name, slug),
      // An existing tag with this name may have a different id, so look the id up.
      db.prepare(`INSERT OR IGNORE INTO post_tags (post_id, tag_id)
          SELECT ?, id FROM tags WHERE (name = ? OR slug = ?) AND ${written} ORDER BY name = ? DESC LIMIT 1`)
        .bind(id, name, slug, id, now, name)
    );
  }
  return statements;
}

/** Never earlier than the version it replaces, so two versions cannot share a timestamp. */
const nextVersion = (previous?: string) => {
  const now = new Date().toISOString();
  return previous && now <= previous ? new Date(Date.parse(previous) + 1).toISOString() : now;
};
const fromBatch = (result: D1Result<any>): PostWithTags | null => {
  const row = result.results?.[0];
  return row ? { ...row, tags: row.tags_str ? row.tags_str.split(',') : [] } : null;
};

/** Creates a post. With `id` and `created_at` it brings a deleted post back as it was. */
export async function createPost(db: D1Database, data: PostInput): Promise<PostWithTags> {
  const now = nextVersion();
  const id = data.id || `post_${crypto.randomUUID()}`;
  const row = await toRow(data, now);
  const results = await db.batch<any>([
    db.prepare(`INSERT INTO posts (id, slug, title, content, content_html, excerpt, cover_image, published, published_at, created_at, updated_at, reading_time_minutes)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
      .bind(id, row.slug, row.title, row.content, row.html, row.excerpt, row.cover, row.published, row.publishedAt, data.created_at || now, now, row.minutes),
    ...tagStatements(db, id, data.tags ?? [], now),
    db.prepare(POST_BY_ID_SQL).bind(id),
  ]);
  return fromBatch(results.at(-1)!)!;
}

/**
 * Updates a post only if it is still the version the editor loaded (`version` is its updated_at).
 * Returns null when it is not: somebody saved or deleted it meanwhile, and nothing was written.
 */
export async function updatePost(
  db: D1Database, id: string, version: string, data: PostInput, actor: string, action: RevisionAction = 'update'
): Promise<PostWithTags | null> {
  const now = nextVersion(version);
  const row = await toRow(data, now);
  const results = await db.batch<any>([
    snapshot(db, 'post', id, action, actor, version),
    // A date from the editor wins; otherwise the first publication sets it and later saves keep it.
    db.prepare(`UPDATE posts SET slug = ?, title = ?, content = ?, content_html = ?, excerpt = ?, cover_image = ?, published = ?,
          published_at = CASE WHEN ? <> '' THEN ? WHEN ? = 1 AND COALESCE(published_at, '') = '' THEN ? ELSE published_at END,
          updated_at = ?, reading_time_minutes = ?
        WHERE id = ? AND updated_at = ?`)
      .bind(row.slug, row.title, row.content, row.html, row.excerpt, row.cover, row.published,
        data.published_at || '', data.published_at || '', row.published, now, now, row.minutes, id, version),
    ...(data.tags ? tagStatements(db, id, data.tags, now) : []),
    db.prepare(POST_BY_ID_SQL).bind(id),
  ]);
  return results[1].meta.changes ? fromBatch(results.at(-1)!) : null;
}

/**
 * Restores posts from a backup in one atomic batch. Existing posts are left alone unless
 * `overwrite` is set, and then their present state goes to the history first.
 */
export async function importPosts(db: D1Database, posts: PostInput[], overwrite: boolean, actor: string): Promise<number> {
  const { results: existing } = await db.prepare('SELECT id, slug FROM posts').all<{ id: string; slug: string }>();
  const statements: D1PreparedStatement[] = [];
  let count = 0;
  for (const post of posts) {
    const old = existing.find((e) => e.id === post.id) ?? existing.find((e) => e.slug === post.slug);
    if (old && !overwrite) continue;
    count++;
    const now = nextVersion();
    const id = old?.id ?? (post.id || `post_${crypto.randomUUID()}`);
    const row = await toRow(post, now);
    if (old) statements.push(snapshot(db, 'post', id, 'import', actor));
    statements.push(
      db.prepare(`INSERT INTO posts (id, slug, title, content, content_html, excerpt, cover_image, published, published_at, created_at, updated_at, reading_time_minutes)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
          ON CONFLICT(id) DO UPDATE SET slug = excluded.slug, title = excluded.title, content = excluded.content,
            content_html = excluded.content_html, excerpt = excluded.excerpt, cover_image = excluded.cover_image,
            published = excluded.published, published_at = excluded.published_at, created_at = excluded.created_at,
            updated_at = excluded.updated_at, reading_time_minutes = excluded.reading_time_minutes`)
        .bind(id, row.slug, row.title, row.content, row.html, row.excerpt, row.cover, row.published, row.publishedAt, post.created_at || now, now, row.minutes),
      ...tagStatements(db, id, post.tags ?? [], now)
    );
  }
  if (statements.length) await db.batch(statements);
  return count;
}

/** Deletes a post; its last state stays in the history. */
export async function deletePost(db: D1Database, id: string, actor: string): Promise<boolean> {
  const results = await db.batch([
    snapshot(db, 'post', id, 'delete', actor),
    db.prepare('DELETE FROM post_tags WHERE post_id = ?').bind(id),
    db.prepare('DELETE FROM posts WHERE id = ?').bind(id),
  ]);
  return (results[2].meta.changes || 0) > 0;
}

// ---------------------------------------------------------------------------
// Phase 4: Projects & Live Uptime Status Functions
// ---------------------------------------------------------------------------

export interface Project {
  id: string;
  name: string;
  description: string;
  url: string;
  repo_url: string | null;
  status_url: string | null;
  tech_tags: string[];
  featured: number;
  sort_order: number;
  allow_iframe: number;
  screenshot_url: string | null;
  check_type?: 'http' | 'tcp' | 'minecraft';
  check_host?: string | null;
  check_port?: number | null;
  status?: 'active' | 'paused' | string;
}

export interface UptimeCheck {
  id: number;
  project_id: string;
  timestamp: string;
  status: 'up' | 'down' | 'degraded';
  status_code: number;
  latency_ms: number;
  metadata?: string | null;
}

export interface DayStatus {
  date: string;
  status: 'up' | 'down' | 'degraded' | 'none';
  percent: number;
  avgLatency?: number;
}

export interface ProjectWithStatus extends Project {
  current_status: 'up' | 'down' | 'degraded' | 'unknown' | 'paused';
  latest_latency_ms: number | null;
  latest_check_at: string | null;
  latest_metadata?: string | null;
  uptime_percentage_30d: number | null;
  uptime_history_30d: DayStatus[];
  has_history: boolean;
}

/**
 * Parses tech_tags safely from string or JSON array.
 */
function parseTechTags(raw: any): string[] {
  if (!raw) return [];
  if (Array.isArray(raw)) return raw;
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return String(raw)
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
  }
}

/**
 * Retrieves all projects from D1 ordered by sort_order ASC, name ASC.
 */
export async function getAllProjects(db?: D1Database): Promise<Project[]> {
  if (!db) return [];
  const { results } = await db
    .prepare('SELECT * FROM projects ORDER BY sort_order ASC, name ASC')
    .all();

  return (results || []).map((row: any) => ({
    ...row,
    tech_tags: parseTechTags(row.tech_tags),
  }));
}

/**
 * Latest raw check per project.
 *
 * D1 bills rows read. The old form (`GROUP BY project_id` + `MAX(id)` over
 * uptime_checks) read every row of the 7-day log on each call, and it ran on
 * every cron tick plus every uncached render of / and /projects. This form
 * walks idx_uptime_checks_project_time once per project and reads one row
 * each, so the cost no longer grows with the size of the log.
 */
export const LATEST_CHECK_PER_PROJECT_SQL = `
    SELECT u.project_id, u.status, u.status_code, u.latency_ms, u.timestamp, u.metadata
    FROM projects p
    INNER JOIN uptime_checks u ON u.id = (
      SELECT c.id FROM uptime_checks c
      WHERE c.project_id = p.id
      ORDER BY c.timestamp DESC
      LIMIT 1
    );
  `;

/**
 * Daily aggregates of the last 30 days (UTC). Aggregates are never pruned and the
 * primary key starts with project_id, so filtering by date alone would read the
 * whole table; going through `projects` reads only the 30-day range of each.
 */
export const DAILY_AGGREGATES_30D_SQL = `
    SELECT a.project_id, a.date, a.total_checks, a.successful_checks, a.avg_latency
    FROM projects p
    CROSS JOIN uptime_daily_aggregates a
    WHERE a.project_id = p.id AND a.date >= date('now', '-29 days');
  `;

/**
 * Retrieves projects with live uptime status, recent latency, and 30-day history bars
 * read efficiently from `uptime_daily_aggregates` rather than scanning raw check logs.
 */
export async function getProjectsWithStatus(
  db?: D1Database
): Promise<ProjectWithStatus[]> {
  if (!db) return [];

  const projects = await getAllProjects(db);
  if (projects.length === 0) return [];

  // 1. Fetch latest check per project
  const latestQuery = LATEST_CHECK_PER_PROJECT_SQL;
  const { results: latestResults } = await db.prepare(latestQuery).all();
  const latestMap = new Map<string, any>();
  for (const row of latestResults || []) {
    latestMap.set(row.project_id as string, row);
  }

  // 2. Fetch daily aggregates for past 30 days from uptime_daily_aggregates
  const { results: aggResults } = await db.prepare(DAILY_AGGREGATES_30D_SQL).all();

  // Group daily aggregates by project_id -> date -> aggregate row
  const projectAggMap = new Map<string, Map<string, { total_checks: number; successful_checks: number; avg_latency: number }>>();
  for (const row of aggResults || []) {
    const pid = row.project_id as string;
    const date = row.date as string;
    if (!projectAggMap.has(pid)) {
      projectAggMap.set(pid, new Map());
    }
    projectAggMap.get(pid)!.set(date, {
      total_checks: Number(row.total_checks) || 0,
      successful_checks: Number(row.successful_checks) || 0,
      avg_latency: Math.round(Number(row.avg_latency) || 0),
    });
  }

  // Generate 30-day date series ending today (UTC)
  const dateSeries: string[] = [];
  const today = new Date();
  for (let i = 29; i >= 0; i--) {
    const d = new Date(today);
    d.setUTCDate(today.getUTCDate() - i);
    dateSeries.push(d.toISOString().split('T')[0]);
  }

  return projects.map((p) => {
    if (p.status === 'paused') {
      return {
        ...p,
        current_status: 'paused',
        latest_latency_ms: null,
        latest_check_at: null,
        latest_metadata: null,
        uptime_percentage_30d: null,
        uptime_history_30d: [],
        has_history: false,
      };
    }

    const latest = latestMap.get(p.id);
    const dateMap = projectAggMap.get(p.id);

    let totalChecks = 0;
    let upChecks = 0;

    const uptime_history_30d: DayStatus[] = dateSeries.map((date) => {
      const agg = dateMap?.get(date);
      if (!agg || agg.total_checks === 0) {
        return { date, status: 'none', percent: 100 };
      }

      totalChecks += agg.total_checks;
      upChecks += agg.successful_checks;

      let status: 'up' | 'down' | 'degraded' = 'up';
      if (agg.successful_checks === 0 && agg.total_checks > 0) {
        status = 'down';
      } else if (agg.successful_checks < agg.total_checks) {
        status = 'degraded';
      }

      const percent =
        agg.total_checks > 0
          ? Number(((agg.successful_checks / agg.total_checks) * 100).toFixed(2))
          : 100;

      return {
        date,
        status,
        percent,
        avgLatency: agg.avg_latency,
      };
    });

    const has_history = totalChecks > 0;
    const uptime_percentage_30d = has_history
      ? Number(((upChecks / totalChecks) * 100).toFixed(2))
      : null;

    return {
      ...p,
      current_status: classifyMonitoringStatus(latest?.status as string | undefined, latest?.timestamp as string | undefined),
      latest_latency_ms: latest ? Number(latest.latency_ms) : null,
      latest_check_at: (latest?.timestamp as string) || null,
      latest_metadata: (latest?.metadata as string) || null,
      uptime_percentage_30d,
      uptime_history_30d,
      has_history,
    };
  });
}

/**
 * Retrieves featured projects with their current status for the homepage.
 * Strictly reads only projects + latest check per project, completely bypassing
 * daily aggregates for minimal D1 read consumption.
 */
export async function getFeaturedProjects(
  db?: D1Database
): Promise<ProjectWithStatus[]> {
  if (!db) return [];
  const { results: rawProjects } = await db
    .prepare('SELECT * FROM projects WHERE featured = 1 ORDER BY sort_order ASC, name ASC')
    .all();
  if (!rawProjects || rawProjects.length === 0) return [];

  const projects = rawProjects.map((row: any) => ({
    ...row,
    tech_tags: parseTechTags(row.tech_tags),
  })) as Project[];

  // Fetch only the latest check per project (bypasses aggregate table scan)
  const latestQuery = LATEST_CHECK_PER_PROJECT_SQL;
  const { results: latestResults } = await db.prepare(latestQuery).all();
  const latestMap = new Map<string, any>();
  for (const row of latestResults || []) {
    latestMap.set(row.project_id as string, row);
  }

  return projects.map((p) => {
    if (p.status === 'paused') {
      return {
        ...p,
        current_status: 'paused',
        latest_latency_ms: null,
        latest_check_at: null,
        latest_metadata: null,
        uptime_percentage_30d: null,
        uptime_history_30d: [],
        has_history: false,
      };
    }

    const latest = latestMap.get(p.id);
    return {
      ...p,
      current_status: classifyMonitoringStatus(latest?.status as string | undefined, latest?.timestamp as string | undefined),
      latest_latency_ms: latest ? Number(latest.latency_ms) : null,
      latest_check_at: (latest?.timestamp as string) || null,
      latest_metadata: (latest?.metadata as string) || null,
      uptime_percentage_30d: null,
      uptime_history_30d: [],
      has_history: false,
    };
  });
}

/**
 * Retrieves the latest check status for all projects.
 * Used by status monitoring worker to detect state transitions (up/degraded/down)
 * so cache tag purges only execute when status actually changes.
 */
export async function getLatestStatusPerProject(
  db?: D1Database
): Promise<Map<string, 'up' | 'down' | 'degraded'>> {
  if (!db) return new Map();
  const query = LATEST_CHECK_PER_PROJECT_SQL;
  try {
    const { results } = await db.prepare(query).all();
    const map = new Map<string, 'up' | 'down' | 'degraded'>();
    for (const row of results || []) {
      map.set(row.project_id as string, row.status as any);
    }
    return map;
  } catch (err) {
    console.error('[Status Worker] Failed to read previous statuses:', err);
    return new Map();
  }
}

/**
 * Records an uptime check for a project in D1 (raw log, retained 7 days).
 */
export async function recordUptimeCheck(
  db: D1Database,
  check: {
    projectId: string;
    status: 'up' | 'down' | 'degraded';
    statusCode: number;
    latencyMs: number;
    timestamp?: string;
    metadata?: string | null;
  }
): Promise<void> {
  const now = check.timestamp || new Date().toISOString();
  await db
    .prepare(
      'INSERT INTO uptime_checks (project_id, timestamp, status, status_code, latency_ms, metadata) VALUES (?, ?, ?, ?, ?, ?)'
    )
    .bind(check.projectId, now, check.status, check.statusCode, check.latencyMs, check.metadata || null)
    .run();
}

/**
 * Updates or creates daily aggregated uptime stats for a project.
 * Uses SQLite ON CONFLICT UPSERT with incremental moving average for latency.
 */
export async function recordDailyAggregate(
  db: D1Database,
  projectId: string,
  date: string, // YYYY-MM-DD
  isSuccessful: boolean,
  latencyMs: number
): Promise<void> {
  const successCount = isSuccessful ? 1 : 0;
  await db
    .prepare(
      `INSERT INTO uptime_daily_aggregates (project_id, date, total_checks, successful_checks, avg_latency)
       VALUES (?, ?, 1, ?, ?)
       ON CONFLICT(project_id, date) DO UPDATE SET
         avg_latency = ((uptime_daily_aggregates.avg_latency * uptime_daily_aggregates.total_checks) + excluded.avg_latency) / (uptime_daily_aggregates.total_checks + 1),
         successful_checks = uptime_daily_aggregates.successful_checks + excluded.successful_checks,
         total_checks = uptime_daily_aggregates.total_checks + 1;`
    )
    .bind(projectId, date, successCount, latencyMs)
    .run();
}

/**
 * Purges raw uptime checks older than N days (default: 7 days) to minimize D1 storage.
 */
export async function cleanupOldUptimeChecks(
  db: D1Database,
  days = 7
): Promise<number> {
  const res = await db
    // Timestamps are stored as ISO 8601 (`2026-12-14T07:30:00.000Z`), so compare
    // against the same format; datetime() would give `2026-12-14 07:30:00`, and
    // 'T' sorts after ' ', which kept an extra day of rows.
    // Uses idx_uptime_checks_timestamp (migrations/0003) instead of a full scan.
    .prepare("DELETE FROM uptime_checks WHERE timestamp < strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '-' || ? || ' days')")
    .bind(days)
    .run();
  return res.meta.changes || 0;
}
