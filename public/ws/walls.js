// The drawings of the wallpapers, one per theme; raster and tiles are in wall.js. draw(context, width, height, seconds,
// [ground, low, mid, high], mix) paints one frame; `every` is the time between frames in ms.
const WALLS = (window.WALLS = {});

(() => {
// yamato: one steel slab, cut a few times. Each cut slides its two sides apart along the blade's path.
WALLS.yamato = { every: 120,
    draw(c, w, h, t, [g, a, b, d], mix) {
    const m = Math.max(h, w * .62), X = w * .82;
    // cuts, top to bottom: height at X, angle, slide along the cut, gap
    const cuts = [[.2, -.62, .2, .010], [.53, -.7, -.3, .016], [.86, -.56, .17, .008]];
    let parts = [{ p: [[w * .57, -h * 2], [w * 1.02, -h * 2], [w * 1.02, h * 3], [w * .57, h * 3]], v: 0 }];
    const edges = [];
    cuts.forEach(([y, ang, slide, gap], i) => {
      const Y = h * .5 + m * (y - .5), ux = Math.cos(ang), uy = Math.sin(ang), side = ([px, py]) => (px - X) * -uy + (py - Y) * ux;
      const move = m * slide * (1 + .12 * Math.sin(t * .13 + i * 2)), open = m * gap;
      // everything below the cut slides, so each plane carries the cuts above it
      const half = (poly, s) => poly.flatMap((p, k) => {
        const q = poly[(k + 1) % poly.length], e = side(p) * s, f = side(q) * s, out = e >= 0 ? [p] : [];
        if (e * f < 0) out.push([p[0] + (q[0] - p[0]) * e / (e - f), p[1] + (q[1] - p[1]) * e / (e - f)]);
        return out;
      });
      parts = parts.flatMap(({ p, v }) => [{ p: half(p, -1), v }, { p: half(p, 1).map(([px, py]) => [px + ux * move - uy * open, py + uy * move + ux * open]), v: i + 1 }]).filter(({ p }) => p.length > 2);
      edges.push([X, Y, ux, uy, open]);
    });
    for (const { p, v } of parts) {
      c.fillStyle = [mix(a, b, .3), b, mix(a, b, .12), mix(a, b, .6)][v];
      c.beginPath(); p.forEach(([x, y]) => c.lineTo(x, y)); c.closePath(); c.fill();
    }
    // the cut itself: a sliver of light, thickest off centre and drawn to a point on the text side
    c.fillStyle = d;
    for (const [x, y, ux, uy, open] of edges) {
      const from = (w * .43 - x) / ux, k = Math.max(open, .8);
      c.beginPath(); c.moveTo(x + ux * from, y + uy * from); c.lineTo(x, y);
      c.lineTo(x + ux * m, y + uy * m); c.lineTo(x - uy * k, y + ux * k); c.fill();
    }
  } };

// cobalt: a poster of flat arcs around one centre; each is about twice as thick as the last.
WALLS.cobalt = { every: 120,
    draw(c, w, h, t, [g, a, b, d]) {
    const R = Math.max(h, w * .62) * .068, X = w * .83, Y = h * .56, q = Math.PI / 8;
    // inner radius, thickness, start and length in eighths of a half turn, ink, drift
    for (const [r, k, s, n, ink, v] of [
      [5.2, 3.4, 5, 5, a, .010], [5.2, 3.4, 12, 3, b, .010], [5.2, 3.4, 1.2, 2.6, d, .010], [3.2, 1.7, 1, 6, b, -.016], [3.2, 1.7, 8, 5, d, -.016],
      [2.15, .85, 4, 7, a, .024], [2.15, .85, 13, 4, b, .024], [1.55, .42, 9, 9, d, -.03], [0, 1.1, 0, 8, b, .02], [0, 1.1, 8, 8, a, .02]]) {
      const o = s * q + Math.sin(t * v * 2) * .5;
      c.fillStyle = ink; c.beginPath(); c.arc(X, Y, R * (r + k), o, o + n * q); c.arc(X, Y, R * r, o + n * q, o, true); c.fill();
    }
  } };

const CX = [0, 1, 1, 0], CY = [0, 0, 1, 1]; // corners of a grid cell, clockwise
let forged, forgedKey;
// The pattern is costly, so it is drawn once per size and only slides afterwards.
function forge(m, W0, H0, scale, [g, a, b, d], mix) {
  const key = [m, W0, H0, scale, g, a, b, d].join();
  if (key === forgedKey) return forged;
  forged = document.createElement('canvas'); forgedKey = key;
  forged.width = Math.ceil(W0 * scale); forged.height = Math.ceil(H0 * scale);
  const c = forged.getContext('2d'); c.scale(scale, scale);
  // height of the forged layers over the blade; every band is the region above one level
  const s = m / 110, cols = Math.ceil(W0 / s), rows = Math.ceil(H0 / s), n = 30, f = [];
  for (let j = 0; j <= rows; j++) for (let i = 0; i <= cols; i++) {
    const x = i * s / m, y = j * s / m, u = x + .10 * Math.sin(y * 9), v = y + .09 * Math.sin(x * 11 + 15);
    f.push(Math.max(0, n * (.5 + .16 * (v - u) + .2 * Math.sin(u * 6.5 + 2 * Math.sin(v * 5)) + .16 * Math.sin(v * 9.5 - u * 4 + 1) + .05 * Math.sin(u * 23 + v * 17))));
  }
  // a cell is drawn only for the levels that pass through it: a lower band would be covered anyway
  const W = cols + 1, bands = Array.from({ length: n }, () => []);
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
    const k = j * W + i, lo = Math.min(f[k], f[k + 1], f[k + W], f[k + W + 1]), hi = Math.max(f[k], f[k + 1], f[k + W], f[k + W + 1]);
    for (let L = Math.floor(lo); L <= hi && L < n; L++) bands[L].push(i, j, L <= lo);
  }
  bands.forEach((cells, L) => {
    c.fillStyle = L % 6 === 4 ? mix(b, d, .6) : L % 2 ? mix(g, a, .5 + .5 * Math.sin(L * 1.7) ** 2) : mix(a, b, .45 + .5 * Math.sin(L * 2.3) ** 2);
    c.beginPath();
    for (let z = 0; z < cells.length; z += 3) {
      const i = cells[z], j = cells[z + 1], k = j * W + i;
      if (cells[z + 2]) { c.rect(i * s, j * s, s, s); continue; }
      const q = [f[k] - L, f[k + 1] - L, f[k + W + 1] - L, f[k + W] - L];
      let first = true;
      const put = (x, y) => { first ? c.moveTo((i + x) * s, (j + y) * s) : c.lineTo((i + x) * s, (j + y) * s); first = false; };
      for (let e = 0; e < 4; e++) {
        const o = (e + 1) % 4, p = q[e] / (q[e] - q[o]);
        if (q[e] >= 0) put(CX[e], CY[e]);
        if (q[e] < 0 !== q[o] < 0) put(CX[e] + (CX[o] - CX[e]) * p, CY[e] + (CY[o] - CY[e]) * p);
      }
      c.closePath();
    }
    c.fill();
  });
  return forged;
}
// damascus: layers of two steels laid over each other, seen on a ground blade with a polished edge.
WALLS.damascus = { every: 220,
    draw(c, w, h, t, [g, a, b, d], mix) {
    const m = Math.max(h, w * .62);
    const blade = (o) => { c.beginPath(); c.moveTo(w * .76 + o, -9); c.quadraticCurveTo(w * .56 + o, h * .42, w * .5 + o, h + 9); c.lineTo(w * 2, h + 9); c.lineTo(w * 2, -9); };
    c.fillStyle = d; blade(0); c.fill();
    c.fillStyle = mix(a, b, .5); blade(m * .01); c.fill();
    blade(m * .06); c.clip();
    const slip = m * .06, x0 = w * .5, W0 = w - x0 + slip * 2, H0 = h + slip * 2;
    c.drawImage(forge(m, W0, H0, c.getTransform().a, [g, a, b, d], mix), x0 - slip + slip * Math.sin(t * .05), -slip + slip * Math.sin(t * .037), W0, H0);
  } };

// coat: one brocade figure, the same turned upside down; a slow light runs down the metal thread.
WALLS.coat = { every: 160,
    draw(c, w, h, t, [g, a, b, d], mix) {
    const s = Math.max(h, w * .56) * .135;
    c.translate(w * .79, h * .5);
    const y = Math.sin(t * .09) * s * 3, light = c.createLinearGradient(-s, y - s * 4, s, y + s * 4);
    light.addColorStop(0, b); light.addColorStop(.5, d); light.addColorStop(1, b);
    // one ribbon, coiled at both ends on a slanted grid: every corner on the slant comes out as a blade tip
    const at = ([u, v]) => [u * s * 1.05, (v - u * .72) * s];
    const coil = [[2, 0], [2, -4], [-2, -4], [-2, -1], [1, -1], [1, -3], [-1, -3], [-1, -2], [-.25, -2]];
    const path = [...coil.map(([u, v]) => [-u, -v]).reverse(), ...coil];
    c.lineJoin = 'miter'; c.miterLimit = 30;
    const tr = new Path2D(); path.forEach((p) => tr.lineTo(...at(p)));
    // stroked wide to narrow, one path becomes rows of metal thread
    const [ex, ey] = at(coil.at(-1)), l = Math.hypot(1.05, .72), ux = 1.05 / l, uy = -.72 / l;
    for (const [k, ink] of [[.7, light], [.63, a], [.46, light], [.41, a], [.2, light]]) {
      const q = s * k / 2; c.lineWidth = q * 2; c.strokeStyle = c.fillStyle = ink; c.stroke(tr);
      for (const z of [1, -1]) { // both ends run out in a point
        c.beginPath(); c.moveTo(z * (ex - uy * q - ux), z * (ey + ux * q - uy)); c.lineTo(z * (ex + ux * q * 2.6), z * (ey + uy * q * 2.6)); c.lineTo(z * (ex + uy * q - ux), z * (ey - ux * q - uy)); c.fill();
      }
    }
  } };
})();

(() => {
// Poster group: flat ink, one gigantic form each, starting right of the text column (or bleeding in from the right on phones).
const S = 'M33.1 52Q28.92 52 25.3 51.41Q21.68 50.82 18.95 49.39Q16.22 47.96 14.67 45.4Q13.11 42.84 13.11 38.97Q13.11 38.85 13.11 38.66Q13.11 38.46 13.16 38.24H25.02Q24.96 38.46 24.96 38.66Q24.96 38.85 24.96 39.02Q24.96 40.71 25.84 41.61Q26.72 42.51 28.3 42.81Q29.89 43.12 31.92 43.12Q32.71 43.12 33.58 43.1Q34.45 43.07 35.27 42.93Q36.09 42.79 36.76 42.51Q37.42 42.22 37.82 41.75Q38.21 41.27 38.21 40.54Q38.21 39.49 37.19 38.9Q36.16 38.3 34.41 37.91Q32.66 37.52 30.49 37.17Q28.32 36.82 25.98 36.32Q23.64 35.82 21.47 34.99Q19.3 34.16 17.55 32.8Q15.79 31.45 14.77 29.38Q13.74 27.3 13.74 24.36Q13.74 20.99 15.22 18.63Q16.69 16.27 19.24 14.81Q21.79 13.35 25.06 12.67Q28.34 12 31.92 12Q35.57 12 38.79 12.68Q42 13.36 44.47 14.8Q46.94 16.24 48.35 18.49Q49.76 20.75 49.79 23.91V24.58H38.04V24.36Q38.04 23.3 37.48 22.42Q36.91 21.53 35.67 20.98Q34.42 20.43 32.39 20.43Q30.4 20.43 29.06 20.76Q27.72 21.1 27.07 21.69Q26.42 22.28 26.42 22.96Q26.42 24 27.44 24.63Q28.47 25.26 30.22 25.65Q31.97 26.04 34.14 26.39Q36.31 26.74 38.65 27.2Q40.99 27.65 43.16 28.43Q45.33 29.2 47.08 30.5Q48.84 31.8 49.86 33.74Q50.89 35.69 50.89 38.52Q50.89 43.29 48.56 46.27Q46.24 49.25 42.22 50.62Q38.19 52 33.1 52Z';
let glyph; // built on first draw: the validator runs this file in node, which has no Path2D
const start = (w, h) => (w > h ? w * .415 : w * .12);
const poly = (c, ink, pts) => { c.fillStyle = ink; c.beginPath(); pts.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y))); c.closePath(); c.fill(); };

Object.assign(WALLS, {
  split: { every: 160,
    // The logo, too big for the screen. The halves slide along the cut and never close up.
    draw(c, w, h, t, [g, a, b, d]) {
      glyph ??= new Path2D(S);
      const k = Math.min(h / 40 * 1.2, w * (w > h ? .7 : 1.2) / 37.8), slide = 4 + 2.4 * Math.sin(t * .05);
      c.translate(start(w, h) - (13.1 - 6.4) * k, h * .53 - 32 * k); c.scale(k, k);
      for (const [ink, x, y, tall] of [[d, -slide, 0, 30.5], [b, slide, 33.5, 30.5]]) {
        c.save(); c.translate(x, 0); c.beginPath(); c.rect(0, y, 64, tall); c.clip();
        c.fillStyle = ink; c.fill(glyph); c.restore();
      }
    },
  },
  taxi: { every: 160,
    // Three nested road-sign chevrons. The fold sits below the middle, so the sign looks cropped.
    draw(c, w, h, t, [g, a, b, d]) {
      const s = Math.min(h * .3, w * .36), fold = h * .62, x0 = start(w, h) + s * (.12 + .12 * Math.sin(t * .05));
      for (let i = 0; i < 4; i++) {
        const x = x0 + i * s * 1.75;
        poly(c, d, [[x, fold], [x + fold, 0], [x + fold + s, 0], [x + s, fold], [x + s + h - fold, h], [x + h - fold, h]]);
      }
    },
  },
  mandarin: { every: 200,
    // Mandarin segments cut with scissors, on a black sheet that slipped to one side. The ring turns very slowly.
    draw(c, w, h, t, [g, a, b, d]) {
      const R = Math.min(h * .62, w * .8), X = start(w, h) + R * 1.04, Y = h * .54, N = 9;
      const at = (x, y, q, r) => [x + Math.cos(q) * r, y + Math.sin(q) * r];
      poly(c, d, Array.from({ length: 11 }, (_, i) => at(X + R * .42, Y + R * .3, i / 11 * Math.PI * 2 + .2, R * [1.02, .97, 1.04][i % 3])));
      for (let i = 0; i < N; i++) {
        const q = i / N * Math.PI * 2 + t * .005, r = R * [1, .96, .985, .95][i % 4];
        poly(c, b, [at(X, Y, q, R * .08), at(X, Y, q - .315, r * .9), at(X, Y, q - .2, r * .99), at(X, Y, q + .03, r), at(X, Y, q + .23, r * .97), at(X, Y, q + .32, r * .88)]);
      }
    },
  },
  dots: { every: 160,
    // Cells as wide as their disc. Split discs slide along their cut, so every edge stays on the grid.
    draw(c, w, h, t, [g, a, b, d]) {
      const s = Math.min(h * .64, w * .74), r = s / 2, x0 = start(w, h), y0 = -s * .22, slide = r * (.5 + .5 * Math.sin(t * .04));
      // the lower half overlaps the cut by .7px, or a hairline shows
      const half = (ink, x, y, q) => { c.fillStyle = ink; c.beginPath(); c.arc(x, y - (q ? 0 : .7), r, q, q + Math.PI); c.fill(); };
      const disc = (ink, i, j) => { c.fillStyle = ink; c.beginPath(); c.arc(x0 + r + i * s, y0 + r + j * s, r, 0, Math.PI * 2); c.fill(); };
      disc(b, 0, 0);
      half(d, x0 + r + s, y0 + r, Math.PI); half(d, x0 + r + s + slide, y0 + r, 0);
      half(d, x0 + r + slide, y0 + r + s, Math.PI); half(d, x0 + r, y0 + r + s, 0);
      disc(b, 1, 1);
      disc(d, 2, 0); disc(b, 2, 1); // wide screens
      disc(b, 0, 2); disc(d, 1, 2); // phones
    },
  },
});
})();

(() => {
const TAU = Math.PI * 2, clamp = (v) => Math.max(0, Math.min(1, v));
const ramp = (mix, a, b, d) => (p) => (p < .5 ? mix(a, b, clamp(p * 2)) : mix(b, d, clamp(p * 2 - 1)));

// A giant shell prompt in character cells: hard, bright leading edges and phosphor decay behind them.
WALLS.amber = { every: 160,
    draw(c, w, h, t, [g, a, b, d], mix) {
    const rows = 34, rh = h / rows, cw = rh * .56, tone = ramp(mix, a, b, d), steps = 12;
    const P = h * .44, tip = w * .42 + h * .98 + Math.sin(t * .04) * h * .03, x0 = Math.floor(w * .41 / cw), x1 = Math.ceil(w / cw);
    const bins = Array.from({ length: steps }, () => []);
    for (let j = 0; j < rows; j++) for (let i = x0; i < x1; i++) {
      const u = (tip - (i + .5) * cw - Math.abs((j + .5) * rh - h * .54) * .95) / P; // chevrons behind the tip
      if (u < 0 || u >= 2.4) continue;
      const v = (1 - u % 1) ** 1.25 * (1 - Math.floor(u) * .27) * clamp((i * cw - w * .4) / (h * .3)); // thins out towards the text
      if (v > .06) bins[Math.min(steps - 1, v * steps | 0)].push(i * cw, j * rh, Math.min(1.02, .08 + v * 1.2, u % 1 * P / cw)); // front cells grow in, never pop
    }
    bins.forEach((q, k) => {
      c.fillStyle = tone(k / (steps - 1)); c.beginPath();
      for (let n = 0; n < q.length; n += 3) c.rect(q[n], q[n + 1] + rh * .12, cw * q[n + 2], rh * .74);
      c.fill();
    });
  } };

// Seventies stripes bent into an arch and rebuilt from big pixels.
WALLS.gruvbox = { every: 160,
    draw(c, w, h, t, [g, a, b, d], mix) {
    const s = h / 15, x0 = w * .415, cols = Math.ceil((w - x0) / s), R = h * 1.02, B = h * .15;
    const X = x0 + R - s * .2 + Math.sin(t * .035) * s * .5, Y = h * .86 + Math.cos(t * .03) * s * .5;
    const ink = [d, mix(d, a, .45), b, a, d, mix(b, a, .5)];
    for (let j = 0; j < 15; j++) for (let i = 0; i < cols; i++) {
      const x = x0 + i * s, y = j * s, dx = x + s / 2 - X, dy = Math.min(0, y + s / 2 - Y);
      const p = (R - Math.hypot(dx, dy)) / B, k = Math.floor(p), f = p - k;
      if (p < 0 || k >= ink.length) continue;
      // a pixel that is about to change stripe grows into its new colour instead of popping
      const grown = clamp(f * B / s * 6), q = grown > .94 ? 1 : grown, under = k ? ink[k - 1] : g;
      if (q < 1) { c.fillStyle = under; c.fillRect(x, y, s + .5, s + .5); }
      c.fillStyle = ink[k]; c.fillRect(x + s * (1 - q) / 2, y + s * (1 - q) / 2, s * q + .5, s * q + .5);
    }
  } };

// A bus of parallel tracks with 45 degree bends; a lit section glides along each one.
WALLS.tokyo = { every: 100,
    draw(c, w, h, t, [g, a, b, d], mix) {
    const p = h / 16, x0 = w * .412, E = Math.max(40, w / p); // routes are written in grid units from x0
    c.lineJoin = 'round'; c.lineCap = 'round';
    // every track of a bus is the mitred offset of its first one
    const bus = (pts, inks, from) => inks.forEach((ink, i) => {
      const dir = (m, l) => { const L = Math.hypot(l[0] - m[0], l[1] - m[1]); return [(l[0] - m[0]) / L, (l[1] - m[1]) / L]; };
      const line = new Path2D();
      pts.forEach((q, k) => {
        const v = dir(pts[Math.min(k, pts.length - 2)], pts[Math.min(k + 1, pts.length - 1)]), u = k ? dir(pts[k - 1], q) : v, m = 1 + u[0] * v[0] + u[1] * v[1];
        line.lineTo(x0 + (q[0] + (u[1] + v[1]) / m * i) * p, (q[1] - (u[0] + v[0]) / m * i) * p);
      });
      c.lineWidth = p * 1.08; c.strokeStyle = g; c.stroke(line); // casing: this track passes over what is below
      c.lineWidth = p * .56; c.strokeStyle = ink; c.stroke(line);
      if (ink === d) return;
      c.setLineDash([p * 6, p * 17]); c.lineDashOffset = -t * p * .12 - from - i * p * 5; c.strokeStyle = b; c.stroke(line); c.setLineDash([]);
    });
    bus([[2, -1], [12, 9], [E, 9]], [a, mix(a, b, .25), mix(a, b, .5)], p * 3);
    bus([[9, -1], [9, 0], [0, 9], [0, 11], [4, 15], [E, 15]], [d, mix(a, b, .45), mix(a, b, .2), a], 0);
    for (const [x, y, x2, y2] of [[1, 10, 3, 10], [10, 15, 10, 15], [14, 9, 14, 7]]) for (const [ink, l] of [[d, 1.15], [g, .6]]) {
      c.strokeStyle = ink; c.lineWidth = p * l; c.beginPath(); c.moveTo(x0 + x * p, y * p); c.lineTo(x0 + x2 * p + .01, y2 * p); c.stroke();
    }
  } };

// One hexagonal plate, cut into flat faces. Only the light moves.
WALLS.nord = { every: 200,
    draw(c, w, h, t, [g, a, b, d], mix) {
    const R = h * .64, X = w * .415 + R * .87, Y = h * .52, tone = ramp(mix, a, b, d), L = -2.9 + Math.sin(t * .03) * .7;
    const ring = (r, n, rot, ox = 0, oy = 0) => Array.from({ length: n }, (_, k) => { const q = rot + k * TAU / n; return [X + (Math.cos(q) * r + ox) * R, Y + (Math.sin(q) * r + oy) * R]; });
    const O = ring(1, 6, TAU / 12), M = ring(.72, 6, TAU / 6, -.03, -.02), I = ring(.4, 6, TAU / 12, -.07, -.05);
    const face = (pts, tilt) => {
      const mx = pts.reduce((s, q) => s + q[0], 0) / pts.length - X, my = pts.reduce((s, q) => s + q[1], 0) / pts.length - Y;
      c.fillStyle = c.strokeStyle = tone(clamp(.42 + Math.cos(Math.atan2(my, mx) - L) * tilt)); c.lineWidth = .8;
      c.beginPath(); pts.forEach((q, k) => (k ? c.lineTo(...q) : c.moveTo(...q))); c.closePath(); c.fill(); c.stroke();
    };
    for (let k = 0; k < 6; k++) {
      const n = (k + 1) % 6;
      face([O[k], O[n], M[k]], .5); face([O[n], M[k], M[n]], .36);
      face([M[k], M[n], I[n]], .28); face([M[k], I[k], I[n]], .42);
    }
    c.fillStyle = tone(.8 + Math.sin(t * .03) * .06); c.beginPath(); I.forEach((q) => c.lineTo(...q)); c.fill();
  } };
})();

(() => {
// The form's radius: height-led on a wide screen, width-led on a phone.
const size = (w, h, k) => (w > h ? Math.min(h, w * .66) * k : w * 1.15 * k);
const TAU = Math.PI * 2;

WALLS.copper = { every: 320,
    // A faced flange: every turned step has its own sheen, as brushed metal does, and the light swings over all of them.
  draw(c, w, h, t, [g, a, b, d], mix) {
    const R = size(w, h, .62), X = w * .81, Y = h * .54, L = -2.2 + Math.sin(t * .06) * .55;
    const disc = (r, fill) => { c.fillStyle = fill; c.beginPath(); c.arc(X, Y, r, 0, TAU); c.fill(); };
    const sheen = (turn, dull) => {
      const s = c.createConicGradient(L + turn, X, Y);
      for (const [p, v] of [[0, 1], [.035, .8], [.1, .42], [.2, .14], [.3, .06], [.42, .3], [.5, .62], [.57, .34], [.68, .08], [.82, .16], [.91, .46], [.965, .8], [1, 1]]) {
        const q = v * dull; s.addColorStop(p, q < .5 ? mix(a, b, q * 2) : mix(b, d, q * 2 - 1));
      }
      return s;
    };
    // [outer radius, turn of the light on this step, brightness]; narrow steps are chamfers and face the other way
    const steps = [[1, 0, .72], [.975, .12, .9], [.8, 3.1, .8], [.775, -.1, .62], [.56, 3.3, 1], [.535, .2, .95], [.3, 2.9, .75], [.27, .05, .7]];
    steps.forEach(([r, turn, dull], i) => { // only the ring that stays visible is painted
      c.fillStyle = sheen(turn, dull); c.beginPath(); c.arc(X, Y, R * r, 0, TAU); c.arc(X, Y, R * (steps[i + 1]?.[0] ?? .1) - 1, 0, TAU, true); c.fill();
    });
    const n = Math.round(Math.max(14, Math.min(150, R / 3.6)));
    c.lineWidth = Math.max(.5, R / n * .3);
    for (let i = 0; i < n; i++) { // tool marks, uneven like a real feed
      const k = Math.sin(i * 12.9898) * 43758.5453 % 1;
      c.globalAlpha = .1 + .26 * Math.abs(k); c.strokeStyle = k > .25 ? d : g;
      c.beginPath(); c.arc(X, Y, R * (.15 + .845 * i / n), 0, TAU); c.stroke();
    }
    c.globalAlpha = 1;
    disc(R * .145, sheen(3.1, .9)); disc(R * .125, g);
  },
};

WALLS.blueprint = { every: 160,
    // A spur gear in front view. The gear turns; its centre lines and dimensions belong to the sheet and stay.
  draw(c, w, h, t, [g, a, b, d]) {
    const R = size(w, h, .5), X = w > h ? w * .765 : w * .74, Y = h * .53, u = Math.max(.6, R / 450), Z = 28, turn = t * .012;
    const pen = (tone, width, dash = []) => { c.strokeStyle = tone; c.lineWidth = Math.max(.5, width * u * 1.25); c.setLineDash(dash.map((v) => v * u)); };
    const ring = (r, x = X, y = Y) => { c.beginPath(); c.arc(x, y, r, 0, TAU); c.stroke(); };
    const line = (...p) => { c.beginPath(); for (let i = 0; i < p.length; i += 2) i ? c.lineTo(p[i], p[i + 1]) : c.moveTo(p[i], p[i + 1]); c.stroke(); };
    const at = (r, q) => [X + Math.cos(q) * r, Y + Math.sin(q) * r];
    const arrow = (x, y, q) => { c.fillStyle = d; c.beginPath(); c.moveTo(x, y); for (const s of [-.16, .16]) c.lineTo(x - Math.cos(q + s) * 20 * u, y - Math.sin(q + s) * 20 * u); c.fill(); };
    const measure = (x1, y1, x2, y2) => { const q = Math.atan2(y2 - y1, x2 - x1); line(x1, y1, x2, y2); arrow(x2, y2, q); arrow(x1, y1, q + Math.PI); };

    // construction: pitch circle, bolt circle, centre lines
    pen(b, 1.1, [22, 6, 4, 6]);
    ring(R * .925); ring(R * .52);
    line(X - R * 1.1, Y, X + R * 1.1, Y); line(X, Y - R * 1.1, X, Y + R * 1.1);
    pen(a, 1);
    for (let i = 0; i < 6; i++) { const q = turn + i * TAU / 6; line(...at(R * .3, q), ...at(R * .8, q)); }
    ring(R * .85);

    // the part
    pen(d, 4.5); c.lineJoin = 'round'; c.beginPath();
    for (let i = 0; i < Z; i++) {
      const q = turn + i * TAU / Z, s = TAU / Z;
      c.arc(X, Y, R * .85, q - s * .5, q - s * .3);
      c.quadraticCurveTo(...at(R * .945, q - s * .27), ...at(R, q - s * .13));
      c.arc(X, Y, R, q - s * .13, q + s * .13);
      c.quadraticCurveTo(...at(R * .945, q + s * .27), ...at(R * .85, q + s * .3));
    }
    c.closePath(); c.stroke();
    pen(d, 3); ring(R * .74); ring(R * .3);
    pen(b, 1.4); ring(R * .715); ring(R * .325);
    for (let i = 0; i < 6; i++) { const [x, y] = at(R * .52, turn + i * TAU / 6); pen(d, 3); ring(R * .125, x, y); pen(b, 1.2); ring(R * .105, x, y); }
    const k = Math.asin(.28); // bore with its keyway
    pen(d, 4); c.beginPath(); c.arc(X, Y, R * .16, turn + k, turn - k + TAU);
    c.lineTo(...at(R * .215, turn - k * .73)); c.lineTo(...at(R * .215, turn + k * .73)); c.closePath(); c.stroke();

    // dimensions: outside diameter at the left, a diameter across, a pitch angle, a leader to the rim
    pen(b, 1.3);
    const x0 = X - R * 1.13;
    line(X, Y - R, x0 - 12 * u, Y - R); line(X, Y + R, x0 - 12 * u, Y + R);
    measure(x0, Y - R, x0, Y + R);
    const q = -.72; measure(...at(R * .74, q + Math.PI), ...at(R * .74, q));
    line(...at(R * 1.0, -2.5), ...at(R * 1.12, -2.5)); line(...at(R * 1.0, -2.05), ...at(R * 1.12, -2.05));
    c.beginPath(); c.arc(X, Y, R * 1.08, -2.5, -2.05); c.stroke();
    arrow(...at(R * 1.08, -2.05), -2.05 + 1.48); arrow(...at(R * 1.08, -2.5), -2.5 - 1.48);
  },
};

WALLS.espresso = { every: 160,
    // A thick ribbon of cream folding back and forth as it lands. Its tone follows the way each part faces, in six flat steps.
  draw(c, w, h, t, [g, a, b, d], mix) {
    const m = size(w, h, 1), k = m * .37, tall = m * .33, turn = 1.42 + Math.sin(t * .05) * .07, N = 60, from = -3, to = 4;
    const tones = [a, mix(a, b, .4), mix(a, b, .8), mix(b, d, .25), mix(b, d, .62), d];
    // walk the meander from its middle, so that it sways around a fixed point
    const walk = (sign, passes) => {
      const out = []; let x = 0, y = 0;
      for (let i = 0; i <= passes * N; i++) {
        const f = i / N, q = turn * Math.cos(f * Math.PI);
        out.push([x, y, 1 - Math.abs(f - 2 * Math.round(f / 2))]); x += Math.sin(q) * sign * Math.PI / N; y += Math.cos(q) * sign * Math.PI / N;
      }
      return out;
    };
    const X = w > h ? w * .82 : w * .8, Y = h * .5, P = [...walk(-1, -from).reverse(), ...walk(1, to).slice(1)]
      .map(([x, y, lit]) => [X + (x - y * .1) * k, Y + (y * .54 + x * .13) * k, Math.min(5, Math.floor(lit * 6))]);
    for (let i = 0; i + 1 < P.length;) { // one polygon per run of equal tone and direction, back to front
      let e = i + 1; while (e + 1 < P.length && P[e][2] === P[i][2] && (P[e + 1][0] > P[e][0]) === (P[i + 1][0] > P[i][0])) e++;
      c.fillStyle = c.strokeStyle = tones[P[i][2]]; c.lineWidth = .7; c.beginPath();
      for (let n = i; n <= e; n++) c.lineTo(P[n][0], P[n][1]);
      for (let n = e; n >= i; n--) c.lineTo(P[n][0], P[n][1] - tall);
      c.closePath(); c.fill(); c.stroke(); i = e;
    }
  },
};

WALLS.aubergine = { every: 200,
    // One great fan opening from the corner. Each blade ends in nested arches; a glint walks from blade to blade.
  draw(c, w, h, t, [g, a, b, d], mix) {
    const R = w > h ? Math.min(h * .98, w * .57) : w * 1.5, X = w * .985, Y = h * 1.03, N = 9, step = 1.95 / N, L = -2.2 + Math.sin(t * .06) * .55;
    // a blade of the fan with a round top that touches its neighbours
    const blade = (q, r, k) => {
      const s = step / 2 * k, f = r / (1 + Math.sin(s)) , cx = X + Math.cos(q) * f, cy = Y + Math.sin(q) * f;
      c.beginPath(); c.moveTo(X, Y); c.arc(cx, cy, f * Math.sin(s), q - Math.PI / 2 - s, q + Math.PI / 2 + s); c.closePath();
    };
    c.lineJoin = 'round';
    for (const [r, shift] of [[R, 0], [R * .66, .5], [R * .36, 0]]) for (let i = -1; i <= N; i++) {
      const q = -Math.PI - .12 + (i + .5 + shift) * step, v = Math.max(0, Math.cos((q - L) * 1.5)) ** 6, gold = mix(b, d, v);
      for (const [k, fr, fill, line] of [[1, 1, mix(g, a, .35), .0085], [.8, .965, a, .0035], [.52, .9, mix(g, a, .1), .0035], [.2, .82, gold, 0]]) {
        blade(q, r * fr, k); c.fillStyle = fill; c.fill();
        if (line) { c.strokeStyle = gold; c.lineWidth = Math.max(.6, R * line); c.stroke(); }
      }
    }
    for (const [k, fill] of [[.13, b], [.115, g], [.08, d]]) { c.fillStyle = fill; c.beginPath(); c.arc(X, Y, R * k, 0, TAU); c.fill(); }
  },
};
})();

(() => {
const TAU = Math.PI * 2;
const poly = (c, pts) => { c.beginPath(); pts.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y))); c.closePath(); };

// Rake lines are the streamlines of a flow round an ellipse, so every furrow bends exactly as much as the stone asks.
WALLS.sand = { every: 250,
draw(c, w, h, t, [g, a, b, d], mix) {
  const m = Math.max(h, Math.min(w, h)), R = m * .25, s = Math.max(m * .034, 2.2), wide = w > h;
  c.translate(w * .755, h * .57); c.rotate(.2 + Math.sin(t * .05) * .035); c.scale(1, 1.22);
  const L = m * 1.1, left = Math.round((wide ? w * .235 : w * .5) / s), right = Math.ceil((w * .3 + m * .3) / s);
  const furrow = (path) => { // a raked groove: shaded trough, dark lip on one side
    c.strokeStyle = a; c.lineWidth = s * .5; path(0);
    c.strokeStyle = b; c.lineWidth = Math.max(.6, s * .09); path(s * .25);
  };
  for (let i = -left; i <= right; i++) {
    const q = (Math.abs(i + .5)) * s, sign = i + .5 < 0 ? -1 : 1, pts = [];
    for (let k = 0; k <= 120; k++) {
      const y = ((k / 60 - 1) * .55 + (k / 60 - 1) ** 3 * .45) * L; let lo = q, hi = q + R;
      for (let n = 0; n < 11; n++) { const x = (lo + hi) / 2; x * (1 - R * R / (x * x + y * y)) < q ? lo = x : hi = x; }
      pts.push([sign * lo, y]);
    }
    furrow((o) => { c.beginPath(); pts.forEach(([x, y], k) => (k ? c.lineTo(x + o, y) : c.moveTo(x + o, y))); c.stroke(); });
  }
  c.fillStyle = g; c.beginPath(); c.arc(0, 0, R * 1.01, 0, TAU); c.fill();
  for (let r = R - s * .5; r > R * .68; r -= s) furrow((o) => { c.beginPath(); c.arc(0, 0, r + o, 0, TAU); c.stroke(); });
  const stone = (k, ox, oy) => { c.beginPath(); for (let i = 0; i <= 72; i++) { const q = i / 72 * TAU, r = R * k * (1 + .07 * Math.cos(2 * q + .8) + .045 * Math.cos(3 * q - .6)); c.lineTo(ox + Math.cos(q) * r, oy + Math.sin(q) * r); } c.closePath(); };
  c.fillStyle = b; stone(.6, R * .07, R * .07); c.fill();
  c.fillStyle = d; stone(.6, 0, 0); c.fill();
  c.clip(); c.fillStyle = mix(d, g, .1); stone(.6, -R * .16, -R * .15); c.fill();
} };

// Sheets of tinted film. Multiply gives each overlap its own flat tone.
WALLS.lilac = { every: 250,
draw(c, w, h, t, [g, a, b, d], mix) {
  const m = Math.max(h, Math.min(w, h)), k = Math.sin(t * .05);
  c.translate(w * (w > h ? .8 : .85), h * .55);
  const sheet = (x, y, sw, sh, ang, ink) => { c.save(); c.translate(x * m, y * m); c.rotate(ang); c.fillStyle = ink; c.fillRect(-sw * m / 2, -sh * m / 2, sw * m, sh * m); c.restore(); };
  c.globalCompositeOperation = 'multiply';
  sheet(-.03, -.2, .74, 1.2, -.3 + k * .02, a);
  sheet(.24, .04, .62, 1.4, .16 - k * .025, mix(a, b, .5));
  sheet(-.02, .36, 1.05, .44, -.1 + k * .03, b);
  c.globalCompositeOperation = 'source-over';
  sheet(-.24, 0, .06, 1.6, -.3 + k * .02, d);
} };

// A square bar bent into a ring and twisted a half turn; faces are filled with the ground so hidden lines stay hidden.
WALLS.oled = { every: 120,
draw(c, w, h, t, [g, a, b, d], mix) {
  const m = Math.max(h, Math.min(w, h)), n = Math.round(Math.max(20, Math.min(84, m / 10))), R = m * .5, r = m * .25;
  const X = w > h ? Math.max(w * .77, w * .41 + R + r) : w * .8, Y = h * .56, A = .8 + Math.sin(t * .021) * .18, B = t * .03;
  const ca = Math.cos(A), sa = Math.sin(A), cb = Math.cos(.5), sb = Math.sin(.5);
  const P = (i, j) => {
    const u = i / n * TAU + B, v = j * TAU / 4 + i / n * Math.PI + t * .02, q = R + Math.cos(v) * r;
    const x = Math.cos(u) * q, y0 = Math.sin(u) * q, z0 = Math.sin(v) * r, y = y0 * ca - z0 * sa, z = y0 * sa + z0 * ca;
    return [X + x * cb - y * sb, Y + x * sb + y * cb, z];
  };
  const faces = [];
  for (let i = 0; i < n; i++) for (let j = 0; j < 4; j++) { const f = [P(i, j), P(i + 1, j), P(i + 1, j + 1), P(i, j + 1)]; faces.push([f[0][2] + f[1][2] + f[2][2] + f[3][2], f]); }
  faces.sort((p, q) => p[0] - q[0]);
  c.lineJoin = 'round'; c.lineWidth = Math.max(.6, m / 720); c.fillStyle = g;
  for (const [z, f] of faces) {
    const p = Math.max(0, Math.min(1, z / 4 / (R + r) * .6 + .5));
    c.strokeStyle = p < .5 ? mix(a, b, p * 2) : mix(b, d, p * 2 - 1);
    poly(c, f); c.fill(); c.stroke();
  }
} };

// One white beam meets a slab and leaves it as six flat stripes.
WALLS.prism = { every: 200,
draw(c, w, h, t, [g, a, b, d]) {
  const m = Math.max(h, Math.min(w, h)), k = Math.sin(t * .05) * .02;
  c.translate(w * (w > h ? .72 : .7), h * .3); c.scale(m, m);
  const inks = ['#d8432f', '#ee7f22', '#f7c948', '#3f9e5b', '#2b78be', '#6f4a9e'];
  const A = [-.03, -.06], B = [.17, .06]; // the slab's exit face, where the split happens
  const at = (p) => [A[0] + (B[0] - A[0]) * p, A[1] + (B[1] - A[1]) * p];
  const far = (p) => { const q = 1.95 + k - p * (1.25 + k * 2), o = at(p); return [o[0] + Math.cos(q) * 2, o[1] + Math.sin(q) * 2]; };
  inks.forEach((ink, i) => { c.fillStyle = ink; poly(c, [at(i / 6), far(i / 6), far((i + 1) / 6), at((i + 1) / 6)]); c.fill(); });
  c.fillStyle = d; poly(c, [A, B, [.42, -.6], [.3, -.6]]); c.fill();
} };
})();
