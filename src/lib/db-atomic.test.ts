import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createPost, deletePost, getPublishedPosts, importPosts, readOrFallback, updatePost } from './db';
import { createD1 } from './testing-d1';

const post = { id: 'p1', title: 'T', slug: 't', content: 'c', published: true };

describe('Post writes', () => {
  it('rolls the whole import back when one post fails', async () => {
    const { db, sqlite } = createD1();
    await assert.rejects(importPosts(db, [post, { ...post, id: 'p2' }], false, 'me'), /UNIQUE/);
    assert.equal(sqlite.prepare('SELECT COUNT(*) AS n FROM posts').get()!.n, 0);
  });

  it('a removed post does not come back from the bundled copy', async () => {
    const { db } = createD1();
    const slugs = async (from: typeof db | undefined) =>
      (await readOrFallback(from, getPublishedPosts, async () => [{ slug: 'bundled' } as any])).map((p) => p.slug);

    const saved = await createPost(db, post);
    assert.deepEqual(await slugs(db), ['t']);
    await updatePost(db, 'p1', saved.updated_at, { ...post, published: false }, 'me');
    assert.deepEqual(await slugs(db), []);
    await deletePost(db, 'p1', 'me');
    assert.deepEqual(await slugs(db), []);

    const broken = { prepare() { throw new Error('D1 is down'); } } as unknown as typeof db;
    assert.deepEqual(await slugs(broken), ['bundled']);
    assert.deepEqual(await slugs(undefined), ['bundled']);
  });

  it('keeps non-Latin tags apart and reuses a tag stored under another id', async () => {
    const { db, sqlite } = createD1();
    sqlite.exec("INSERT INTO tags (id, name, slug) VALUES ('tag_______', 'Линукс', '------')");
    const saved = await createPost(db, { ...post, tags: ['Линукс', 'Докер', 'Сервер'] });
    assert.deepEqual(saved.tags.sort(), ['Докер', 'Линукс', 'Сервер']);
  });
});
