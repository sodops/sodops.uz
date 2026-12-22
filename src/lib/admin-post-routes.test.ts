import { beforeEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { DatabaseSync } from 'node:sqlite';

// Run the real route handlers against a real SQLite database behind a minimal D1 shim.
const runtime = { env: {} as Record<string, unknown>, cache: { purge: async (_: unknown) => {} } };
(globalThis as any).__workersStub = runtime;
registerHooks({
  resolve(specifier, context, next) {
    if (specifier !== 'cloudflare:workers') return next(specifier, context);
    const source = 'export const { env, cache } = globalThis.__workersStub;';
    return { url: `data:text/javascript,${encodeURIComponent(source)}`, shortCircuit: true };
  },
});

function createD1(sqlite: DatabaseSync) {
  const prepare = (sql: string, params: any[] = []): any => ({
    bind: (...values: any[]) => prepare(sql, values),
    first: async () => sqlite.prepare(sql).get(...params) ?? null,
    all: async () => ({ results: sqlite.prepare(sql).all(...params) }),
    exec: () => ({ meta: { changes: Number(sqlite.prepare(sql).run(...params).changes) } }),
  });
  return {
    prepare,
    async batch(statements: any[]) {
      sqlite.exec('BEGIN');
      try {
        const results = statements.map((statement) => statement.exec());
        sqlite.exec('COMMIT');
        return results;
      } catch (error) {
        sqlite.exec('ROLLBACK');
        throw error;
      }
    },
  };
}

async function call(route: string, method: string, body?: unknown, id?: string) {
  const handlers = await import(`../pages/api/admin/${route}.ts`);
  const response: Response = await handlers[method]({
    params: { id },
    locals: { auth: { authenticated: true, email: 'admin@example.com' } },
    request: new Request('https://sodops.uz/admin/api/posts', {
      method,
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    }),
  });
  return { status: response.status, data: (await response.json()) as any };
}

describe('Admin post routes', () => {
  const post = { title: 'First', slug: 'first', content: 'Hello', tags: ['devops'], published: 1 };
  let sqlite: DatabaseSync;
  beforeEach(() => {
    sqlite = new DatabaseSync(':memory:');
    sqlite.exec(readFileSync('schema.sql', 'utf8'));
    runtime.env.DB = createD1(sqlite);
  });

  it('keeps the cover image when the editor saves without that field', async () => {
    const created = await call('posts', 'POST', { ...post, cover_image: '/images/posts/a.png' });
    assert.equal(created.status, 201);
    const saved = await call('posts/[id]', 'PUT', { ...post, title: 'Edited' }, created.data.post.id);
    assert.equal(saved.status, 200);
    assert.equal(saved.data.post.title, 'Edited');
    assert.equal(saved.data.post.cover_image, '/images/posts/a.png');
  });

  it('rejects a save based on a stale copy, and a save of a deleted post', async () => {
    const { id, updated_at } = (await call('posts', 'POST', post)).data.post;
    sqlite.prepare("UPDATE posts SET content = 'Other tab', updated_at = '2030-01-01' WHERE id = ?").run(id);
    const stale = await call('posts/[id]', 'PUT', { ...post, expected_updated_at: updated_at }, id);
    assert.equal(stale.status, 409);
    assert.equal(sqlite.prepare('SELECT content FROM posts').get()!.content, 'Other tab');
    const fresh = await call('posts/[id]', 'PUT', { ...post, expected_updated_at: '2030-01-01' }, id);
    assert.equal(fresh.status, 200);
    assert.equal((await call('posts/[id]', 'PUT', post, 'gone')).status, 404);
  });

  it('reports a slug collision as 409 without touching the other post', async () => {
    await call('posts', 'POST', post);
    const second = await call('posts', 'POST', { ...post, title: 'Second' });
    assert.equal(second.status, 409);
    assert.match(second.data.error, /slug/);
    assert.equal(sqlite.prepare('SELECT COUNT(*) AS n FROM posts').get()!.n, 1);
  });

  it('rejects input that would break public pages', async () => {
    for (const bad of [
      { published_at: 'not a date' }, { slug: '!!!' }, { title: '   ' }, { title: 5 }, { tags: 'devops' },
    ]) {
      assert.equal((await call('posts', 'POST', { ...post, ...bad })).status, 400, JSON.stringify(bad));
    }
    const imported = await call('import', 'POST', { posts: [{ ...post, published_at: 'not a date' }] });
    assert.equal(imported.status, 400);
    assert.equal(sqlite.prepare('SELECT COUNT(*) AS n FROM posts').get()!.n, 0);
  });

  it('restores its own export, including NULL columns', async () => {
    sqlite.exec("INSERT INTO posts (id, slug, title, content) VALUES ('p1', 'raw', 'Raw', 'Text')");
    const backup = (await call('export', 'GET')).data;
    assert.equal(backup.posts[0].cover_image, null);
    const restored = await call('import', 'POST', backup);
    assert.deepEqual(restored, { status: 200, data: { success: true, count: 1 } });
  });
});

it('has an Access-covered /admin/api alias for every endpoint the browser calls', () => {
  const scripts = ['public/admin.js', 'public/content-editor.js'].map((f) => readFileSync(f, 'utf8')).join('\n');
  assert.doesNotMatch(scripts, /\/api\/admin\//);
  for (const file of ['posts', 'posts/[id]', 'upload', 'import', 'export', 'content', 'projects/[id]']) {
    assert.ok(existsSync(`src/pages/admin/api/${file}.ts`), file);
  }
});
