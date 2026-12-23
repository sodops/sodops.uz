import { it } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { seasonFavicon } from './season';

it('gives every month the icon of its season, and the file exists', () => {
  const icons = Array.from({ length: 12 }, (_, month) => seasonFavicon(new Date(Date.UTC(2027, month, 15))));
  const [winter, spring, summer, autumn] = ['', '-spring', '-summer', '-autumn'].map((s) => `/favicon${s}.svg`);
  assert.deepEqual(icons, [winter, winter, spring, spring, spring, summer, summer, summer, autumn, autumn, autumn, winter]);
  for (const icon of icons) assert.ok(existsSync(`public${icon}`), icon);
});
