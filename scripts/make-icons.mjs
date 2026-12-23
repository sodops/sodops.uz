// Renders the icon files in public/ from public/favicon.svg: node scripts/make-icons.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';

// sharp is Astro's dependency, not ours, so it resolves only from Astro's folder.
const require = createRequire(import.meta.url);
const sharp = createRequire(require.resolve('astro/package.json'))('sharp');

const file = (name) => new URL(`../public/${name}`, import.meta.url);
const svg = readFileSync(file('favicon.svg'), 'utf8');

// The mark sits on an even 32-unit grid, so every edge is a whole pixel at 16, 32, 48, 192 and 512.
const render = (size, viewBox = '0 0 32 32', source = svg) =>
  sharp(Buffer.from(source.replace('viewBox="0 0 32 32"', `width="${size}" height="${size}" viewBox="${viewBox}"`)));
const png = (image) => image.png({ compressionLevel: 9 }).toBuffer();

// Opaque and full bleed: the system cuts the shape. `scale` is pixels per grid unit.
const fullBleed = (size, scale) => {
  const units = size / scale;
  const start = (32 - units) / 2;
  // A square plate: rounded corners would leave a faint seam against the background.
  const square = svg.replace(' rx="7"', '');
  return png(render(size, `${start} ${start} ${units} ${units}`, square).flatten({ background: '#0a1e22' }));
};

const icoSizes = [16, 32, 48];
const images = await Promise.all(icoSizes.map((size) => png(render(size))));
const header = Buffer.alloc(6 + 16 * images.length);
header.writeUInt16LE(1, 2);
header.writeUInt16LE(images.length, 4);
let offset = header.length;
images.forEach((image, i) => {
  const entry = 6 + 16 * i;
  header.writeUInt8(icoSizes[i], entry);
  header.writeUInt8(icoSizes[i], entry + 1);
  header.writeUInt16LE(1, entry + 4);
  header.writeUInt16LE(32, entry + 6);
  header.writeUInt32LE(image.length, entry + 8);
  header.writeUInt32LE(offset, entry + 12);
  offset += image.length;
});
writeFileSync(file('favicon.ico'), Buffer.concat([header, ...images]));

writeFileSync(file('icon-192.png'), await png(render(192)));
writeFileSync(file('icon-512.png'), await png(render(512)));
writeFileSync(file('apple-touch-icon.png'), await fullBleed(180, 5));
// At 12 the mark reaches 178px from the centre, inside the 205px maskable safe circle.
writeFileSync(file('icon-maskable-512.png'), await fullBleed(512, 12));
