import { slugify } from '../lib/slug';

/* What the panel edits, and how it is saved. No drawing here. */

export type Kind = 'post' | 'text' | 'project';
export type State = 'clean' | 'dirty' | 'saving' | 'saved' | 'error' | 'conflict' | 'signedout';
type Fields = Record<string, any>;

export interface Item {
  kind: Kind;
  id: string;
  /** As stored on the server. */
  fields: Fields;
  /** What was typed and not saved yet; also kept in this browser. */
  draft: Fields | null;
  /** The version the draft started from: a post's updated_at, a text's value. */
  base: string;
  state: State;
  error?: string;
  savedAt?: string;
  /** Saved, but the public cache was not cleared. */
  stale?: boolean;
  isNew?: boolean;
  /** The list has no post content; it is loaded when the post is opened. */
  loaded: boolean;
  /** A text that differs from the one in the code. */
  overridden?: boolean;
  lastCheck?: Fields | null;
}

export class ApiError extends Error {
  constructor(public kind: 'error' | 'conflict' | 'signedout', message: string) {
    super(message);
  }
}

export async function api(path: string, method = 'GET', body?: unknown): Promise<any> {
  if (method !== 'GET') body ??= {}; // the server accepts writes only as JSON
  let response: Response;
  try {
    response = await fetch(`/admin/api/${path}`, {
      method,
      // An expired Access session answers with a redirect to its login page.
      redirect: 'manual',
      headers: { Accept: 'application/json', ...(body instanceof FormData || body === undefined ? {} : { 'Content-Type': 'application/json' }) },
      body: body === undefined || body instanceof FormData ? (body as FormData | undefined) : JSON.stringify(body),
    });
  } catch {
    throw new ApiError('error', 'Internet yoki server javob bermadi.');
  }
  if (response.type === 'opaqueredirect' || response.status === 401) throw new ApiError('signedout', 'Sessiya tugagan.');
  const data: any = await response.json().catch(() => ({}));
  if (!response.ok) throw new ApiError(response.status === 412 ? 'conflict' : 'error', data.error || `Xato: ${response.status}`);
  return data;
}

export let items: Item[] = [];
const listeners = new Set<(item: Item) => void>();
export const onChange = (listener: (item: Item) => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};
const changed = (item: Item) => listeners.forEach((listener) => listener(item));

export const find = (kind: Kind, id: string) => items.find((item) => item.kind === kind && item.id === id);
export const get = (item: Item, field: string) => item.draft?.[field] ?? item.fields[field] ?? '';

/* ---------- unsaved text survives a reload, an expired session and a crash ---------- */
const DRAFT = 'admin:draft:';
const draftKey = (item: Item) => `${DRAFT}${item.kind}:${item.id}`;
/** Drafts that this browser refused to store. */
export const unkept = new Set<Item>();
function keepDraft(item: Item) {
  try {
    if (item.draft) localStorage.setItem(draftKey(item), JSON.stringify({ base: item.base, fields: item.draft }));
    else localStorage.removeItem(draftKey(item));
    unkept.delete(item);
  } catch {
    // Storage is full or blocked: the text is only on this page, and leaving it asks first.
    unkept.add(item);
  }
}
function readDraft(item: Item) {
  try {
    const kept = JSON.parse(localStorage.getItem(draftKey(item)) ?? 'null');
    if (kept?.fields) Object.assign(item, { draft: kept.fields, base: kept.base, state: 'dirty' });
  } catch {
    localStorage.removeItem(draftKey(item));
  }
}

/* ---------- server rows to items ---------- */
const day = (iso?: string) => (iso ? iso.slice(0, 10) : '');
const postFields = (post: Fields): Fields => ({
  title: post.title, slug: post.slug, content: post.content ?? '', excerpt: post.excerpt ?? '',
  tags: post.tags.join(', '), date: day(post.published_at), published: Boolean(post.published),
});
const PROJECT_FIELDS = ['name', 'description', 'url', 'repo_url', 'status_url', 'check_type', 'check_host', 'check_port', 'status'];
const projectFields = (project: Fields): Fields => Object.fromEntries(PROJECT_FIELDS.map((field) => [field, project[field] ?? '']));
const make = (kind: Kind, id: string, fields: Fields, extra: Partial<Item> = {}): Item => {
  const item: Item = { kind, id, fields, draft: null, base: '', state: 'clean', loaded: true, ...extra };
  readDraft(item);
  return item;
};
const EMPTY: Record<'post' | 'project', Fields> = {
  post: { title: '', slug: '', content: '', excerpt: '', tags: '', date: '', published: false },
  project: { name: '', description: '', url: 'https://', repo_url: '', status_url: '', check_type: 'http', check_host: '', check_port: '', status: 'active' },
};

export async function load() {
  const [{ posts }, { defaults, overrides }, { projects }] = await Promise.all([api('posts'), api('content'), api('projects')]);
  items = [
    ...posts.map((post: any) => make('post', post.id, postFields(post), { base: post.updated_at, loaded: false })),
    ...Object.keys(defaults).map((key) => {
      const value = overrides[key] ?? defaults[key];
      return make('text', key, { value }, { base: value, overridden: key in overrides });
    }),
    ...projects.map((project: any) => make('project', project.id, projectFields(project), { lastCheck: project.last_check })),
  ];
  // New items that were never saved exist only in this browser.
  for (const key of Object.keys(localStorage)) {
    const [, kind, id] = key.match(/^admin:draft:(post|project):(new-.+)$/) ?? [];
    if (id) items.unshift(make(kind as Kind, id, { ...EMPTY[kind as 'post'] }, { isNew: true }));
  }
}

/** Fetches the full post. The kept draft, if any, still refers to the version it started from. */
export async function open(item: Item) {
  if (item.loaded) return;
  const { post } = await api(`posts/${encodeURIComponent(item.id)}`);
  item.fields = postFields(post);
  if (!item.draft) item.base = post.updated_at;
  item.loaded = true;
}

export function create(kind: 'post' | 'project'): Item {
  const item = make(kind, `new-${crypto.randomUUID()}`, { ...EMPTY[kind] }, { isNew: true });
  items.unshift(item);
  return item;
}
const remove = (item: Item) => {
  item.draft = null;
  keepDraft(item);
  items = items.filter((other) => other !== item);
};

export function edit(item: Item, field: string, value: unknown) {
  item.draft = { ...item.draft, [field]: value };
  // A new post's address follows its title until the owner writes one.
  if (item.kind === 'post' && item.isNew && field === 'title' && !item.draft.ownSlug) item.draft.slug = slugify(String(value));
  if (item.kind === 'post' && item.isNew && field === 'slug') item.draft.ownSlug = value !== '';
  for (const key of Object.keys(item.draft)) if (item.fields[key] === item.draft[key]) delete item.draft[key];
  if (!Object.keys(item.draft).length) item.draft = null;
  if (item.state !== 'saving') item.state = item.draft ? 'dirty' : 'clean';
  keepDraft(item);
  changed(item);
}

/** Drops what was typed. A new item that was never saved disappears. */
export function discard(item: Item) {
  if (item.isNew) return remove(item);
  item.draft = null;
  item.state = 'clean';
  item.loaded = item.kind !== 'post'; // load the present version again
  keepDraft(item);
}

const clock = () => new Date().toTimeString().slice(0, 5);

async function send(item: Item, sent: Fields): Promise<{ fields: Fields; id?: string; base?: string; purged?: boolean | null }> {
  const values = { ...item.fields, ...sent };
  if (item.kind === 'text') {
    const { value, purged } = await api('content', 'PUT', { key: item.id, value: values.value, expected: item.base });
    item.overridden = true;
    return { fields: { value }, base: value, purged };
  }
  if (item.kind === 'project') {
    const { project, purged } = item.isNew
      ? await api('projects', 'POST', values)
      : await api(`projects/${encodeURIComponent(item.id)}`, 'PUT', sent) // only what changed: other fields may be newer elsewhere;
    return { fields: projectFields(project), id: project.id, purged };
  }
  const { post, purged } = await api(item.isNew ? 'posts' : `posts/${encodeURIComponent(item.id)}`, item.isNew ? 'POST' : 'PUT', {
    title: values.title, slug: values.slug, content: values.content, excerpt: values.excerpt, published: values.published,
    tags: values.tags.split(',').map((tag: string) => tag.trim()).filter(Boolean),
    // Only a date the owner changed is sent: the stored one also has a time.
    published_at: values.date !== item.fields.date && values.date ? `${values.date}T00:00:00.000Z` : undefined,
    expected_updated_at: item.base,
  });
  return { fields: postFields(post), id: post.id, base: post.updated_at, purged };
}

export async function save(item: Item, extra: Fields = {}) {
  if (item.state === 'saving') return;
  const sent: Fields = { ...item.draft, ...extra };
  item.state = 'saving';
  changed(item);
  try {
    const result = await send(item, sent);
    keepDraftOnly(item, sent);
    if (result.id && result.id !== item.id) {
      localStorage.removeItem(draftKey(item));
      item.id = result.id;
    }
    Object.assign(item, { fields: result.fields, base: result.base ?? '', isNew: false, savedAt: clock(), stale: result.purged === false });
    item.state = item.draft ? 'dirty' : 'saved';
  } catch (error) {
    item.state = error instanceof ApiError ? error.kind : 'error';
    item.error = error instanceof Error ? error.message : String(error);
  }
  keepDraft(item);
  changed(item);
}
/** What was typed while the request was under way stays unsaved. */
function keepDraftOnly(item: Item, sent: Fields) {
  const later = Object.entries(item.draft ?? {}).filter(([key, value]) => key !== 'ownSlug' && sent[key] !== value);
  item.draft = later.length ? Object.fromEntries(later) : null;
}

/** Saves over a version made elsewhere; that version stays in the history. */
export async function saveAnyway(item: Item) {
  try {
    if (item.kind === 'post') item.base = (await api(`posts/${encodeURIComponent(item.id)}`)).post.updated_at;
    else {
      const { defaults, overrides } = await api('content');
      item.base = overrides[item.id] ?? defaults[item.id];
    }
  } catch (error) {
    item.state = error instanceof ApiError ? error.kind : 'error';
    item.error = String(error instanceof Error ? error.message : error);
    return changed(item);
  }
  await save(item);
}

export async function destroy(item: Item) {
  await api(`${item.kind}s/${encodeURIComponent(item.id)}`, 'DELETE');
  remove(item);
}

export async function resetText(item: Item) {
  const { value, purged } = await api('content', 'DELETE', { key: item.id });
  Object.assign(item, { fields: { value }, base: value, draft: null, overridden: false, savedAt: clock(), state: 'saved', stale: purged === false });
  keepDraft(item);
}

export async function move(item: Item, by: -1 | 1) {
  const projects = items.filter((other) => other.kind === 'project' && !other.isNew);
  const from = projects.indexOf(item);
  const to = from + by;
  if (to < 0 || to >= projects.length) return;
  [projects[from], projects[to]] = [projects[to], projects[from]];
  await api('projects', 'PUT', { ids: projects.map((project) => project.id) });
  items = [...items.filter((other) => !projects.includes(other)), ...projects];
}

/** Sends a backup in parts, one post at a time: rendering many posts in one request is too slow for a Worker. */
export async function importBackup(backup: any, overwrite: boolean, progress: (done: number, all: number) => void) {
  if (!Array.isArray(backup?.posts)) throw new ApiError('error', 'Bu zaxira nusxa fayliga o‘xshamaydi.');
  const parts = [...backup.posts.map((post: any) => ({ posts: [post] })), { texts: backup.texts ?? {}, projects: backup.projects ?? [] }];
  const total = { posts: 0, texts: 0, projects: 0 };
  for (const [i, part] of parts.entries()) {
    progress(i, parts.length);
    const { count } = await api(`import${overwrite ? '?mode=overwrite' : ''}`, 'POST', part);
    for (const key of ['posts', 'texts', 'projects'] as const) total[key] += count[key];
  }
  return total;
}
