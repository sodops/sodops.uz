import { beforeEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import type { DatabaseSync } from 'node:sqlite';
import { createD1, stubWorkers } from './testing-d1';

const runtime = stubWorkers();
let sqlite: DatabaseSync;
const SITE = 'https://sodops.uz';

async function talk(method: 'GET' | 'POST', body?: unknown, { slug = 'live', headers = {} as Record<string, string>, raw = '' } = {}) {
  const handlers = await import('../pages/api/talk/[slug]');
  const request = new Request(`${SITE}/api/talk/${slug}`, {
    method,
    headers: { ...(method === 'POST' ? { Origin: SITE, 'Content-Type': 'application/json' } : {}), ...headers },
    ...(method === 'POST' ? { body: raw || JSON.stringify(body) } : {}),
  });
  const response = (await handlers[method]({ request, params: { slug } } as any)) as Response;
  return { status: response.status, data: (await response.json()) as any, headers: response.headers };
}
async function admin(route: string, method: string, id?: number, body: unknown = {}) {
  const handlers = await import(`../pages/admin/api/${route}.ts`);
  const url = new URL(`${SITE}/admin/api/x`);
  const response: Response = await handlers[method]({
    params: { id: String(id) }, url, locals: { auth: { authenticated: true, email: 'admin@example.com' } },
    request: new Request(url, { method, headers: { Origin: SITE, 'Content-Type': 'application/json' }, ...(method === 'GET' ? {} : { body: JSON.stringify(body) }) }),
  });
  return { status: response.status, data: (await response.json()) as any };
}
const count = (table: string) => (sqlite.prepare(`SELECT COUNT(*) AS n FROM ${table}`).get() as any).n;

beforeEach(() => {
  const d1 = createD1();
  sqlite = d1.sqlite;
  runtime.env.DB = d1.db;
  delete runtime.env.COMMENT_LIMIT;
  sqlite.exec(`INSERT INTO posts (id, slug, title, content, published) VALUES ('p1', 'live', 'Live', 'x', 1), ('p2', 'draft', 'Draft', 'x', 0)`);
});

describe('reactions', () => {
  it('counts one reaction of a kind per visitor and takes it back', async () => {
    const first = await talk('POST', { react: 'fire', on: true });
    assert.deepEqual(first.data, { reactions: { fire: 1 }, mine: ['fire'] });
    const set = first.headers.get('set-cookie')!;
    assert.match(set, /HttpOnly; SameSite=Lax; Secure/);
    const headers = { Cookie: `a=b; ${set.split(';')[0]}` };

    const again = await talk('POST', { react: 'fire', on: true }, { headers });
    assert.equal(again.data.reactions.fire, 1);
    assert.equal(again.headers.get('set-cookie'), null);
    await talk('POST', { react: 'fire', on: true });
    assert.deepEqual((await talk('GET', undefined, { headers })).data, { reactions: { fire: 2 }, mine: ['fire'], comments: [] });
    assert.deepEqual((await talk('GET')).data.mine, []);
    assert.deepEqual((await talk('POST', { react: 'fire', on: false }, { headers })).data, { reactions: { fire: 1 }, mine: [] });
  });

  it('refuses anything that is not one of the reactions', async () => {
    for (const body of [{ react: 'poop', on: true }, { react: 'toString', on: true }, { react: 'fire' }, { react: null, on: true }]) {
      assert.equal((await talk('POST', body)).status, 400, JSON.stringify(body));
    }
    assert.equal(count('reactions'), 0);
  });
});

describe('comments', () => {
  it('are public only after the owner approves them, and can be hidden and deleted', async () => {
    const body = { name: '  Ali\nVali ', text: '<script>alert(1)</script>\r\n\n\n\nsalom\u202E\u0000 👨‍👩‍👧' };
    assert.equal((await talk('POST', body)).status, 201);
    assert.deepEqual((await talk('GET')).data.comments, []);

    const [waiting] = (await admin('comments', 'GET')).data.comments;
    assert.equal(waiting.title, 'Live');
    assert.equal((await admin('comments/[id]', 'PUT', waiting.id, { approved: 'yes' })).status, 400);
    assert.equal((await admin('comments/[id]', 'PUT', waiting.id, { approved: true })).status, 200);
    const [shown] = (await talk('GET')).data.comments;
    assert.equal(shown.name, 'Ali Vali');
    assert.equal(shown.body, '<script>alert(1)</script>\n\nsalom 👨‍👩‍👧'); // the page sets it as text

    await admin('comments/[id]', 'PUT', waiting.id, { approved: false });
    assert.deepEqual((await talk('GET')).data.comments, []);
    assert.equal((await admin('comments/[id]', 'DELETE', waiting.id)).status, 200);
    assert.equal((await admin('comments/[id]', 'DELETE', waiting.id)).status, 404);
  });

  it('refuses empty, oversized and automatic ones, and stops when too many are waiting', async () => {
    const good = { name: 'Ali', text: 'Hi' };
    for (const body of [null, [], { name: 'Ali' }, { name: ' ', text: 'Hi' }, { name: 'a'.repeat(41), text: 'Hi' }, { name: 'Ali', text: 'a'.repeat(2001) }, { name: {}, text: 1 }]) {
      assert.equal((await talk('POST', body)).status, 400, JSON.stringify(body)?.slice(0, 60));
    }
    assert.equal((await talk('POST', { ...good, text: 'a'.repeat(20_000) })).status, 413);
    assert.equal((await talk('POST', { ...good, website: 'https://spam.example' })).status, 201);
    assert.equal(count('comments'), 0);
    sqlite.exec(`INSERT INTO comments (post_id, name, body) WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i + 1 FROM n WHERE i < 200) SELECT 'p1', 'x', 'x' FROM n`);
    assert.equal((await talk('POST', good)).status, 429);
  });

  it('stay with a post that is deleted and restored', async () => {
    sqlite.exec(`INSERT INTO comments (post_id, name, body, approved) VALUES ('p1', 'Ali', 'Hi', 1)`);
    assert.equal((await admin('posts/[id]', 'DELETE', 'p1' as any)).status, 200);
    assert.equal((await talk('GET')).status, 404);
    const { id } = sqlite.prepare("SELECT id FROM revisions WHERE action = 'delete'").get() as any;
    assert.equal((await admin('history/[id]', 'POST', id)).status, 200);
    assert.equal((await talk('GET')).data.comments.length, 1);
  });
});

describe('the public endpoint', () => {
  it('refuses other sites, other formats, drafts and too many requests', async () => {
    const body = { name: 'Ali', text: 'Hi' };
    assert.equal((await talk('POST', body, { headers: { Origin: 'https://evil.example' } })).status, 403);
    assert.equal((await talk('POST', body, { headers: { 'Content-Type': 'text/plain' } })).status, 415);
    assert.equal((await talk('POST', undefined, { raw: '{' })).status, 400);
    for (const slug of ['draft', 'nothing']) {
      assert.equal((await talk('GET', undefined, { slug })).status, 404);
      assert.equal((await talk('POST', body, { slug })).status, 404);
    }
    const keys: string[] = [];
    runtime.env.COMMENT_LIMIT = { limit: async ({ key }: { key: string }) => { keys.push(key); return { success: false }; } };
    assert.equal((await talk('POST', body, { headers: { 'CF-Connecting-IP': '203.0.113.9' } })).status, 429);
    assert.deepEqual(keys, ['203.0.113.9']);
    assert.equal(count('comments'), 0);
  });

  it('hides a database error and never caches', async () => {
    assert.equal((await talk('GET')).headers.get('cache-control'), 'no-store');
    sqlite.exec('DROP TABLE reactions');
    const broken = await talk('GET');
    assert.equal(broken.status, 500);
    assert.doesNotMatch(JSON.stringify(broken.data), /reactions|SQL/i);
    runtime.env.DB = undefined;
    assert.equal((await talk('GET')).status, 503);
  });

  it('has the same tables in the migration and in schema.sql', () => {
    const tables = (sql: string) => createD1(sql).sqlite.prepare("SELECT name, sql FROM sqlite_master WHERE name LIKE '%comments%' OR name = 'reactions' ORDER BY name").all();
    assert.deepEqual(tables(readFileSync('migrations/0005-talk.sql', 'utf8')), tables(readFileSync('schema.sql', 'utf8')));
  });
});
