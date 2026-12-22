import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { savePost, importPosts, deletePost, getPublishedPosts, readOrFallback } from './db';

interface Statement {
  sql: string;
  params: unknown[];
  bind(...params: unknown[]): Statement;
}
function mockD1(fail = false) {
  const batches: Statement[][] = [];
  let reads = 0;
  const db = {
    prepare(sql: string): Statement & { first(): Promise<unknown> } {
      return {
        sql,
        params: [],
        bind(...params: unknown[]) { this.params = params; return this; },
        async first() { reads++; return { id: 'p1', tags_str: 'devops' }; },
      };
    },
    async batch(statements: Statement[]) {
      batches.push(statements);
      if (fail) throw new Error('D1 batch rolled back');
      return statements.map((statement) => ({ meta: { changes: statement.sql.startsWith('DELETE FROM posts') ? 1 : 0 } }));
    },
  };
  return { db: db as unknown as Parameters<typeof savePost>[0], batches, get reads() { return reads; } };
}

describe('D1 transactional post writes', () => {
  const post = { id: 'p1', title: 'Hello', slug: 'hello', content: 'Content', tags: ['devops', 'cloud'] };

  it('saves post and all tag mutations in one batch', async () => {
    const mock = mockD1();
    await savePost(mock.db, post);
    assert.equal(mock.batches.length, 1);
    assert.equal(mock.batches[0].length, 6);
    assert.match(mock.batches[0][0].sql, /INSERT INTO posts/);
    assert.equal(mock.reads, 1);
  });

  it('stops after batch failure without reporting success', async () => {
    const mock = mockD1(true);
    await assert.rejects(savePost(mock.db, post), /rolled back/);
    assert.equal(mock.batches.length, 1);
    assert.equal(mock.reads, 0);
  });

  it('builds whole multi-post import before one database batch', async () => {
    const mock = mockD1();
    const count = await importPosts(mock.db, [post, { ...post, id: 'p2', slug: 'world', tags: [] }]);
    assert.equal(count, 2);
    assert.equal(mock.batches.length, 1);
    assert.equal(mock.batches[0].filter((s) => s.sql.includes('INSERT INTO posts')).length, 2);
    assert.equal(mock.reads, 0);
  });

  it('never writes a partially prepared import', async () => {
    const mock = mockD1();
    await assert.rejects(importPosts(mock.db, [
      post, { ...post, id: 'p2', tags: [null as unknown as string] },
    ]));
    assert.equal(mock.batches.length, 0);
  });

  it('does not report success if the whole import batch fails', async () => {
    const mock = mockD1(true);
    await assert.rejects(importPosts(mock.db, [post, { ...post, id: 'p2', slug: 'two' }]), /rolled back/);
    assert.equal(mock.batches.length, 1);
  });

  it('deletes tag associations and post in one batch', async () => {
    const mock = mockD1();
    assert.equal(await deletePost(mock.db, 'p1'), true);
    assert.equal(mock.batches.length, 1);
    assert.equal(mock.batches[0].length, 2);
  });
});

describe('Post writes against the real schema', () => {
  function sqliteD1() {
    const sqlite = new DatabaseSync(':memory:');
    sqlite.exec(readFileSync(new URL('../../schema.sql', import.meta.url), 'utf8'));
    const prepare = (sql: string) => {
      let params: any[] = [];
      return {
        bind(...values: any[]) { params = values; return this; },
        async first() { return sqlite.prepare(sql).get(...params) ?? null; },
        all: async () => ({ results: sqlite.prepare(sql).all(...params) }),
        run: () => ({ meta: { changes: sqlite.prepare(sql).run(...params).changes } }),
      };
    };
    const db = { prepare, async batch(statements: any[]) { return statements.map((s) => s.run()); } };
    return { sqlite, db: db as unknown as Parameters<typeof savePost>[0] };
  }

  it('sets published_at when a draft is first published, then keeps it', async () => {
    const { db } = sqliteD1();
    const post = { id: 'p1', title: 'T', slug: 't', content: 'c' };
    assert.equal((await savePost(db, { ...post, published: false })).published_at, '');
    const first = (await savePost(db, { ...post, published: true })).published_at;
    assert.ok(first);
    const again = await savePost(db, { ...post, published: true, published_at: '2030-01-01T00:00:00.000Z' });
    assert.equal(again.published_at, first);
  });

  it('a removed post does not come back from the bundled copy', async () => {
    const { db } = sqliteD1();
    const post = { id: 'p1', title: 'T', slug: 't', content: 'c' };
    const slugs = async (from: typeof db | undefined) =>
      (await readOrFallback(from, getPublishedPosts, async () => [{ slug: 'bundled' } as any])).map((p) => p.slug);

    await savePost(db, { ...post, published: true });
    assert.deepEqual(await slugs(db), ['t']);
    await savePost(db, { ...post, published: false });
    assert.deepEqual(await slugs(db), []);
    await savePost(db, { ...post, published: true });
    await deletePost(db, 'p1');
    assert.deepEqual(await slugs(db), []);

    const broken = { prepare() { throw new Error('D1 is down'); } } as unknown as typeof db;
    assert.deepEqual(await slugs(broken), ['bundled']);
    assert.deepEqual(await slugs(undefined), ['bundled']);
  });

  it('keeps non-Latin tags apart and reuses a tag stored under another id', async () => {
    const { db, sqlite } = sqliteD1();
    sqlite.exec("INSERT INTO tags (id, name, slug) VALUES ('tag_______', 'Линукс', '------')");
    const saved = await savePost(db, {
      id: 'p1', title: 'T', slug: 't', content: 'c', tags: ['Линукс', 'Докер', 'Сервер'],
    });
    assert.deepEqual(saved.tags.sort(), ['Докер', 'Линукс', 'Сервер']);
  });
});
