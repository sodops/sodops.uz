import { beforeEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import type { DatabaseSync } from 'node:sqlite';
import { createD1, stubWorkers } from './testing-d1';

const runtime = stubWorkers();
let sqlite: DatabaseSync;
let purged: string[][];

interface Options { id?: string; query?: string; headers?: Record<string, string>; auth?: object; raw?: string }
async function call(route: string, method: string, body?: unknown, { id, query = '', headers, auth, raw }: Options = {}) {
  const handlers = await import(`../pages/admin/api/${route}.ts`);
  const url = new URL(`https://sodops.uz/admin/api/x${query}`);
  const response: Response = await handlers[method]({
    params: { id }, url,
    locals: { auth: auth ?? { authenticated: true, email: 'admin@example.com' } },
    request: new Request(url, {
      method,
      headers: { Origin: 'https://sodops.uz', 'Content-Type': 'application/json', ...headers },
      ...(body === undefined && raw === undefined ? {} : { body: raw ?? JSON.stringify(body) }),
    }),
  });
  return { status: response.status, data: (await response.json()) as any, headers: response.headers };
}
const row = (sql: string) => sqlite.prepare(sql).get() as any;

const post = { title: 'First', slug: 'first', content: 'Hello **there**', tags: ['devops'], published: 1 };
const project = { name: 'Site', description: 'Text', url: 'https://sodops.uz' };
const newPost = async (extra = {}) => (await call('posts', 'POST', { ...post, ...extra })).data.post;
const savePost = (current: any, extra: object) =>
  call('posts/[id]', 'PUT', { ...post, expected_updated_at: current.updated_at, ...extra }, { id: current.id });
const history = async (query = '') => (await call('history', 'GET', undefined, { query })).data.revisions;
const restore = (id: number) => call('history/[id]', 'POST', undefined, { id: String(id) });

beforeEach(() => {
  const d1 = createD1();
  sqlite = d1.sqlite;
  purged = [];
  runtime.env.DB = d1.db;
  runtime.cache.purge = async ({ tags }) => { purged.push(tags); return { success: true }; };
});

describe('every admin route', () => {
  const writes: Array<[string, string]> = [
    ['posts', 'POST'], ['posts/[id]', 'PUT'], ['posts/[id]', 'DELETE'], ['content', 'PUT'], ['content', 'DELETE'],
    ['projects', 'POST'], ['projects', 'PUT'], ['projects/[id]', 'PUT'], ['projects/[id]', 'DELETE'],
    ['history/[id]', 'POST'], ['import', 'POST'], ['upload', 'POST'], ['comments/[id]', 'PUT'], ['comments/[id]', 'DELETE'],
  ];
  const reads: Array<[string, string]> = [['posts', 'GET'], ['posts/[id]', 'GET'], ['content', 'GET'], ['projects', 'GET'], ['history', 'GET'], ['export', 'GET'], ['comments', 'GET']];

  it('refuses a visitor who is not signed in, or not allowed', async () => {
    for (const [route, method] of [...writes, ...reads]) {
      assert.equal((await call(route, method, undefined, { id: 'x', auth: { authenticated: false } })).status, 401, `${method} ${route}`);
      assert.equal((await call(route, method, undefined, { id: 'x', auth: { authenticated: false, statusCode: 403 } })).status, 403);
    }
  });

  it('refuses writes from another site even when signed in', async () => {
    for (const [route, method] of writes) {
      assert.equal((await call(route, method, {}, { id: 'x', headers: { Origin: 'https://evil.example' } })).status, 403, `${method} ${route}`);
    }
  });

  it('answers in one shape when the body is bad, D1 is missing or D1 fails', async () => {
    assert.equal((await call('posts', 'POST', undefined, { raw: '{' })).status, 400);
    assert.equal((await call('posts', 'POST', post, { headers: { 'Content-Type': 'text/plain' } })).status, 415);
    // Content-Length is not trusted: the bytes themselves are counted.
    assert.equal((await call('content', 'PUT', { key: 'home.about', value: 'x'.repeat(600 * 1024) })).status, 413);
    const log = console.error;
    console.error = () => {};
    try {
      const fail = async () => { throw new Error('secret detail'); };
      const statement = { bind: () => statement, first: fail, all: fail, run: fail };
      runtime.env.DB = { prepare: () => statement, batch: fail };
      for (const [route, method] of reads) {
        const failed = await call(route, method, undefined, { id: 'x' });
        assert.equal(failed.status, 500, route);
        assert.doesNotMatch(failed.data.error, /secret/);
        assert.equal(failed.headers.get('cache-control'), 'no-store');
      }
      runtime.env.DB = undefined;
      for (const [route, method] of reads) assert.equal((await call(route, method, undefined, { id: 'x' })).status, 503, route);
    } finally {
      console.error = log;
    }
  });

  it('tells the owner when the cache was not purged', async () => {
    assert.equal((await call('posts', 'POST', post)).data.purged, true);
    assert.deepEqual(purged, [['blog', 'home']]);
    const log = console.error;
    console.error = () => {};
    runtime.cache.purge = async () => ({ success: false });
    assert.equal((await call('content', 'PUT', { key: 'home.about', value: 'New' })).data.purged, false);
    console.error = log;
  });
});

describe('posts', () => {
  it('saves a new version, keeps the cover the form does not send, and records the old one', async () => {
    const created = await newPost({ cover_image: '/images/a.png' });
    const saved = await savePost(created, { title: 'Edited', tags: ['linux', 'web, css'] });
    assert.equal(saved.status, 200);
    assert.equal(saved.data.post.title, 'Edited');
    assert.equal(saved.data.post.cover_image, '/images/a.png');
    assert.deepEqual(saved.data.post.tags.sort(), ['css', 'linux', 'web']);
    const [revision] = await history(`?kind=post&id=${created.id}`);
    assert.equal(revision.state.title, 'First');
    assert.deepEqual(revision.state.tags, ['devops']);
  });

  it('refuses a stale save without writing anything, tags and history included', async () => {
    const created = await newPost();
    await savePost(created, { content: 'Other tab', tags: ['other'] });
    const stale = await savePost(created, { content: 'Mine', tags: ['mine'] });
    assert.equal(stale.status, 412);
    const now = (await call('posts/[id]', 'GET', undefined, { id: created.id })).data.post;
    assert.equal(now.content, 'Other tab');
    assert.deepEqual(now.tags, ['other']);
    assert.equal((await history()).length, 1);
    assert.equal((await call('posts/[id]', 'PUT', post, { id: created.id })).status, 400, 'the version is required');
    assert.equal((await savePost({ ...created, id: 'gone' }, {})).status, 404);
  });

  it('brings a deleted post back whole', async () => {
    const created = await newPost();
    assert.equal((await call('posts/[id]', 'DELETE', undefined, { id: created.id })).status, 200);
    assert.equal((await call('posts/[id]', 'DELETE', undefined, { id: created.id })).status, 404);
    const [deleted] = await history();
    assert.equal(deleted.gone, 1);
    assert.equal((await restore(deleted.id)).status, 200);
    const back = (await call('posts/[id]', 'GET', undefined, { id: created.id })).data.post;
    for (const key of ['title', 'slug', 'content', 'content_html', 'published', 'published_at', 'created_at', 'tags']) {
      assert.deepEqual(back[key], created[key], key);
    }
  });

  it('restores an old text of a live post without moving or unpublishing it, and can undo that', async () => {
    const draft = await newPost({ published: 0 });
    const live = (await savePost(draft, { title: 'Second', slug: 'second', published: 1 })).data.post;
    await restore((await history())[0].id);
    const now = (await call('posts/[id]', 'GET', undefined, { id: live.id })).data.post;
    assert.deepEqual([now.title, now.slug, now.published], ['First', 'second', 1]);
    await restore((await history())[0].id);
    assert.equal(row('SELECT title FROM posts').title, 'Second');
  });

  it('finds a published post by its old address only', async () => {
    const { findMovedPost } = await import('./revisions');
    const db = runtime.env.DB as D1Database;
    const created = await newPost();
    const moved = (await savePost(created, { slug: 'new-address' })).data.post;
    assert.equal(await findMovedPost(db, 'first'), 'new-address');
    assert.equal(await findMovedPost(db, 'never'), null);
    await savePost(moved, { slug: 'new-address', published: 0 });
    assert.equal(await findMovedPost(db, 'first'), null);
  });

  it('reports a slug collision without touching the other post', async () => {
    await newPost();
    const second = await call('posts', 'POST', { ...post, title: 'Second' });
    assert.equal(second.status, 409);
    assert.match(second.data.error, /slug/);
    assert.equal(row('SELECT COUNT(*) AS n FROM posts').n, 1);
  });

  it('sets the date on first publication, keeps it, and lets the owner correct it', async () => {
    const draft = await newPost({ published: 0 });
    assert.equal(draft.published_at, '');
    const first = (await savePost(draft, { published: 1 })).data.post;
    assert.ok(first.published_at);
    const second = (await savePost(first, { published: 1 })).data.post;
    assert.equal(second.published_at, first.published_at);
    const third = await savePost(second, { published_at: '2026-01-02T00:00:00.000Z' });
    assert.equal(third.data.post.published_at, '2026-01-02T00:00:00.000Z');
  });

  it('rejects input that would break public pages', async () => {
    for (const bad of [
      { published_at: 'not a date' }, { published_at: '2999-01-01' }, { slug: '!!!' }, { title: '   ' }, { title: 5 },
      { tags: 'devops' }, { content: 'ў'.repeat(40_000) },
    ]) {
      assert.equal((await call('posts', 'POST', { ...post, ...bad })).status, 400, JSON.stringify(bad).slice(0, 60));
    }
    assert.equal(row('SELECT COUNT(*) AS n FROM posts').n, 0);
  });

  it('keeps the description of an image', async () => {
    assert.match((await newPost({ content: '![my alt](/images/a.png "t")' })).content_html, /alt="my alt"/);
  });
});

describe('texts', () => {
  const put = (value: string, expected?: string) => call('content', 'PUT', { key: 'home.about', value, expected });
  it('saves, refuses a stale save, resets, and restores each earlier text', async () => {
    const { SITE_COPY } = await import('./site-content');
    assert.equal((await put('One', SITE_COPY['home.about'])).status, 200);
    assert.equal((await put('Two', SITE_COPY['home.about'])).status, 412);
    assert.equal((await put('Two', 'One')).status, 200);
    assert.equal((await call('content', 'DELETE', { key: 'home.about' })).data.value, SITE_COPY['home.about']);
    const states = await history('?kind=text&id=home.about');
    assert.deepEqual(states.map((r: any) => r.state.value), ['Two', 'One', null]);
    await restore(states[1].id);
    assert.equal(row('SELECT value FROM site_content').value, 'One');
    await restore(states[2].id);
    assert.equal(row('SELECT COUNT(*) AS n FROM site_content').n, 0);
    assert.equal((await call('content', 'PUT', { key: '__proto__', value: 'x' })).status, 400);
  });
});

describe('projects', () => {
  const create = async (extra = {}) => (await call('projects', 'POST', { ...project, ...extra })).data.project;

  it('creates, edits, orders and pauses', async () => {
    const a = await create();
    const b = await create({ name: 'Game', url: 'https://mc.sodops.uz', check_type: 'minecraft', check_host: 'mc.sodops.uz' });
    assert.equal(b.check_port, 25565);
    const paused = await call('projects/[id]', 'PUT', { status: 'paused' }, { id: a.id });
    assert.deepEqual([paused.data.project.status, paused.data.project.name], ['paused', 'Site']);
    assert.equal((await call('projects', 'PUT', { ids: [b.id, a.id] })).status, 200);
    assert.equal((await call('projects', 'PUT', { ids: [b.id] })).status, 409);
    assert.deepEqual((await call('projects', 'GET')).data.projects.map((p: any) => p.name), ['Game', 'Site']);
  });

  it('refuses what the cron would silently skip or /projects could not show', async () => {
    for (const bad of [
      { url: 'https://example.com' }, { url: 'javascript:alert(1)' }, { url: '' }, { name: ' ' }, { status: 'off' }, { check_type: 'ping' },
      { check_type: 'tcp', check_host: '*.sodops.uz', check_port: 80 }, { check_type: 'tcp', check_host: 'sodops.uz' }, { tech_tags: 'x' },
      { repo_url: 'https://user:pw@sodops.uz' }, { status: 'paused', url: 'https://example.com' },
    ]) {
      assert.equal((await call('projects', 'POST', { ...project, ...bad })).status, 400, JSON.stringify(bad));
    }
    // An outside page is fine as long as the checked address is his own.
    assert.equal((await call('projects', 'POST', { ...project, url: 'https://example.com', status_url: 'https://sodops.uz/x' })).status, 201);
  });

  it('deletes only this project with its uptime, and restores the project', async () => {
    const a = await create();
    const b = await create({ name: 'Other' });
    sqlite.prepare("UPDATE projects SET tech_tags = '[\"Astro\"]' WHERE id = ?").run(a.id);
    for (const { id } of [a, b]) sqlite.prepare("INSERT INTO uptime_checks (project_id, status) VALUES (?, 'up')").run(id);
    assert.equal((await call('projects/[id]', 'DELETE', undefined, { id: a.id })).status, 200);
    assert.equal((await call('projects/[id]', 'DELETE', undefined, { id: a.id })).status, 404);
    assert.equal(row('SELECT COUNT(*) AS n FROM uptime_checks').n, 1);
    await restore((await history())[0].id);
    const back = sqlite.prepare('SELECT * FROM projects WHERE id = ?').get(a.id) as any;
    assert.deepEqual([back.name, back.tech_tags, back.sort_order], ['Site', '["Astro"]', 1]);
  });
});

describe('backup', () => {
  it('restores everything it exported into an empty database', async () => {
    sqlite.exec("INSERT INTO posts (id, slug, title, content) VALUES ('p1', 'raw', 'Raw', 'Text')");
    await newPost({ published_at: '2026-01-02T00:00:00.000Z' });
    await call('content', 'PUT', { key: 'home.about', value: 'Mine' });
    await call('projects', 'POST', project);
    const backup = (await call('export', 'GET')).data;
    const read = () => ['posts', 'projects'].map((table) => sqlite.prepare(`SELECT * FROM ${table} ORDER BY id`).all().map((r: any) => ({ ...r, updated_at: 0, content_html: 0, cover_image: 0, excerpt: 0, published_at: r.published_at ?? '' })));
    const before = read();

    const fresh = createD1();
    sqlite = fresh.sqlite;
    runtime.env.DB = fresh.db;
    assert.deepEqual((await call('import', 'POST', backup)).data.count, { posts: 2, texts: 1, projects: 1 });
    assert.deepEqual(read(), before);
    assert.equal(row('SELECT value FROM site_content').value, 'Mine');
  });

  it('never replaces newer work by default, and keeps a copy when told to overwrite', async () => {
    const created = await newPost();
    const backup = (await call('export', 'GET')).data;
    await savePost(created, { title: 'Newer' });
    assert.equal((await call('import', 'POST', backup)).data.count.posts, 0);
    assert.equal(row('SELECT title FROM posts').title, 'Newer');
    assert.equal((await call('import', 'POST', backup, { query: '?mode=overwrite' })).data.count.posts, 1);
    assert.equal(row('SELECT title FROM posts').title, 'First');
    assert.equal((await history())[0].state.title, 'Newer');
  });

  it('takes a version 1 backup, ignoring its stored HTML', async () => {
    const old = { version: '1.0', posts: [{ ...post, id: 'p9', content: 'Real', content_html: '<p>Stale</p>', cover_image: null }] };
    assert.equal((await call('import', 'POST', old)).status, 200);
    assert.match(row('SELECT content_html FROM posts').content_html, /Real/);
  });

  it('writes nothing when any part is invalid', async () => {
    for (const bad of [
      { posts: [post, { ...post, slug: 'b', published_at: 'x' }] }, { posts: [post, post] }, { posts: [post], projects: [{ id: 'a b' }] },
      { posts: [post], projects: [{ ...project, id: 'a', url: 'https://example.com' }] }, { posts: [post], texts: { 'home.about': '' } }, [], { posts: 'x' },
    ]) {
      const result = await call('import', 'POST', bad);
      assert.ok(result.status === 400 || (Array.isArray(bad) && result.data.count.posts === 0), JSON.stringify(bad).slice(0, 80));
    }
    assert.equal(row('SELECT COUNT(*) AS n FROM posts').n, 0);
  });
});

it('migration 0004 gives an old database the same history table and keeps its old history', () => {
  const schema = readFileSync('schema.sql', 'utf8');
  const { sqlite: old } = createD1(schema.slice(0, schema.indexOf('-- State of a post')));
  old.exec(readFileSync('migrations/0001-site-content.sql', 'utf8'));
  old.exec(`INSERT INTO site_content_history (key, old_value, new_value, updated_by) VALUES
    ('home.about', NULL, 'One', 'me'), ('project.proj_a.name', 'Old name', 'New', 'me')`);
  old.exec(readFileSync('migrations/0004-revisions.sql', 'utf8'));
  assert.deepEqual(old.prepare('SELECT kind, item_id, snapshot FROM revisions ORDER BY id').all().map((r) => ({ ...r })), [
    { kind: 'text', item_id: 'home.about', snapshot: '{"value":null}' },
    { kind: 'project', item_id: 'proj_a', snapshot: '{"name":"Old name"}' },
  ]);
  const shape = (db: DatabaseSync) => JSON.stringify([db.prepare('PRAGMA table_info(revisions)').all(), db.prepare('PRAGMA index_list(revisions)').all()]);
  assert.equal(shape(old), shape(createD1().sqlite));
});
