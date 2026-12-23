/**
 * Renders public/og/<slug>.png (1200x630) for every open-source project.
 * Run after a project's name or kind changes: node_modules/.bin/tsx scripts/make-og.ts
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { chromium } from '@playwright/test';
import { OPEN_SOURCE_PROJECTS, projectPath } from '../src/lib/open-source-projects';

// sharp is Astro's dependency, not ours, so it is resolved from there.
const sharp = createRequire(import.meta.resolve('astro'))('sharp');

const root = new URL('../', import.meta.url);
const font = readFileSync(
  new URL('src/assets/fonts/archivo-latin-wdth-normal.woff2', root)
).toString('base64');

/** Rings along a path. Every pair is [first ring, last ring]; lengths are pixels, angles radians. */
interface Rings {
  count: number;
  x: [number, number];
  y: [number, number];
  /** Radius of the circle on which the ring centres travel, and their angle on it */
  orbit: [number, number];
  angle: [number, number];
  size: [number, number];
  /** Height divided by width */
  flat: [number, number];
  spin: [number, number];
}

const PATTERNS: Record<string, Rings> = {
  // A dial seen from the front
  'AI-Home': {
    count: 30,
    x: [1010, 1010],
    y: [315, 315],
    orbit: [0, 0],
    angle: [0, 0],
    size: [20, 370],
    flat: [1, 1],
    spin: [0, 0],
  },
  // Rosette
  'sodops.uz': {
    count: 44,
    x: [935, 935],
    y: [315, 315],
    orbit: [0, 0],
    angle: [0, 0],
    size: [285, 285],
    flat: [0.34, 0.34],
    spin: [0, 3.07],
  },
  // Tube curling out of the frame
  wallctl: {
    count: 80,
    x: [1000, 1000],
    y: [330, 330],
    orbit: [190, 190],
    angle: [0.4, 5.6],
    size: [40, 210],
    flat: [1, 1],
    spin: [0, 0],
  },
  // Cone of growing circles
  'anki-formatter': {
    count: 26,
    x: [760, 1160],
    y: [500, 90],
    orbit: [0, 0],
    angle: [0, 0],
    size: [22, 330],
    flat: [1, 1],
    spin: [0, 0],
  },
  // Flat ring of squeezed ellipses
  'nix-flake-gnome': {
    count: 72,
    x: [985, 985],
    y: [315, 315],
    orbit: [165, 165],
    angle: [0, 6.2],
    size: [130, 130],
    flat: [0.4, 0.4],
    spin: [0, 18.6],
  },
  // Loudspeaker horn
  nm2vbot: {
    count: 40,
    x: [700, 1130],
    y: [315, 315],
    orbit: [0, 0],
    angle: [0, 0],
    size: [24, 290],
    flat: [0.3, 0.3],
    spin: [1.57, 1.57],
  },
  // Twisted sheet
  wpe: {
    count: 56,
    x: [800, 1130],
    y: [560, 60],
    orbit: [0, 0],
    angle: [0, 0],
    size: [300, 300],
    flat: [0.12, 0.5],
    spin: [0.2, 2.6],
  },
  // Fan
  talim: {
    count: 44,
    x: [1010, 1010],
    y: [640, 640],
    orbit: [250, 250],
    angle: [3.3, 6.1],
    size: [250, 250],
    flat: [0.16, 0.16],
    spin: [3.3, 6.1],
  },
};

// tsx wraps named functions in __name(), which the page does not have.
const template = `<!doctype html><style>
@font-face { font-family: Archivo; src: url(data:font/woff2;base64,${font}); font-weight: 100 900; font-stretch: 62% 125%; }
* { margin: 0; box-sizing: border-box; }
body { width: 1200px; height: 630px; overflow: hidden; background: #0e2a30; color: #edf2ea; font-family: Archivo; }
canvas { position: absolute; inset: 0; }
main { position: absolute; left: 72px; top: 64px; bottom: 64px; width: 560px; display: flex; flex-direction: column; }
h1 { font-weight: 720; font-stretch: 116%; letter-spacing: -.03em; line-height: .97; }
#kind { margin-top: auto; font-size: 38px; line-height: 1.2; font-weight: 600; text-wrap: balance; }
#site { margin-top: 20px; font-size: 30px; font-weight: 600; color: #ffd23d; }
</style><script>var __name = (f) => f</script><canvas width=1200 height=630></canvas><main><h1></h1><p id=kind></p><p id=site>sodops.uz</p></main>`;

mkdirSync(new URL('public/og/', root), { recursive: true });
const browser = await chromium.launch();
try {
  const page = await browser.newPage({ viewport: { width: 1200, height: 630 } });
  for (const project of OPEN_SOURCE_PROJECTS) {
    const rings = PATTERNS[project.repo];
    if (!rings) throw new Error(`${project.repo}: add a line pattern to PATTERNS`);
    await page.setContent(template);
    await page.evaluate(
      async ({ name, kind, rings }) => {
        const h1 = document.querySelector('h1')!;
        const main = document.querySelector('main')!;
        h1.textContent = name;
        document.querySelector('#kind')!.textContent =
          kind[0].toUpperCase() + kind.slice(1);
        await document.fonts.load('720 100px Archivo');
        await document.fonts.ready;

        let px = 132;
        const fits = () => h1.scrollWidth <= main.clientWidth && h1.offsetHeight <= 300;
        do h1.style.fontSize = `${px}px`;
        while (!fits() && (px -= 2) > 60);
        if (!fits() || main.scrollHeight > main.clientHeight)
          throw new Error(`${name}: text does not fit`);

        const c = document.querySelector('canvas')!.getContext('2d')!;
        const colours = [
          [36, 100, 110],
          [62, 146, 154],
          [240, 196, 60],
        ];
        c.lineWidth = 2;
        for (let i = 0; i < rings.count; i++) {
          const p = i / (rings.count - 1);
          const at = ([from, to]: [number, number]) => from + (to - from) * p;
          const half = p < 0.5 ? 0 : 1;
          const rgb = colours[half].map((v, k) =>
            Math.round(v + (colours[half + 1][k] - v) * (p * 2 - half))
          );
          c.strokeStyle = `rgb(${rgb.join()})`;
          c.beginPath();
          c.ellipse(
            at(rings.x) + Math.cos(at(rings.angle)) * at(rings.orbit),
            at(rings.y) + Math.sin(at(rings.angle)) * at(rings.orbit),
            at(rings.size),
            at(rings.size) * at(rings.flat),
            at(rings.spin),
            0,
            Math.PI * 2
          );
          c.stroke();
        }
      },
      { name: project.name, kind: project.kind, rings }
    );
    const png = await sharp(await page.screenshot())
      .png({ palette: true, colours: 64, dither: 0, effort: 10 })
      .toBuffer();
    const file = `public/og/${projectPath(project).split('/').pop()}.png`;
    writeFileSync(new URL(file, root), png);
    console.log(`${file} ${Math.round(png.length / 1024)} KB`);
  }
} finally {
  await browser.close();
}
