import { snapshot, type RevisionAction } from './revisions';

/** Text-only, allowlisted CMS slots. All markup/layout stays in source control. */
export const SITE_COPY = {
  "home.headline": "I run servers and build Linux tools.",
  "home.about": "I'm Sodiq, a DevOps developer and AI student in Tashkent. I set up monitoring, automate releases and write the small programs that are missing.",
  "home.work": "I work at Registan and study AI at TSUE.",
  "blog.title": "Writing",
  "blog.description": "Notes on DevOps, infrastructure, edge architecture, and AI.",
  "projects.title": "Projects",
  "projects.description": "Websites, infrastructure services, and tools I maintain, with live availability monitoring.",
  "uses.title": "Uses",
  "uses.description": "The tools and infrastructure behind my projects and experiments.",
  "now.title": "Now",
  "now.intro": "Where I work, what I study and what I am building.",
  "now.engineering.title": "Work",
  "now.engineering.body": "I work at Registan, a learning centre in Tashkent. Before that I was a DevOps intern at Innova networks, which runs infrastructure, networks and servers for other businesses. In December 2026 I rebuilt this site.",
  "now.engineering.link": "Explore the projects",
  "now.learning.title": "Study",
  "now.learning.body": "Bachelor's degree in Artificial Intelligence at TSUE in Tashkent, September 2023 to June 2027. I have taken part in the ICPC programming contest.",
  "now.learning.link": "Read the writing",
  "now.location.title": "Location",
  "now.location.body": "Tashkent, Uzbekistan. I speak Uzbek, English and Russian.",
  "nav.blog": "Writing",
  "nav.projects": "Projects",
  "nav.uses": "Uses",
  "nav.now": "Now",
  "footer.license": "CC BY-NC-SA 4.0",
  "uses.cloud.title": "Cloud & Delivery",
  "uses.cloud.0.name": "Cloudflare Workers",
  "uses.cloud.0.description": "Edge runtime for sodops.uz and scheduled monitoring tasks.",
  "uses.cloud.1.name": "Cloudflare D1 & KV",
  "uses.cloud.1.description": "SQL-backed publishing, uptime metrics, and session storage.",
  "uses.cloud.2.name": "GitHub Actions",
  "uses.cloud.2.description": "Automated linting, tests, builds, and production release checks.",
  "uses.dev.title": "Development",
  "uses.dev.0.name": "Astro & TypeScript",
  "uses.dev.0.description": "Server-rendered pages, typed APIs, and a lightweight frontend.",
  "uses.dev.1.name": "Tailwind CSS & Preact",
  "uses.dev.1.description": "Responsive styling and focused interactive components.",
  "uses.dev.2.name": "Playwright",
  "uses.dev.2.description": "Browser-level checks for responsiveness, accessibility, and critical interactions.",
  "uses.infra.title": "Infrastructure & Observability",
  "uses.infra.0.name": "Containers",
  "uses.infra.0.description": "Docker and Kubernetes (k3s) for infrastructure experiments.",
  "uses.infra.1.name": "Monitoring",
  "uses.infra.1.description": "Prometheus, Grafana, and Loki for metrics, dashboards, and logs.",
  "uses.infra.2.name": "Linux",
  "uses.infra.2.description": "Command-line tooling, scripting, and day-to-day DevOps workflows."
} as const;

export type SiteCopyKey = keyof typeof SITE_COPY;
export const MAX_COPY_BYTES = 4000;
export function isSiteCopyKey(key: unknown): key is SiteCopyKey {
  return typeof key === 'string' && Object.prototype.hasOwnProperty.call(SITE_COPY, key);
}
export function validateSiteCopyInput(key: unknown, value: unknown): string | null {
  if (!isSiteCopyKey(key)) return 'Bu matnni o‘zgartirib bo‘lmaydi';
  if (typeof value !== 'string') return 'Matn kutilgan edi';
  if (!value.trim()) return 'Matn bo‘sh bo‘lmasin';
  if (new TextEncoder().encode(value).length > MAX_COPY_BYTES) return 'Matn 4 KB dan oshmasin';
  if (value.includes('\0')) return 'Matnda yaroqsiz belgi bor';
  return null;
}

export function getSiteCopy(locals: App.Locals, key: SiteCopyKey): string {
  const overrides = locals.siteCopy;
  return overrides?.[key] ?? SITE_COPY[key];
}

/** The owner's texts. Throws when D1 fails: the caller must not mistake that for "nothing was edited". */
export async function loadSiteCopy(db?: D1Database): Promise<Record<string,string>> {
  if (!db) return {};
  const overrides: Record<string,string> = {};
  try {
    const { results } = await db.prepare('SELECT key, value FROM site_content').all();
    for (const row of results || []) {
      if (isSiteCopyKey(row.key) && typeof row.value === 'string') overrides[row.key] = row.value;
    }
  } catch (error) {
    // A new database has no table yet, so nothing was edited.
    if (!String(error).includes('no such table')) throw error;
  }
  return overrides;
}

/** Saves a text, or with `null` goes back to the text in the code. The previous one goes to the history. */
export async function setSiteCopy(
  db: D1Database, key: SiteCopyKey, value: string | null, actor: string, action: RevisionAction = 'update'
): Promise<void> {
  const error = value === null ? null : validateSiteCopyInput(key, value);
  if (error) throw new Error(error);
  await db.batch([
    snapshot(db, 'text', key, action, actor),
    value === null
      ? db.prepare('DELETE FROM site_content WHERE key = ?').bind(key)
      : db.prepare(`INSERT INTO site_content (key,value,updated_by,updated_at) VALUES (?,?,?,CURRENT_TIMESTAMP)
          ON CONFLICT(key) DO UPDATE SET value=excluded.value, updated_by=excluded.updated_by, updated_at=CURRENT_TIMESTAMP`).bind(key,value,actor),
  ]);
}
