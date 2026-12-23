import { it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { WALLS } from './walls';

const read = (path: string) => readFileSync(path, 'utf8');
const ids = Object.values(WALLS).flat().map(([id]) => id).sort();
const css = read('src/styles/wall.css');
const palettes = Object.fromEntries(
  [...css.matchAll(/\[data-wall='(\w+)'\] \{\n([^}]*)\}/g)].map(([, id, body]) => [
    id,
    Object.fromEntries([...body.matchAll(/--([\w-]+): (#[0-9a-f]{6});/g)].map(([, name, value]) => [name, value])),
  ]),
);
const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const light = (color: number[]) => {
  const [r, g, b] = color.map((v) => v / 255).map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a: number[], b: number[]) => {
  const [hi, lo] = [light(a), light(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};

it('every theme has a palette, a drawing and the same window colour before the first paint', () => {
  assert.deepEqual(Object.keys(palettes).sort(), ids);

  const window = {} as { WALLS: Record<string, unknown> };
  new Function('window', read('public/ws/walls.js'))(window);
  assert.deepEqual([...Object.keys(window.WALLS), 'raster', 'tiles'].sort(), ids);

  const init = read('public/theme-init.js');
  const win = Object.fromEntries([...init.matchAll(/(\w+): '(#[0-9a-f]{6})'/g)].map(([, id, value]) => [id, value]));
  assert.deepEqual(win, Object.fromEntries(ids.map((id) => [id, palettes[id].win])));
  const bright = [...init.match(/LIGHT = \[(.*)\]/)![1].matchAll(/\w+/g)].map(String);
  assert.deepEqual(bright.sort(), WALLS.Light.map(([id]) => id).sort());
});

it('text is readable in every theme, on phones also over the faint wallpaper', () => {
  const bad: string[] = [];
  for (const [id, p] of Object.entries(palettes)) {
    const check = (what: string, text: string, ground: number[]) => {
      const c = contrast(rgb(p[text]), ground);
      if (c < 4.5) bad.push(`${id}: ${text} on ${what} ${c.toFixed(2)}`);
    };
    for (const text of ['ink', 'dim', 'link']) for (const on of ['win', 'raise', 'ground']) check(on, text, rgb(p[on]));
    for (const text of ['ok', 'warn', 'crit', 'str', 'num']) for (const on of ['win', 'raise']) check(on, text, rgb(p[on]));
    check('acc', 'on-acc', rgb(p.acc));
    const opacity = ['tiles', 'nord', 'blueprint'].includes(id) || WALLS.Light.some(([name]) => name === id) ? 0.13 : 0.2; // .wall in wall.css
    for (const tone of ['wall-1', 'wall-2', 'wall-3']) {
      const over = rgb(p.ground).map((v, i) => v + (rgb(p[tone])[i] - v) * opacity);
      for (const text of ['ink', 'link']) check(`${tone} (phone)`, text, over);
    }
  }
  assert.deepEqual(bad, []);
});
