import { AdminError } from './admin-api';
import { LATEST_CHECK_PER_PROJECT_SQL, getAllProjects } from './db';
import { snapshot, type RevisionAction } from './revisions';
import { isAllowedMonitoringHost, isAllowedMonitoringUrl } from './status';

/** Each monitored project is a few subrequests on every cron tick, and Workers caps those. */
const MAX_PROJECTS = 20;

export interface ProjectInput {
  name: string;
  description: string;
  url: string;
  repo_url: string | null;
  status_url: string | null;
  check_type: 'http' | 'tcp' | 'minecraft';
  check_host: string | null;
  check_port: number | null;
  status: 'active' | 'paused';
}
const NEW_PROJECT: ProjectInput = {
  name: '', description: '', url: '', repo_url: null, status_url: null,
  check_type: 'http', check_host: null, check_port: null, status: 'active',
};
const FIELDS = Object.keys(NEW_PROJECT) as Array<keyof ProjectInput>;

/** Merges the change into the stored row and validates the whole, so no save can break /projects or the cron. */
export function validateProject(change: unknown, stored: object = NEW_PROJECT): ProjectInput {
  if (!change || typeof change !== 'object' || Array.isArray(change)) throw new AdminError(400, 'Loyiha ma’lumoti yo‘q');
  const unknown = Object.keys(change).find((key) => !(FIELDS as string[]).includes(key));
  if (unknown) throw new AdminError(400, `Noma’lum maydon: ${unknown}`);
  const merged = { ...stored, ...change } as Record<string, unknown>;

  const text = (key: string, name: string, max: number) => {
    const value = merged[key];
    if (typeof value !== 'string' || !value.trim()) throw new AdminError(400, `${name} bo‘sh bo‘lmasin`);
    if (new TextEncoder().encode(value).length > max) throw new AdminError(400, `${name} juda uzun`);
    return value.trim();
  };
  const link = (key: string, name: string, required = false) => {
    const value = merged[key];
    if (value == null || value === '') {
      if (required) throw new AdminError(400, `${name} bo‘sh bo‘lmasin`);
      return null;
    }
    const url = typeof value === 'string' && value.length <= 2048 && URL.canParse(value) ? new URL(value) : null;
    if (!url || !['http:', 'https:'].includes(url.protocol) || url.username || url.password) {
      throw new AdminError(400, `${name} https:// bilan boshlanadigan to‘liq manzil bo‘lsin`);
    }
    return value as string;
  };

  const project: ProjectInput = {
    name: text('name', 'Nomi', 160),
    description: text('description', 'Tavsif', 2000),
    url: link('url', 'Manzil', true)!,
    repo_url: link('repo_url', 'Kod manzili'),
    status_url: link('status_url', 'Tekshiriladigan manzil'),
    check_type: merged.check_type as ProjectInput['check_type'],
    check_host: null,
    check_port: null,
    status: merged.status as ProjectInput['status'],
  };
  if (!['active', 'paused'].includes(project.status)) throw new AdminError(400, 'Kuzatuv holati noto‘g‘ri');
  // The cron silently skips other hosts, so refuse them here, also for a paused project.
  if (project.check_type === 'http') {
    if (!isAllowedMonitoringUrl(project.status_url || project.url)) {
      throw new AdminError(400, 'Kuzatuv faqat sodops.uz va uning subdomenlari uchun ishlaydi');
    }
  } else if (project.check_type === 'tcp' || project.check_type === 'minecraft') {
    const host = String(merged.check_host ?? '').trim().toLowerCase();
    const port = Number(merged.check_port || (project.check_type === 'minecraft' ? 25565 : NaN));
    if (!isAllowedMonitoringHost(host)) throw new AdminError(400, 'Host sodops.uz yoki uning subdomeni bo‘lsin');
    if (!Number.isInteger(port) || port < 1 || port > 65535 || port === 25) throw new AdminError(400, 'Port 1 dan 65535 gacha bo‘lsin');
    Object.assign(project, { check_host: host, check_port: port, status_url: null });
  } else {
    throw new AdminError(400, 'Tekshiruv turi noto‘g‘ri');
  }
  return project;
}

/** All projects in page order, each with its latest check. */
export async function listProjects(db: D1Database) {
  const [projects, { results }] = await Promise.all([getAllProjects(db), db.prepare(LATEST_CHECK_PER_PROJECT_SQL).all<any>()]);
  return projects.map((project) => ({ ...project, last_check: results.find((check) => check.project_id === project.id) ?? null }));
}

const getRow = (db: D1Database, id: string) => db.prepare('SELECT * FROM projects WHERE id = ?').bind(id).first<any>();

/** Creates a project at the end of the list; with `restored` it brings back a deleted one. */
export async function createProject(db: D1Database, change: unknown, restored?: { id: string; state: Record<string, any> }) {
  const project = validateProject(change);
  const count = await db.prepare('SELECT COUNT(*) AS n, COALESCE(MAX(sort_order), 0) AS last FROM projects').first<{ n: number; last: number }>();
  if (count!.n >= MAX_PROJECTS) throw new AdminError(409, `Ko‘pi bilan ${MAX_PROJECTS} ta loyiha bo‘ladi`);
  const id = restored?.id ?? `proj_${crypto.randomUUID()}`;
  const old = restored?.state ?? {};
  await db.prepare(`INSERT INTO projects (id, ${FIELDS.join(', ')}, tech_tags, featured, sort_order, allow_iframe, screenshot_url)
      VALUES (?, ${FIELDS.map(() => '?').join(', ')}, ?, ?, ?, ?, ?)`)
    .bind(id, ...FIELDS.map((field) => project[field]), old.tech_tags ?? '[]', old.featured ?? 0, old.sort_order ?? count!.last + 1, old.allow_iframe ?? 0, old.screenshot_url ?? null)
    .run();
  return getRow(db, id);
}

export async function updateProject(db: D1Database, id: string, change: unknown, actor: string, action: RevisionAction = 'update') {
  const stored = await getRow(db, id);
  if (!stored) throw new AdminError(404, 'Loyiha topilmadi');
  const project = validateProject(change, stored);
  await db.batch([
    snapshot(db, 'project', id, action, actor),
    db.prepare(`UPDATE projects SET ${FIELDS.map((field) => `${field} = ?`).join(', ')} WHERE id = ?`)
      .bind(...FIELDS.map((field) => project[field]), id),
  ]);
  return { ...stored, ...project };
}

/** The project itself can be restored from the history; its uptime record cannot. */
export async function deleteProject(db: D1Database, id: string, actor: string) {
  const results = await db.batch([
    snapshot(db, 'project', id, 'delete', actor),
    db.prepare('DELETE FROM uptime_checks WHERE project_id = ?').bind(id),
    db.prepare('DELETE FROM uptime_daily_aggregates WHERE project_id = ?').bind(id),
    db.prepare('DELETE FROM projects WHERE id = ?').bind(id),
  ]);
  if (!results[3].meta.changes) throw new AdminError(404, 'Loyiha topilmadi');
}

export async function orderProjects(db: D1Database, ids: unknown) {
  const { results } = await db.prepare('SELECT id FROM projects').all<{ id: string }>();
  if (!Array.isArray(ids) || ids.length !== results.length || new Set(ids).size !== ids.length || !results.every((row) => ids.includes(row.id))) {
    throw new AdminError(409, 'Loyihalar ro‘yxati o‘zgargan. Sahifani yangilang.');
  }
  if (ids.length) await db.batch(ids.map((id, i) => db.prepare('UPDATE projects SET sort_order = ? WHERE id = ?').bind(i + 1, id)));
}

/** What a stored state can give back to the form; an old history row holds a single field. */
export const projectFields = (state: Record<string, any>) =>
  Object.fromEntries(FIELDS.filter((field) => field in state).map((field) => [field, state[field]]));
