// Draws the landscape of the home page: an eroded height map, seen by moonlight and at dawn, cut into depth layers.
// Run: node scripts/render-scene.mjs [width]   (writes src/assets/scene/*.webp). The moon is older: git show a070e48:scripts/render-scene.mjs
import { createRequire } from 'node:module';
import fs from 'node:fs';
const sharp = createRequire(createRequire(import.meta.url).resolve('astro'))('sharp');
const W = Number(process.argv[2] || 2400), HH = Math.round(W * 0.5), SS = 1; // horizontal samples per pixel come from the final downscale
const OUT = 'src/assets/scene'; fs.mkdirSync(OUT, { recursive: true });

// --- seeded noise
let seed = 31337; const rnd = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
const P = Float32Array.from({ length: 65536 }, rnd);
const g = (x, y) => P[((x & 255) << 8) | (y & 255)];
const n = (x, y) => { const i = Math.floor(x), j = Math.floor(y); let u = x - i, v = y - j; u = u * u * u * (u * (u * 6 - 15) + 10); v = v * v * v * (v * (v * 6 - 15) + 10);
  const a = g(i, j), c = g(i + 1, j), d = g(i, j + 1), e = g(i + 1, j + 1); return a + (c - a) * u + (d - a) * v + (a - c - d + e) * u * v; };
const fbm = (x, y, o) => { let r = 0, a = 0.5; for (let i = 0; i < o; i++) { r += a * n(x, y); a *= 0.5; const t = x * 1.6 - y * 1.2; y = x * 1.2 + y * 1.6; x = t + 17.3; } return r; };

// --- height map: x across, y away from the camera
const N = 1400, H = new Float32Array(N * N), S = (t) => { t = Math.min(1, Math.max(0, t)); return t * t * (3 - 2 * t); };
for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
  let u = x / 215, v = y / 215; const wx = fbm(u * 0.8 + 5, v * 0.8, 4), wy = fbm(u * 0.8, v * 0.8 + 9, 4); u += wx * 1.1; v += wy * 1.1;
  let r = 0, a = 0.62, w = 1; for (let o = 0; o < 6; o++) { let q = 1 - Math.abs(n(u, v) * 2 - 1); q *= q; r += a * q * w; w = Math.min(1, q * 1.5); a *= 0.45; const t = u * 1.6 - v * 1.2; v = u * 1.2 + v * 1.6; u = t + 11.7; }
  H[y * N + x] = Math.pow(r, 1.3) * 118;
}
// droplet erosion: water carves the valleys and drops scree below them
const at = (x, y) => H[y * N + x];
for (let d = 0; d < 420000; d++) {
  let x = 1 + rnd() * (N - 3), y = 1 + rnd() * (N - 3), dx = 0, dy = 0, sp = 1, wa = 1, sed = 0;
  for (let k = 0; k < 48; k++) {
    const i = x | 0, j = y | 0, u = x - i, v = y - j, o = j * N + i;
    const gx = (H[o + 1] - H[o]) * (1 - v) + (H[o + N + 1] - H[o + N]) * v, gy = (H[o + N] - H[o]) * (1 - u) + (H[o + N + 1] - H[o + 1]) * u;
    const h = H[o] * (1 - u) * (1 - v) + H[o + 1] * u * (1 - v) + H[o + N] * (1 - u) * v + H[o + N + 1] * u * v;
    dx = dx * 0.08 - gx * 0.92; dy = dy * 0.08 - gy * 0.92; const l = Math.hypot(dx, dy); if (l < 1e-5) break; dx /= l; dy /= l;
    const nx = x + dx, ny = y + dy; if (nx < 1 || ny < 1 || nx > N - 3 || ny > N - 3) break;
    const a = nx | 0, b = ny | 0, s = nx - a, t = ny - b, q = b * N + a;
    const h2 = H[q] * (1 - s) * (1 - t) + H[q + 1] * s * (1 - t) + H[q + N] * (1 - s) * t + H[q + N + 1] * s * t, dh = h2 - h;
    const cap = Math.max(-dh, 0.02) * sp * wa * 5;
    let c; if (sed > cap || dh > 0) { c = dh > 0 ? Math.min(dh, sed) : (sed - cap) * 0.12; sed -= c; } else { c = -Math.min((cap - sed) * 0.22, -dh); sed -= c; }
    H[o] += c * (1 - u) * (1 - v); H[o + 1] += c * u * (1 - v); H[o + N] += c * (1 - u) * v; H[o + N + 1] += c * u * v;
    sp = Math.sqrt(Math.max(0, sp * sp - dh * 1.2)); wa *= 0.985; x = nx; y = ny;
  }
}
for (let p = 0; p < 2; p++) { const C = H.slice(); for (let y = 1; y < N - 1; y++) for (let x = 1; x < N - 1; x++) { const o = y * N + x; H[o] = C[o] * 0.5 + (C[o - 1] + C[o + 1] + C[o - N] + C[o + N]) * 0.125; } }
const blur = (src, r) => { const t = new Float32Array(N * N), d = new Float32Array(N * N); for (let y = 0; y < N; y++) { let s = 0; for (let x = -r; x < N; x++) { s += src[y * N + Math.min(N - 1, x + r)]; if (x - r - 1 >= 0) s -= src[y * N + x - r - 1]; if (x >= 0) t[y * N + x] = s / (Math.min(x, r) + r + 1); } }
  for (let x = 0; x < N; x++) { let s = 0; for (let y = -r; y < N; y++) { s += t[Math.min(N - 1, y + r) * N + x]; if (y - r - 1 >= 0) s -= t[(y - r - 1) * N + x]; if (y >= 0) d[y * N + x] = s / (Math.min(y, r) + r + 1); } } return d; };
const B = blur(H, 14); // hollows are darker than ridges

// --- light: night (moon right, high, slightly behind) and dawn (low sun, left)
const looks = {
  night: { L: [0.66, 0.5, 0.34], lit: [196, 214, 238], amb: [34, 52, 84], rock: 0.17, fog: [58, 84, 121], gain: 1.12 },
  dawn: { L: [-0.74, 0.26, 0.3], lit: [255, 226, 212], amb: [92, 122, 164], rock: 0.24, fog: [168, 190, 214], gain: 1.05 },
};
const smp = (A, x, y) => { x = Math.min(N - 2.01, Math.max(1, x)); y = Math.min(N - 2.01, Math.max(1, y)); const i = x | 0, j = y | 0, u = x - i, v = y - j, o = j * N + i; return A[o] * (1 - u) * (1 - v) + A[o + 1] * u * (1 - v) + A[o + N] * (1 - u) * v + A[o + N + 1] * u * v; };
function shade(look) {
  const { L } = look, C = new Float32Array(N * N * 3), sl = Math.hypot(L[0], L[2]), sx = L[0] / sl, sy = L[2] / sl, rise = L[1] / sl;
  for (let y = 1; y < N - 1; y++) for (let x = 1; x < N - 1; x++) {
    const o = y * N + x, h = H[o]; let nx = H[o - 1] - H[o + 1], nz = H[o - N] - H[o + N], ny = 2; const l = Math.hypot(nx, ny, nz); nx /= l; ny /= l; nz /= l;
    let sh = 1; for (let s = 2, k = 0; k < 22 && sh > 0; k++, s *= 1.22) { const q = smp(H, x + sx * s, y + sy * s) - h - rise * s; if (q > 0) sh = Math.min(sh, Math.max(0, 1 - q / (0.14 * s))); }
    const dif = Math.max(0, nx * L[0] + ny * L[1] + nz * L[2]) * sh, ao = Math.min(1.15, Math.max(0.35, 0.78 + (h - B[o]) * 0.022));
    const snow = S((ny - 0.5 + (fbm(x / 9, y / 9, 3) - 0.45) * 0.3) * 4.2) * S((h - 8) / 26), al = look.rock + (0.95 - look.rock) * snow;
    for (let c = 0; c < 3; c++) C[o * 3 + c] = al * (look.lit[c] * dif * 1.35 + look.amb[c] * ao * (0.55 + 0.45 * ny)) * look.gain;
  }
  return C;
}
// --- camera
const cam = { x: 700, h: 104, f: 0.98 }, hor = 0.5;
function layer(C, look, z0, z1, o = {}) {
  const buf = new Float32Array(W).fill(HH), px = Buffer.alloc(W * HH * 4);
  for (let z = z0; z < z1; z *= 1.0009) {
    const env = S((z - 60) / 240), fall = o.lift ?? 0;
    for (let x = 0; x < W; x++) {
      const wx = cam.x + (x / W - 0.5) * z * (1 / cam.f) * 1.0, h0 = smp(H, wx, z) + (fbm(wx * 0.33, z * 0.33, 4) - 0.47) * 5 * S((620 - z) / 300);
      const valley = 1 - 0.72 * Math.exp(-Math.pow((x / W - 0.56) * z / 120, 2)) * S((520 - z) / 300);
      const h = h0 * (0.5 + 0.55 * env + 0.5 * S((z - 700) / 600)) * valley + fall;
      const y = hor * HH + ((cam.h - h) / z) * cam.f * W * 1.0; if (y >= buf[x]) continue;
      const f = Math.min(0.94, 1 - Math.exp(-Math.pow(z / 1000, 1.5)) + S((26 - h) / 40) * S(z / 500) * 0.55), y0 = Math.max(0, Math.floor(y)), y1 = Math.min(HH, Math.ceil(buf[x]));
      const r = smp3(C, wx, z), gr = 1 + (fbm(wx * 0.9, z * 0.9, 4) - 0.47) * 0.75 * S((700 - z) / 500); r[0] *= gr; r[1] *= gr; r[2] *= gr;
      for (let yy = y0; yy < y1; yy++) { const q = (yy * W + x) * 4, a = yy === y0 ? 1 - (y - y0) : 1; if (px[q + 3] === 255) continue; for (let c = 0; c < 3; c++) px[q + c] = Math.min(255, r[c] + (look.fog[c] - r[c]) * f); px[q + 3] = 255 * a; }
      buf[x] = y;
    }
  }
  for (let x = 0; x < W; x++) for (let yy = Math.max(1, Math.floor(buf[x])), k = 0; yy < HH; yy++, k++) { const q = (yy * W + x) * 4; if (px[q + 3] < 255 && k > 1) { for (let c = 0; c < 3; c++) px[q + c] = px[q - W * 4 + c]; px[q + 3] = 255; } }
  return px;
}
const T = [0, 0, 0];
function smp3(A, x, y) { x = Math.min(N - 2.01, Math.max(1, x)); y = Math.min(N - 2.01, Math.max(1, y)); const i = x | 0, j = y | 0, u = x - i, v = y - j, o = (j * N + i) * 3, m = N * 3; for (let c = 0; c < 3; c++) T[c] = A[o + c] * (1 - u) * (1 - v) + A[o + 3 + c] * u * (1 - v) + A[o + m + c] * (1 - u) * v + A[o + m + 3 + c] * u * v; return T; }
const save = (px, name, q = 78) => sharp(px, { raw: { width: W, height: HH, channels: 4 } }).webp({ quality: q, alphaQuality: 90, effort: 5 }).toFile(`${OUT}/${name}.webp`);
const t0 = Date.now();
for (const [name, look] of Object.entries(looks)) {
  const C = shade(look);
  const bands = [[620, 1390], [205, 640], [150, 225]];
  await Promise.all(bands.map(([a, b], i) => save(layer(C, look, a, b), `${name}-${i + 1}`)));
}
console.log('rendered in', Date.now() - t0, 'ms');
