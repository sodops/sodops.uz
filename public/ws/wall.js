// Wallpapers and the wallctl state. Every button on the page goes through SD.run(), as wallctl's
// window and tray go through one Bash command.
(() => {
  const root = document.documentElement;
  const NAMES = ['moire', 'raster', 'strands', 'tiles']; // sorted like `find | sort` in step_wallpaper()
  const DIR = '/home/sodiq/Videos/Wallpapers/';
  const TAU = Math.PI * 2;
  const still = matchMedia('(prefers-reduced-motion: reduce)');
  const canvas = document.querySelector('.wall');
  const ctx = canvas.getContext('2d');
  const state = { file: root.dataset.wall || 'moire', power: 'AC', paused: false };
  const listeners = [];
  let palette = [], w = 0, h = 0, t = 40, last = 0, timer = 0;

  const hex = (s, i) => parseInt(s.slice(1 + i * 2, 3 + i * 2), 16);
  const mix = (a, b, p) => `rgb(${[0, 1, 2].map((i) => Math.round(hex(a, i) + (hex(b, i) - hex(a, i)) * p)).join()})`;

  // Each wallpaper is one large form on the right; the left 40% stays plain, because text lies there.
  // Colours: ground, low, mid, high.
  const draw = {
    // A shell of rings; where near and far rims cross, the moire appears by itself.
    moire(c, w, h, t, [g, a, b, d]) {
      const R = Math.max(h * .66, Math.min(w, h) * .6), n = Math.round(Math.max(20, Math.min(120, Math.hypot(w, h) / 13)));
      const X = w * .77, Y = h * .6;
      c.lineWidth = Math.max(.7, R * 2.4 / n * .16);
      for (let i = 0; i <= n; i++) {
        const p = i / n, q = p * 4.1 + 2.3 + Math.sin(t * .05) * .12, r = R * (.12 + .78 * p);
        const x = X + Math.cos(q) * R * .62 * (1 - p * .35), y = Y + Math.sin(q) * R * .5 * (1 - p * .2);
        c.strokeStyle = p < .5 ? mix(a, b, p * 2) : mix(b, d, (p - .5) * 2);
        c.beginPath(); c.ellipse(x, y, r, r * (.35 + .6 * p), q * .5 + Math.sin(t * .04) * .08, 0, TAU); c.stroke();
      }
    },
    // A ring lit from one side and printed in two inks.
    raster(c, w, h, t, [g, a, b, d]) {
      const m = Math.max(h, Math.min(w, h) * 1.1), R = m * .47, r = m * .25, X = Math.max(w * .87, w > h ? w * .41 + R + r : 0), Y = h * .6, s = Math.max(2.6, Math.hypot(w, h) / 118);
      const L = -2.3 + Math.sin(t * .05) * .6, lx = Math.cos(L) * .75, ly = Math.sin(L) * .75;
      c.save(); c.beginPath(); c.arc(X, Y, R + r, 0, TAU); c.arc(X, Y, R - r, 0, TAU, true); c.clip();
      for (const [ink, ang, off] of [[a, .26, 0], [b, .78, .42], [d, .78, 1.0]]) {
        c.fillStyle = ink; c.beginPath();
        const ca = Math.cos(ang), sa = Math.sin(ang), E = (R + r) / s + 2 | 0;
        for (let j = -E; j <= E; j++) for (let i = -E; i <= E; i++) {
          const x = (i * ca - j * sa) * s, y = (i * sa + j * ca) * s;
          if (X + x < -s || X + x > w + s || Y + y < -s || Y + y > h + s) continue;
          const l = Math.hypot(x, y) || 1, k = Math.max(-1, Math.min(1, (l - R) / r)); if (Math.abs(l - R) > r + s) continue;
          const v = .97 - (x / l * k * lx + y / l * k * ly + Math.sqrt(1 - k * k) * .66) - off;
          const q = s * .74 * Math.sqrt(Math.max(0, Math.min(1, v)));
          if (q > .3) { c.moveTo(X + x + q, Y + y); c.arc(X + x, Y + y, q, 0, TAU); }
        }
        c.fill();
      }
      c.restore();
    },
    // One ribbon of threads, turning over twice.
    strands(c, w, h, t, [g, a, b, d]) {
      const n = Math.round(Math.max(18, Math.min(104, Math.hypot(w, h) / 14))), m = Math.max(h, Math.min(w, h));
      c.lineWidth = Math.max(.7, m / n * .16);
      const P = (q, p) => {
        const turn = q * 6 + Math.sin(t * .06) * .2, half = m * (.3 + .35 * q) * (p * 2 - 1);
        return [w * (.5 + .6 * q) + Math.sin(turn + p * 1.1) * half * .35, h * (.75 - .4 * q + .12 * Math.sin(q * 6 + t * .03)) + Math.cos(turn) * half];
      };
      for (let i = 0; i <= n; i++) {
        const p = i / n; c.strokeStyle = p < .6 ? mix(a, b, p / .6) : mix(b, d, (p - .6) / .4); c.beginPath();
        for (let k = 0; k <= 52; k++) { const [x, y] = P(k / 52, p); k ? c.lineTo(x, y) : c.moveTo(x, y); } c.stroke();
      }
    },
    // Quarter-turn tiles closed into one knot. The lit thread is followed tile by tile, so a turn re-routes it.
    tiles(c, w, h, t, [g, a, b, d]) {
      const s = h / 2.5, rows = 4, x0 = w > h ? w * .405 + s * .73 : w * .56, y0 = -s * .75, cols = Math.max(2, Math.ceil((w - x0) / s));
      const flips = Math.floor(t / 14), part = Math.min(1, (t % 14) / 1.8), ease = part * part * (3 - 2 * part);
      const F = 1610, turns = [5, 9, 4]; // chosen by hand: the lit thread stays long after every turn
      const hot = turns[(Math.max(1, flips) - 1 >> 1) % turns.length], away = flips % 2 ? part < 1 ? 0 : 1 : part < 1 ? 1 : 0; // each turn is undone by the next
      const f = Array.from({ length: cols * rows }, (_, k) => { const i = k % cols, q = (k / cols | 0) * 4 + i % 4; return (F >> q & 1) ^ (i < 4 && q === hot ? away : 0); });
      const at = cols * (hot >> 2) + (hot & 3);
      // sides: 0 top, 1 right, 2 bottom, 3 left. f = 1 joins top-left and bottom-right.
      const lit = new Set(), join = [[1, 0, 3, 2], [3, 2, 1, 0]], step = [[0, -1], [1, 0], [0, 1], [-1, 0]];
      for (const start of [1, 2]) {
        for (let i = 0, j = start, e = 3, k = 0; k < 60 && i >= 0 && i < cols && j >= 0 && j < rows; k++) {
          const o = join[f[j * cols + i]][e];
          lit.add(`${i},${j},${Math.min(e, o)}`);
          i += step[o][0]; j += step[o][1]; e = (o + 2) % 4;
        }
      }
      const band = (cx, cy, on, from, to) => {
        for (let k = 0; k < 5; k++) {
          c.strokeStyle = on ? (k === 2 ? d : mix(b, d, .3)) : mix(a, b, [0, .5, 1, .5, 0][k]);
          c.lineWidth = s * .058; c.beginPath(); c.arc(cx, cy, s * (.3 + k * .1), from, to); c.stroke();
        }
      };
      for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
        const k = j * cols + i;
        c.save(); c.translate(x0 + (i + .5) * s, y0 + (j + .5) * s);
        if (k === at && part < 1) c.rotate(ease * TAU / 4);
        c.beginPath(); c.rect(-s / 2 - .4, -s / 2 - .4, s + .8, s + .8); c.clip();
        const u = s / 2, two = f[k] ? [[-u, -u, 0], [u, u, 1]] : [[u, -u, 0], [-u, u, 2]];
        for (const [cx, cy, e] of two) band(cx, cy, lit.has(`${i},${j},${e}`), 0, TAU);
        c.restore();
      }
      band(x0, y0 + 2 * s, true, TAU / 4, TAU * .75);
    },
  };

  const css = (name) => getComputedStyle(root).getPropertyValue(name).trim();
  const TONES = ['--ground', '--wall-1', '--wall-2', '--wall-3'];
  function render(c, name, w, h, t, tones) {
    c.fillStyle = tones[0]; c.fillRect(0, 0, w, h);
    draw[name](c, w, h, t, tones);
  }
  function paint() { render(ctx, state.file, w, h, t, palette); }
  // The forms move a few pixels a second, so a handful of frames is enough. Tiles only paints while a tile turns.
  const EVERY = { moire: 180, raster: 800, strands: 160, tiles: 41 };
  let input = 0; // scrolling, dragging and the zoom come first
  for (const e of ['wheel', 'pointerdown', 'touchmove', 'keydown', 'click']) addEventListener(e, () => { input = performance.now(); }, { passive: true, capture: true });
  addEventListener('pointermove', (e) => { if (e.buttons) input = performance.now(); }, { passive: true });
  const idle = () => performance.now() - input < 700 || root.classList.contains('overview') || (state.file === 'tiles' && t % 14 > 2);
  const live = () => state.power === 'AC' && !state.paused && !still.matches && !document.hidden;
  function tick() {
    timer = 0;
    if (!live()) return;
    const now = performance.now();
    t += Math.min(0.4, (now - last) / 1000); last = now;
    if (!idle()) paint();
    timer = setTimeout(() => requestAnimationFrame(tick), EVERY[state.file]);
  }
  function wake() { if (!timer && live()) { last = performance.now(); timer = setTimeout(tick, EVERY[state.file]); } }
  function size() {
    const d = Math.min(1.5, devicePixelRatio || 1);
    w = canvas.clientWidth || innerWidth; h = canvas.clientHeight || innerHeight;
    canvas.width = w * d; canvas.height = h * d;
    ctx.setTransform(d, 0, 0, d, 0, 0);
    paint();
  }

  function apply() {
    root.dataset.wall = state.file;
    try { localStorage.setItem('wall', state.file); } catch { /* storage blocked */ }
    palette = TONES.map(css);
    paint(); wake();
    listeners.forEach((f) => f());
    document.dispatchEvent(new CustomEvent('wallchange', { detail: state.file }));
  }
  const path = (f) => `${DIR}${f}.webm`;
  const started = () => (state.power === 'AC'
    ? `Started (live): ${path(state.file)} (output: *)`
    : `Static image set: ${state.file}.webm`);

  const SD = window.SD = {
    state, css, draw, NAMES, reduced: still,
    onChange(f) { listeners.push(f); },
    log: null,
    run(cmd, arg) {
      let out;
      if (cmd === 'auto-start') { state.file = arg; state.paused = false; apply(); out = started(); }
      else if (cmd === 'next' || cmd === 'prev') {
        const i = NAMES.indexOf(state.file) + (cmd === 'next' ? 1 : -1);
        state.file = NAMES[(i + NAMES.length) % NAMES.length]; state.paused = false; apply(); out = started();
      } else if (cmd === 'pause') {
        if (state.power === 'BAT') out = 'No live wallpaper is running (static mode or stopped).';
        else { state.paused = !state.paused; wake(); listeners.forEach((f) => f()); out = `Wallpaper: ${state.paused ? 'PAUSED' : 'PLAYING'}`; }
        arg = 'toggle';
      } else if (cmd === 'list') out = NAMES.map(path).join('\n');
      else if (cmd === 'state') {
        out = `running=1\nmode=${state.power === 'AC' ? 'live' : 'static'}\nfile=${path(state.file)}\npower=${state.power}\nmuted=1\nfocus=1\nvolume=30\npaused=${+state.paused}`;
      }
      if (cmd === 'auto-start') arg = path(arg);
      SD.log?.(`wallctl.sh ${cmd}${arg ? ` ${arg}` : ''}`, out);
    },
    setPower(p) {
      if (p === state.power) return;
      state.power = p; state.paused = false; wake();
      listeners.forEach((f) => f());
      SD.log?.(null, `watch-power: ${p === 'AC' ? 'mains power is back, playing the video' : 'on battery, showing one still frame'}`);
    },
  };

  // A still of the current wallpaper at the canvas's own CSS size. Overview asks for six of the same, so it is drawn once.
  const copy = document.createElement('canvas');
  let copyKey = '';
  SD.wall = {
    paint(c) {
      const cw = c.clientWidth || c.width, ch = c.clientHeight || c.height, key = `${state.file} ${cw} ${ch}`;
      if (key !== copyKey) {
        copy.width = cw; copy.height = ch; copyKey = key;
        render(copy.getContext('2d'), state.file, cw, ch, 40, palette);
      }
      c.width = cw; c.height = ch;
      c.getContext('2d').drawImage(copy, 0, 0);
    },
  };

  palette = TONES.map(css); size(); apply();
  addEventListener('resize', size);
  document.addEventListener('visibilitychange', wake);
  still.addEventListener('change', () => { wake(); listeners.forEach((f) => f()); });

  // Follow the visitor's real power source where the browser reports it (Chromium).
  navigator.getBattery?.().then((b) => {
    const sync = () => SD.setPower(b.charging ? 'AC' : 'BAT');
    if (!b.charging) sync();
    b.addEventListener('chargingchange', sync);
  }).catch(() => {});

  // Buttons and thumbnails, wherever they are on the page.
  const thumb = (c, name = c.dataset.thumb) => {
    const probe = document.createElement('i');
    probe.dataset.wall = name; probe.hidden = true; root.append(probe);
    const s = getComputedStyle(probe);
    const tones = TONES.map((v) => s.getPropertyValue(v).trim());
    const d = Math.min(2, devicePixelRatio || 1);
    if (c.clientWidth) { c.width = c.clientWidth * d; c.height = c.clientHeight * d; }
    render(c.getContext('2d'), name, c.width, c.height, 40, tones);
    probe.remove();
  };
  document.querySelectorAll('canvas[data-thumb]:not([data-thumb=next])').forEach((c) => thumb(c));
  document.addEventListener('click', (e) => {
    const b = e.target.closest('[data-run]');
    if (b) { const [cmd, arg] = b.dataset.run.split(' '); SD.run(cmd, arg); }
    const p = e.target.closest('[data-power]');
    if (p) SD.setPower(p.dataset.power);
  });
  const sync = () => {
    const next = document.querySelector('[data-thumb=next]');
    if (next) thumb(next, NAMES[(NAMES.indexOf(state.file) + 1) % NAMES.length]);
    document.querySelectorAll('[data-run^="auto-start"]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.run.endsWith(state.file)));
    document.querySelectorAll('[data-power]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.power === state.power));
    document.querySelectorAll('[data-mode]').forEach((b) => {
      b.textContent = still.matches ? 'Still, because your system asks for less motion'
        : state.power === 'BAT' ? 'On battery: one still frame' : state.paused ? 'Paused' : 'On mains power: playing';
    });
    document.querySelectorAll('[data-pause]').forEach((b) => { b.textContent = state.paused ? 'Resume' : 'Pause'; b.disabled = state.power === 'BAT' || still.matches; });
  };
  listeners.push(sync); sync();
})();
