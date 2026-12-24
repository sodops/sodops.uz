import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  SITE_COPY, isSiteCopyKey, validateSiteCopyInput, MAX_COPY_BYTES,
  getSiteCopy, loadSiteCopy,
} from './site-content';

const stubDb = (overrides: Array<{ key: string; value: string }>) =>
  ({ prepare: () => ({ all: async () => ({ results: overrides }) }) }) as unknown as D1Database;

describe('Visual site content allowlist & text-only persistence', () => {
  it('allows only registered copy slots', () => {
    assert.ok(isSiteCopyKey('home.headline'));
    assert.ok(isSiteCopyKey('uses.cloud.0.name'));
    assert.equal(isSiteCopyKey('admin.password'), false);
    assert.equal(isSiteCopyKey('__proto__'), false);
    assert.equal(isSiteCopyKey('constructor'), false);
  });

  it('rejects blank, wrong-type, oversized and unregistered edits', () => {
    assert.ok(validateSiteCopyInput('home.headline',' '));
    assert.ok(validateSiteCopyInput('home.headline', null));
    assert.ok(validateSiteCopyInput('home.headline','x'.repeat(MAX_COPY_BYTES + 1)));
    assert.ok(validateSiteCopyInput('admin.password','not allowed'));
    assert.ok(validateSiteCopyInput('home.headline','a\0b'));
    assert.equal(validateSiteCopyInput('home.headline','Updated headline'), null);
  });

  it('loads D1 overrides but drops unknown database keys', async () => {
    const db = stubDb([
      { key: 'home.headline', value: 'Hi from D1!' },
      { key: 'admin.password', value: 'leak' },
    ]);
    const overrides = await loadSiteCopy(db);
    assert.deepEqual(overrides, { 'home.headline': 'Hi from D1!' });
    assert.equal(getSiteCopy({siteCopy: overrides} as unknown as App.Locals,'home.headline'), 'Hi from D1!');
    assert.equal(getSiteCopy({} as App.Locals,'home.headline'), SITE_COPY['home.headline']);
  });

  it('treats a missing table as no edits, but reports a failing database', async () => {
    const failing = (message: string) => ({ prepare() { throw new Error(message); } }) as unknown as D1Database;
    assert.deepEqual(await loadSiteCopy(failing('no such table: site_content')), {});
    await assert.rejects(loadSiteCopy(failing('D1 is down')), /down/);
  });
});
