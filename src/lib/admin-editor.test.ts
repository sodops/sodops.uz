import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const DRAFT = 'sodops_admin_draft';
const settle = () => new Promise((resolve) => setImmediate(resolve));

/** Runs public/admin.js against a minimal fake DOM. */
function openDashboard(respond: (url: string, init?: any) => { status: number; body: unknown }, confirmAnswer = true) {
  const makeElement = () => {
    const listeners: Record<string, (event: any) => unknown> = {};
    const classes = new Set<string>();
    return {
      value: '', textContent: '', className: '', innerHTML: '', checked: false, disabled: false,
      dataset: {} as Record<string, string>,
      classList: { add: (c: string) => classes.add(c), remove: (c: string) => classes.delete(c) },
      addEventListener: (type: string, fn: (event: any) => unknown) => { listeners[type] = fn; },
      fire: (type: string) => listeners[type]({ preventDefault() {} }),
    };
  };
  const elements = new Map<string, ReturnType<typeof makeElement>>();
  const el = (id: string) => elements.get(id) ?? elements.set(id, makeElement()).get(id)!;
  const editBtn = makeElement();
  editBtn.dataset.id = 'p1';
  const storage = new Map<string, string>();
  const timers = new Map<number, { fn: () => void; delay: number }>();
  const requests: Array<{ url: string; init?: any }> = [];
  let timerId = 0;
  vm.runInNewContext(readFileSync('public/admin.js', 'utf8'), {
    document: {
      getElementById: el,
      querySelectorAll: (selector: string) => (selector === '.edit-post-btn' ? [editBtn] : []),
    },
    window: { addEventListener() {}, location: { search: '', reload() {} } },
    localStorage: {
      getItem: (k: string) => storage.get(k) ?? null,
      setItem: (k: string, v: string) => storage.set(k, v),
      removeItem: (k: string) => storage.delete(k),
    },
    setTimeout: (fn: () => void, delay: number) => { timers.set(++timerId, { fn, delay }); return timerId; },
    clearTimeout: (id: number) => timers.delete(id),
    confirm: () => confirmAnswer,
    fetch: async (url: string, init?: any) => {
      requests.push({ url, init });
      const { status, body } = respond(url, init);
      return { ok: status < 400, status, json: async () => body };
    },
    TextEncoder, URLSearchParams, FormData,
  });
  const runAutosave = () => timers.forEach((timer) => { if (timer.delay === 800) timer.fn(); });
  return { el, editBtn, storage, requests, runAutosave };
}

const loaded = {
  id: 'p1', title: 'Post', slug: 'post', content: 'Original', excerpt: '', tags: ['a', 'b'],
  published: 1, updated_at: '2026-12-01T00:00:00.000Z',
};

describe('Admin editor data safety', () => {
  it('does not open an empty editor when the post fails to load', async () => {
    const ui = openDashboard(() => ({ status: 503, body: {} }));
    ui.editBtn.fire('click');
    await settle();
    assert.equal(ui.el('post-id').value, '');
    assert.match(ui.el('admin-alert').textContent, /Could not load the post/);
  });

  it('sends the loaded version and keeps the new-post draft when an existing post is saved', async () => {
    const ui = openDashboard(() => ({ status: 200, body: { post: loaded } }));
    ui.storage.set(DRAFT, '{"title":"Unfinished"}');
    ui.editBtn.fire('click');
    await settle();
    assert.equal(ui.el('post-content').value, 'Original');
    assert.equal(ui.el('post-tags').value, 'a, b');
    assert.equal(ui.el('post-published').checked, true);
    ui.el('post-form').fire('submit');
    await settle();
    const put = ui.requests.at(-1)!;
    assert.equal(put.init.method, 'PUT');
    assert.equal(JSON.parse(put.init.body).expected_updated_at, loaded.updated_at);
    assert.ok(ui.storage.has(DRAFT));
  });

  it('does not bring a draft back after the new post is saved', async () => {
    const ui = openDashboard(() => ({ status: 201, body: { post: loaded } }));
    ui.el('new-post-btn').fire('click');
    ui.el('post-content').value = 'New text';
    ui.el('post-content').fire('input');
    ui.el('post-form').fire('submit');
    await settle();
    ui.runAutosave();
    assert.equal(ui.storage.has(DRAFT), false);
  });

  it('asks before "New Post" discards unsaved edits', async () => {
    const ui = openDashboard(() => ({ status: 200, body: { post: loaded } }), false);
    ui.editBtn.fire('click');
    await settle();
    ui.el('post-content').value = 'Edited';
    ui.el('post-content').fire('input');
    ui.el('new-post-btn').fire('click');
    assert.equal(ui.el('post-content').value, 'Edited');
    assert.equal(ui.el('post-id').value, 'p1');
  });
});
