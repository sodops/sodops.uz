import { before, beforeEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';

const stored = new Map<string, string>();
// Object.keys() of a real localStorage gives the stored keys, so the double is a proxy over the map.
const storage = new Proxy({
  getItem: (key: string) => stored.get(key) ?? null,
  setItem: (key: string, value: string) => void stored.set(key, value),
  removeItem: (key: string) => void stored.delete(key),
}, { ownKeys: () => [...stored.keys()], getOwnPropertyDescriptor: () => ({ enumerable: true, configurable: true }) });

type Answer = { status?: number; body?: unknown };
let answer: (method: string, path: string, body: any) => Answer | Promise<Answer>;
let store: typeof import('../admin/store');

const post = { id: 'p1', title: 'Old', slug: 'old', content: 'Text', excerpt: '', tags: ['a'], published: 1, published_at: '2026-01-02T09:30:00.000Z', updated_at: 'v1' };
const project = { id: 'j1', name: 'Site', description: 'About', url: 'https://sodops.uz', status: 'active', check_type: 'http' };
const lists = (path: string): Answer => ({
  body: path === 'posts' ? { posts: [{ ...post, content: undefined }] }
    : path === 'content' ? { defaults: { 'home.about': 'Default' }, overrides: {} }
      : path === 'projects' ? { projects: [project] } : { post },
});

before(async () => {
  Object.assign(globalThis, {
    localStorage: storage,
    fetch: async (url: string, init: RequestInit) => {
      const { status = 200, body = {} } = await answer(init.method!, url.replace('/admin/api/', ''), init.body && JSON.parse(String(init.body)));
      return { ok: status < 400, status, type: 'basic', json: async () => body };
    },
  });
  store = await import('../admin/store');
});
beforeEach(async () => {
  stored.clear();
  answer = (_method, path) => lists(path);
  await store.load();
});

describe('admin panel: saving', () => {
  it('keeps what was typed while a save was under way', async () => {
    const item = store.find('text', 'home.about')!;
    store.edit(item, 'value', 'First');
    answer = (_method, _path, body) => {
      store.edit(item, 'value', 'First and more');
      return { body: { value: body.value, purged: true } };
    };
    await store.save(item);
    assert.equal(item.state, 'dirty');
    assert.equal(item.fields.value, 'First');
    assert.deepEqual(item.draft, { value: 'First and more' });
    assert.equal(item.base, 'First');
  });

  it('keeps the text and its base version after a conflict, an expired session and a reload', async () => {
    let item = store.find('post', 'p1')!;
    await store.open(item);
    store.edit(item, 'content', 'Mine');
    for (const [status, state] of [[412, 'conflict'], [401, 'signedout'], [500, 'error']] as const) {
      answer = () => ({ status });
      await store.save(item);
      assert.equal(item.state, state);
      assert.equal(item.draft?.content, 'Mine');
    }
    answer = (_method, path) => (path === 'posts/p1' ? { body: { post: { ...post, updated_at: 'v2' } } } : lists(path));
    await store.load();
    item = store.find('post', 'p1')!;
    await store.open(item);
    let sent: any;
    answer = (_method, _path, body) => { sent = body; return { status: 412 }; };
    await store.save(item);
    assert.equal(sent.expected_updated_at, 'v1');
    assert.equal(sent.published_at, undefined, 'an untouched date must not lose its time');
  });

  it('gives a new post its address and its real id, and leaves no draft behind', async () => {
    const item = store.create('post');
    store.edit(item, 'title', 'O‘zbekcha sarlavha');
    assert.equal(store.get(item, 'slug'), 'ozbekcha-sarlavha');
    store.edit(item, 'slug', 'mine');
    store.edit(item, 'title', 'Other');
    assert.equal(store.get(item, 'slug'), 'mine');
    answer = (method, _path, body) => ({ status: 201, body: { post: { ...post, ...body, id: `${method}-id` }, purged: false } });
    await store.save(item);
    assert.deepEqual([item.id, item.isNew, item.state, item.stale, stored.size], ['POST-id', false, 'saved', true, 0]);
  });

  it('sends only the changed fields of a project', async () => {
    const item = store.find('project', 'j1')!;
    store.edit(item, 'description', 'New');
    let sent: unknown;
    answer = (_method, _path, body) => { sent = body; return { body: { project: { ...project, ...body } } }; };
    await store.save(item);
    assert.deepEqual(sent, { description: 'New' });
  });
});
