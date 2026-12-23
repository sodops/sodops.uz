// niri-style window management. Columns sit on a horizontal strip per workspace; workspaces stack vertically;
// Overview zooms out to all of them. Without this file the page is an ordinary scrolling document.
(() => {
  const root = document.documentElement, main = document.querySelector('main');
  const spaces = [...document.querySelectorAll('.ws')];
  if (!spaces.length) return;
  const wide = matchMedia('(min-width: 900px)');
  const PRESETS = [1 / 3, 1 / 2, 2 / 3, 1]; // niri's preset-column-widths, plus full width
  const say = document.querySelector('[data-say]');
  const bar = document.querySelector('.bar');
  const moving = () => !SD.reduced.matches;
  const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));
  const make = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; return e; };
  const store = {
    get(k) { try { return JSON.parse(sessionStorage.getItem(k)); } catch { return null; } },
    set(k, v) { try { sessionStorage.setItem(k, JSON.stringify(v)); } catch { /* storage blocked */ } },
  };

  // ---- one critically damped spring for every movement, with niri's default stiffness ----
  const OMEGA = Math.sqrt(800);
  const val = (p, eps = 0.3) => ({ p, g: p, v: 0, eps });
  const busy = new Set();
  let raf = 0, last = 0, rest = null;
  const jump = (v, p) => { v.p = v.g = p; v.v = 0; busy.delete(v); };
  const send = (v, g) => { v.g = g; busy.add(v); };
  function kick() {
    if (!moving()) { busy.forEach((v) => { v.p = v.g; v.v = 0; }); draw(); settle(); return; }
    if (!raf) { last = performance.now(); raf = requestAnimationFrame(tick); }
  }
  function settle() { busy.clear(); const f = rest; rest = null; f?.(); }
  function tick(now) {
    raf = 0;
    const dt = clamp((now - last) / 1000, 0.001, 0.05), e = Math.exp(-OMEGA * dt);
    last = now;
    let still = true;
    for (const v of busy) {
      const x = v.p - v.g, a = v.v + OMEGA * x;
      v.p = v.g + (x + a * dt) * e;
      v.v = (v.v - OMEGA * a * dt) * e;
      if (Math.abs(v.p - v.g) < v.eps && Math.abs(v.v) < v.eps * 20) { v.p = v.g; v.v = 0; } else still = false;
    }
    draw();
    if (still) settle(); else raf = requestAnimationFrame(tick);
  }
  // The same curve for single windows, as a CSS easing.
  const MS = 300;
  const curve = Array.from({ length: 21 }, (_, i) => { const t = OMEGA * MS / 1000 * i / 20; return i === 20 ? 1 : +(1 - (1 + t) * Math.exp(-t)).toFixed(4); });
  const spring = `linear(${curve.join(', ')})`;
  const EASE = CSS.supports('transition-timing-function', spring) ? spring : 'cubic-bezier(.2, .9, .25, 1)';

  // ---- a workspace's strip ----
  class Strip {
    constructor(ws) {
      this.ws = ws;
      this.el = ws.querySelector('.strip');
      this.track = this.el.querySelector('.track');
      this.home = this.cols;
      this.hero = ws.classList.contains('is-hero');
      this.x = val(0);
      this.keep = 0; // the offset this strip has in the page while Overview shows it from the start
      this.focused = ws.querySelector('.win[data-first]') || ws.querySelector('.win');
      this.focused.classList.add('is-focused');
      for (const t of ['wheel', 'touchstart', 'pointerdown']) this.el.addEventListener(t, () => { if (!over) busy.delete(this.x); }, { passive: true });
    }
    get cols() { return [...this.track.children].filter((c) => c.matches('.col')); }
    get gap() { return parseFloat(getComputedStyle(this.track).columnGap) || 0; }
    max(view = this.view) {
      const c = this.cols.at(-1);
      return this.hero ? 0 : Math.max(0, c.offsetLeft + c.offsetWidth + this.gap - view);
    }
    // Overview has the whole width right of the labels, so a strip rarely has to move there.
    get view() { return over === 'open' ? (innerWidth - gutter() - EDGE) / fit : this.el.clientWidth; }
    put() { if (over) this.track.style.transform = `translateX(${-this.x.p}px)`; else this.el.scrollLeft = this.x.p; }
    // Where the camera has to be for a column to be fully seen, moving as little as possible.
    want(col, view = this.view, x = this.x.g) {
      const g = this.gap;
      const l = col.offsetLeft - g, r = col.offsetLeft + col.offsetWidth + g;
      return clamp(r - l >= view || l < x ? l : r > x + view ? r - view : x, 0, this.max(view));
    }
    reveal(col) {
      if (!over && !busy.has(this.x)) jump(this.x, this.el.scrollLeft);
      send(this.x, this.want(col)); kick();
    }
    focus(win, reveal = true) {
      if (this.focused !== win) {
        this.focused.classList.remove('is-focused');
        this.focused = win; win.classList.add('is-focused');
      }
      if (reveal && wide.matches) this.reveal(win.closest('.col'));
    }
    step(d) {
      const cols = this.cols, i = cols.indexOf(this.focused.closest('.col'));
      for (let j = i + d; cols[j]; j += d) {
        const win = cols[j].querySelector('.win');
        if (win) { pick(this.ws, win); return; }
        if (!over) break;
      }
      if (!over) this.reveal(cols[i + d] || cols[i]); // a text column: show it, keep the focus where it is
    }
    stack(d) {
      const wins = [...this.focused.closest('.col').querySelectorAll('.win')];
      const w = wins[wins.indexOf(this.focused) + d];
      if (w) pick(this.ws, w);
      return !!w;
    }
    // Change the order at once, then let every column glide from where it was.
    reorder(change, held, dx = 0, dy = 0) {
      const before = new Map(this.cols.map((c) => [c, c.offsetLeft]));
      const active = document.activeElement;
      change();
      if (this.track.contains(active)) active.focus({ preventScroll: true });
      if (moving()) for (const [c, x] of before) {
        const d = x - c.offsetLeft + (c === held ? dx : 0), y = c === held ? dy : 0;
        if (Math.abs(d) > 1 || Math.abs(y) > 1) c.animate([{ transform: `translate(${d}px, ${y}px)` }, { transform: 'none' }], { duration: MS, easing: EASE });
      }
      save();
    }
    move(col, d) {
      const other = this.cols[this.cols.indexOf(col) + d];
      if (!other) return;
      this.reorder(() => (d > 0 ? other.after(col) : other.before(col)));
      this.reveal(col); this.tell();
    }
    resize(col, p) {
      const now = this.portion(col), from = col.offsetWidth;
      const text = this.hero ? this.cols.find((c) => c.matches('.col-text')) : null;
      const most = text ? 1 - this.portion(text) : 1; // on Home the headline keeps its place
      const sizes = [...new Set(PRESETS.map((x) => Math.min(x, most)))];
      p = Math.min(most, p ?? sizes.find((x) => x > now + 0.02) ?? sizes[0]);
      col.style.setProperty('--p', p);
      this.reveal(col);
      if (moving()) col.animate([{ flexBasis: `${from}px` }, { flexBasis: `${col.offsetWidth}px` }], { duration: MS, easing: EASE });
      save(); this.tell(`, ${Math.round(p * 100)}% wide`);
    }
    portion(col) { return (col.offsetWidth + this.gap) / (this.el.clientWidth - this.gap); }
    where(win = this.focused) { const c = this.cols; return `column ${c.indexOf(win.closest('.col')) + 1} of ${c.length}`; }
    tell(extra = '') { say.textContent = `${this.focused.getAttribute('aria-label')}, ${this.where()}${extra}`; label(this); }
  }

  let over = null, active = spaces[0]; // over: null, 'open' or 'closing'
  const strips = new Map(spaces.filter((w) => w.querySelector('.strip .win')).map((w) => [w, new Strip(w)]));

  function setActive(ws) {
    active.classList.remove('is-active');
    active = ws; ws.classList.add('is-active');
    document.querySelectorAll('.bar nav a').forEach((a) => {
      if (a.hash === `#${ws.id}`) a.setAttribute('aria-current', 'true'); else a.removeAttribute('aria-current');
    });
  }
  // The keyboard and the ring move together, in Overview as in the page.
  function pick(ws, win = strips.get(ws)?.focused) {
    if (over) setActive(ws);
    if (win) strips.get(ws).focus(win);
    if (over) { aim(); hit(ws, win)?.focus({ preventScroll: true }); } else { win.focus({ preventScroll: true }); say.textContent = `${win.getAttribute('aria-label')}, ${strips.get(ws).where()}`; }
  }

  // ---- the layout lasts for the session ----
  const initial = new Map([...strips.values()].flatMap((s) => s.home.map((c) => [c, c.style.getPropertyValue('--p')])));
  const isChanged = () => [...strips.values()].some((s) => s.cols.some((c, i) => c !== s.home[i] || c.style.getPropertyValue('--p') !== initial.get(c)));
  let reset = null;
  function save() {
    const at = {};
    strips.forEach((s, ws) => {
      at[ws.id] = {
        cols: s.cols.map((c) => [s.home.indexOf(c), c.style.getPropertyValue('--p')]),
        x: over ? s.keep : s.el.scrollLeft, win: [...ws.querySelectorAll('.win')].findIndex((w) => w === s.focused), names: s.home.map((c) => c.dataset.name).join(),
      };
    });
    store.set('layout', { at, active: active.id });
    if (reset) reset.hidden = !isChanged();
  }
  function restore() {
    const saved = store.get('layout');
    if (!saved) return;
    strips.forEach((s, ws) => {
      const l = saved.at?.[ws.id];
      if (!l || l.names !== s.home.map((c) => c.dataset.name).join()) return; // the page changed since
      s.track.append(...l.cols.map(([i, p]) => { s.home[i].style.setProperty('--p', p); return s.home[i]; }));
      const wins = [...ws.querySelectorAll('.win')];
      // The saved number counts windows in the order they had on screen.
      if (wins[l.win]) s.focus(wins[l.win], false);
      if (wide.matches) { s.el.scrollLeft = l.x; jump(s.x, s.el.scrollLeft); }
    });
    return spaces.find((w) => w.id === saved.active);
  }
  addEventListener('pagehide', save);

  // ---- Overview, wide screens: the camera ----
  const cam = { s: val(1, 0.0004), x: val(0), y: val(0), gap: val(0), q: val(0, 0.004) };
  const EDGE = 24;
  let rows = [], start = null, fit = 0.46;
  const back = make('div', 'ov-back'), labels = make('nav', 'ov-labels'), tools = make('div', 'ov-tools'), cards = make('div', 'ov-cards');
  for (const [el, name] of [[tools, 'Overview tools'], [cards, 'All work']]) { el.setAttribute('role', 'region'); el.setAttribute('aria-label', name); }
  const barH = () => bar.offsetHeight;

  function measure() {
    rows = spaces.map((ws, i) => ({ ws, label: labels.children[i], top: main.offsetTop + ws.offsetTop, h: ws.offsetHeight }));
    const tall = Math.max(...rows.map((r) => r.h));
    fit = Math.min(0.6, (innerHeight - barH() - 3 * EDGE) / (2 * tall));
    root.style.setProperty('--z', fit);
  }
  const gutter = () => clamp(innerWidth * 0.17, 190, 340);
  // Camera height for a row: centred, but never past the first or the last one.
  function seat(i) {
    const r = rows[i], n = rows.length - 1, H = innerHeight, b = barH();
    const mid = b + (H - b - fit * r.h) / 2 - fit * r.top - i * EDGE;
    const top = b + EDGE - fit * rows[0].top;
    const end = H - EDGE - fit * (rows[n].top + rows[n].h) - n * EDGE;
    return clamp(mid, Math.min(end, top), top);
  }
  function aim() {
    if (!wide.matches) return;
    send(cam.s, fit); send(cam.x, gutter()); send(cam.gap, EDGE); send(cam.q, 1);
    send(cam.y, seat(spaces.indexOf(active)));
    kick();
  }
  function draw() {
    if (over && wide.matches) {
      const { s, x, y, gap, q } = cam;
      rows.forEach((r, i) => {
        const top = y.p + s.p * r.top + i * gap.p;
        r.ws.style.transform = `translate(${x.p}px, ${top - r.top + scrollY}px) scale(${s.p})`;
        r.label.style.transform = `translateY(${top}px)`;
      });
      back.style.opacity = q.p;
      tools.style.opacity = labels.style.opacity = clamp(q.p * 2 - 1, 0, 1);
      root.style.setProperty('--q', clamp(q.p * 2.5, 0, 1));
      strips.forEach((st) => st.put());
    } else strips.forEach((st) => { if (busy.has(st.x)) st.put(); });
  }

  // ---- Overview: names, links and window buttons ----
  const isPage = 'a[href^="/projects/"]';
  function projects(ws) { // [name, address] for one project, or for each window that has a page
    if (ws.dataset.page) return [['Open project', ws.dataset.page, `Open project ${ws.dataset.title}`]];
    return [...ws.querySelectorAll('.win')].flatMap((w) => { const a = w.querySelector(isPage), n = w.getAttribute('aria-label'); return a ? [[n, a.getAttribute('href'), `Open project ${n}`]] : []; });
  }
  function describe(ws) {
    const box = document.createDocumentFragment(), links = projects(ws);
    box.append(make('h2', '', ws.dataset.title));
    if (ws.dataset.line) box.append(make('p', '', ws.dataset.line));
    const list = make('div', links.length > 1 ? 'ov-list' : 'ov-open');
    for (const [text, href, full] of links) {
      const a = make('a', links.length > 1 ? '' : 'btn', text);
      a.href = href; a.setAttribute('aria-label', full);
      a.addEventListener('click', () => { setActive(ws); save(); }); // so that Back returns to this workspace
      list.append(a);
    }
    if (links.length) box.append(list);
    return box;
  }
  const hit = (ws, win) => (win || ws).querySelector(':scope > .hit');
  function label(s) {
    s.ws.querySelectorAll('.win').forEach((w) => hit(s.ws, w)?.setAttribute('aria-label', `${w.getAttribute('aria-label')}, ${s.ws.dataset.title}, ${s.where(w)}`));
  }
  const quiet = '.win > *, .col-text > *, .ws-head > *, .last, .is-last .foot'; // unreachable while zoomed out
  function dress() {
    main.querySelectorAll(quiet).forEach((e) => { e.inert = true; });
    for (const ws of spaces) {
      const s = strips.get(ws);
      for (const at of s ? ws.querySelectorAll('.win') : [ws]) {
        const b = make('button', 'hit');
        b.type = 'button'; b.setAttribute('aria-label', ws.dataset.title);
        at.append(b);
      }
      if (s) label(s);
    }
    if (stale) wallpaper();
  }
  function undress() {
    main.querySelectorAll('.hit').forEach((e) => e.remove());
    main.querySelectorAll(quiet).forEach((e) => { e.inert = false; });
  }
  // Each workspace carries its own still of the wallpaper. They are painted ahead, in idle time, so the zoom starts smoothly.
  let painting = 0, stale = true;
  const later = window.requestIdleCallback || ((f) => setTimeout(f, 200));
  function wallpaper() {
    const near = spaces.indexOf(active), all = [...(wide.matches ? main : cards).querySelectorAll('.ws-wall')];
    const order = all.map((c, i) => [Math.abs(i - near), c]).sort((a, b) => a[0] - b[0]).map((x) => x[1]);
    const mine = ++painting;
    const next = (i) => { if (mine !== painting || !order[i]?.isConnected) return; SD.wall.paint(order[i]); if (i + 1 < order.length) requestAnimationFrame(() => next(i + 1)); };
    stale = false;
    if (over) { next(0); if (order[1]) SD.wall.paint(order[1]); } else next(0);
  }
  function repaint() { if (over) wallpaper(); else { stale = true; later(() => { if (stale && !over && wide.matches) wallpaper(); }); } }
  document.addEventListener('wallchange', repaint);

  function build() {
    if (labels.isConnected) return;
    labels.setAttribute('aria-label', 'All work');
    spaces.forEach((ws) => { const d = make('div', 'ov-label'); d.append(describe(ws)); labels.append(d); });
    const keys = make('ul');
    for (const [k, what] of [['Arrows', 'choose'], ['Shift + arrows', 'move'], ['Enter', 'zoom in'], ['Esc', 'go back']]) {
      const li = make('li'); li.append(make('kbd', '', k), ` ${what}`); keys.append(li);
    }
    tools.append(keys);
    reset = make('button', 'btn', 'Reset layout');
    reset.type = 'button'; reset.hidden = !isChanged();
    reset.addEventListener('click', () => {
      strips.forEach((s) => {
        s.reorder(() => { s.home.forEach((c) => c.style.setProperty('--p', initial.get(c))); s.track.append(...s.home); });
        send(s.x, s.want(s.focused.closest('.col'))); label(s);
      });
      save(); pick(active); say.textContent = 'Layout reset';
    });
    tools.append(reset);
    root.classList.add('has-ov');
    main.before(back, labels, tools, cards);
  }

  // ---- Overview, small screens: a list of cards with one real window each ----
  function copy(from) { // a picture of an element: pixels of canvases included, nothing in it reachable
    const to = from.cloneNode(true), a = from.querySelectorAll('canvas'), b = to.querySelectorAll('canvas');
    a.forEach((c, i) => { if (c.width && c.height) b[i].getContext('2d').drawImage(c, 0, 0); });
    [to, ...to.querySelectorAll('[id]')].forEach((e) => e.removeAttribute('id'));
    return to;
  }
  function deal() {
    cards.replaceChildren();
    const sw = copy(document.querySelector('.bar .swatches'));
    const top = make('div', 'ov-top');
    top.append(make('h2', '', 'All work'), sw);
    cards.append(top);
    for (const ws of spaces) {
      const card = make('section', 'ov-card'), view = make('div', 'ov-view'), wall = make('canvas', 'ws-wall');
      const zoom = make('button', 'hit'), shot = copy(strips.get(ws)?.focused || ws.querySelector('.last > *'));
      shot.classList.remove('is-focused'); shot.inert = true; shot.setAttribute('aria-hidden', 'true');
      wall.setAttribute('aria-hidden', 'true');
      zoom.type = 'button'; zoom.setAttribute('aria-label', `Go to ${ws.dataset.title}`);
      view.append(wall, shot, zoom);
      card.append(view, describe(ws));
      card.addEventListener('click', (e) => { if (!e.target.closest('a')) go(ws, null, view); });
      card.classList.toggle('is-now', ws === active);
      cards.append(card);
    }
    const all = cards.querySelectorAll('.ov-card');
    wallpaper();
    all[spaces.indexOf(active)].scrollIntoView({ block: 'nearest', behavior: 'instant' });
    all[spaces.indexOf(active)].querySelector('.hit').focus({ preventScroll: true });
  }

  // ---- Overview: open, choose, go back ----
  const toggles = document.querySelectorAll('[data-overview]');
  const press = (on) => toggles.forEach((t) => { if (t.hasAttribute('aria-pressed')) t.setAttribute('aria-pressed', on); });
  let opener = null;
  function open(push = true) {
    if (over === 'open') return;
    if (push) history.pushState({ overview: 1 }, '');
    press(true);
    if (over === 'closing') { over = 'open'; rest = null; strips.forEach((s) => send(s.x, 0)); pick(active); return; } // changed their mind on the way
    build();
    opener = document.activeElement;
    const y = scrollY, bars = innerWidth - root.clientWidth;
    start = { y, active, x: new Map() };
    over = 'open';
    if (bars) document.body.style.paddingRight = `${bars}px`; // the scrollbar goes; the page must not move
    root.classList.add('overview');
    if (scrollY !== y) scrollTo({ top: y, behavior: 'instant' });
    reset.hidden = !isChanged();
    if (!wide.matches) {
      main.inert = true;
      deal();
      if (moving()) cards.animate([{ opacity: 0, transform: 'scale(1.06)' }, { opacity: 1, transform: 'none' }], { duration: MS, easing: EASE });
      say.textContent = 'All work. Choose a card, or press Back.';
      return;
    }
    strips.forEach((s) => { s.keep = s.el.scrollLeft; start.x.set(s, s.keep); jump(s.x, s.keep); s.el.scrollLeft = 0; });
    measure();
    jump(cam.s, 1); jump(cam.x, 0); jump(cam.y, -y); jump(cam.gap, 0); jump(cam.q, 0);
    strips.forEach((s) => send(s.x, 0));
    draw(); dress(); pick(active);
    say.textContent = 'Overview. Arrow keys choose a window, Enter zooms in, Escape goes back.';
  }
  // One movement: scale, height and the strip travel together, straight to the end position.
  function land(y, done) {
    over = 'closing';
    press(false);
    if (drag) drag.end(false);
    if (!wide.matches) { finish(y, done); return; }
    strips.forEach((s) => { s.keep = clamp(s.keep, 0, s.max(s.el.clientWidth)); send(s.x, s.keep); });
    send(cam.s, 1); send(cam.x, 0); send(cam.gap, 0); send(cam.q, 0); send(cam.y, -y);
    rest = () => finish(y, done);
    kick();
  }
  function finish(y, done) {
    over = null;
    if (wide.matches) undress();
    main.inert = false;
    cards.replaceChildren();
    root.classList.remove('overview');
    document.body.style.paddingRight = '';
    spaces.forEach((ws) => { ws.style.transform = ''; });
    strips.forEach((s) => { s.track.style.transform = ''; });
    scrollTo({ top: y, behavior: 'instant' });
    if (wide.matches) strips.forEach((s) => { s.el.scrollLeft = s.keep; jump(s.x, s.el.scrollLeft); });
    done?.(); save();
  }
  function go(ws, col, from) {
    if (over !== 'open') return;
    const s = strips.get(ws), win = s?.focused;
    setActive(ws);
    if (s) s.keep = s.want(col || win.closest('.col'), s.el.clientWidth, s.keep);
    if (history.state?.overview) history.replaceState(null, '', `#${ws.id}`);
    if (from && moving()) { // the card grows into its section
      const b = from.getBoundingClientRect(), ghost = cards.cloneNode(false), pic = copy(from);
      ghost.classList.add('is-ghost'); ghost.setAttribute('aria-hidden', 'true'); ghost.append(pic); document.body.append(ghost);
      pic.style.width = `${b.width}px`;
      pic.animate([{ transform: `translate(${b.left}px, ${b.top}px)`, opacity: 1 }, { transform: `translate(0, ${barH()}px) scale(${innerWidth / b.width})`, opacity: 0 }], { duration: MS + 60, easing: EASE, fill: 'forwards' }).finished.finally(() => ghost.remove());
    }
    const to = clamp(main.offsetTop + ws.offsetTop - barH(), 0, main.offsetTop + main.offsetHeight + parseFloat(getComputedStyle(document.body).paddingBottom) - innerHeight);
    land(to, () => {
      if (win) win.focus({ preventScroll: true });
      else { ws.tabIndex = -1; ws.focus({ preventScroll: true }); }
      say.textContent = ws.dataset.title;
    });
  }
  function leave() { // back to where Overview was opened
    if (over !== 'open') return;
    setActive(start.active);
    if (wide.matches) strips.forEach((s) => { s.keep = start.x.get(s); });
    land(start.y, () => { (opener?.isConnected && opener !== document.body ? opener : strips.get(active)?.focused)?.focus({ preventScroll: true }); say.textContent = `Overview closed, ${active.dataset.title}`; });
    if (history.state?.overview === 1) history.back();
    else if (history.state?.overview) history.replaceState(null, '', location.pathname); // came here directly: stay on the site
  }
  addEventListener('popstate', (e) => { if (e.state?.overview) open(false); else leave(); });

  toggles.forEach((t) => t.addEventListener('click', (e) => {
    if (e.ctrlKey || e.metaKey || e.shiftKey) return;
    e.preventDefault();
    if (over === 'open') go(active); else open();
  }));
  // Links of the bar zoom to their workspace.
  bar.addEventListener('click', (e) => {
    const a = e.target.closest('a[href^="#"]:not([data-overview])'), ws = a && spaces.find((w) => `#${w.id}` === a.hash);
    if (over === 'open' && ws) { e.preventDefault(); go(ws, strips.get(ws)?.cols[0]); }
  });
  main.addEventListener('click', (e) => {
    if (dragged) { dragged = false; e.preventDefault(); e.stopPropagation(); return; }
    const ws = e.target.closest('.ws'), win = e.target.closest('.win'), s = strips.get(ws);
    if (over) {
      e.preventDefault(); e.stopPropagation();
      if (!ws || over !== 'open') return;
      if (win) s.focus(win, false);
      go(ws, win ? null : e.target.closest('.col'));
    } else if (win && s) s.focus(win);
  }, true);
  main.addEventListener('focusin', (e) => {
    const win = e.target.closest('.win'), ws = e.target.closest('.ws'), s = strips.get(ws);
    if (!win || !s || !e.target.matches(':focus-visible')) return;
    if (over !== 'open') { if (!over) s.focus(win); return; }
    if (ws !== active || win !== s.focused) pick(ws, win); // Tab moves the camera too
  });

  document.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey || e.defaultPrevented || e.target.matches?.('input, textarea, select, [contenteditable]')) return;
    const key = e.key.length === 1 ? e.key.toLowerCase() : e.key;
    if (key === 'Escape' && drag) { e.preventDefault(); drag.end(false); return; }
    if (key === 'Escape' && over) { e.preventDefault(); leave(); return; }
    if (key === 'o' && !e.shiftKey) { e.preventDefault(); if (over === 'open') go(active); else open(); return; }
    if (!wide.matches || drag || over === 'closing') return;
    const s = strips.get(active), col = s?.focused.closest('.col');
    const inside = e.target.closest?.('.ws'), onPage = e.target === document.body;
    const across = { ArrowLeft: -1, ArrowRight: 1 }[key], down = { ArrowUp: -1, ArrowDown: 1 }[key];
    if (over) {
      const page = down ?? { PageUp: -1, PageDown: 1 }[key];
      const edge = { Home: spaces[0], End: spaces.at(-1) }[key];
      if (across) { if (s) e.shiftKey ? s.move(col, across) : s.step(across); }
      else if (page) { if (!(down && !e.shiftKey && s?.stack(down))) { const n = spaces[spaces.indexOf(active) + page]; if (n && !e.shiftKey) pick(n); } }
      else if (edge) pick(edge);
      else if (key === 'r' && s) s.resize(col);
      else if (key === 'f' && s) s.resize(col, s.portion(col) > 0.95 ? 0.5 : 1);
      else return;
      e.preventDefault();
      return;
    }
    if (!s || (!inside && !onPage) || e.target.closest('.code')) return;
    if (across) { e.preventDefault(); e.shiftKey ? s.move(col, across) : s.step(across); return; }
    if (!inside) return; // width keys only while a window has focus
    if (down && e.target.matches('.win') && s.stack(down)) e.preventDefault();
    else if (key === 'r') s.resize(col);
    else if (key === 'f') s.resize(col, s.portion(col) > 0.95 ? 0.5 : 1);
  });

  // ---- Overview: wheel, trackpad and finger ----
  let idle = 0, notch = 0, side = 0, from = null;
  const nearest = () => spaces.reduce((a, _, i) => (Math.abs(seat(i) - cam.y.g) < Math.abs(seat(a) - cam.y.g) ? i : a), 0);
  function pan(ws, dx, dy) {
    const s = strips.get(ws);
    if (Math.abs(dx) > Math.abs(dy)) {
      if (!s) return;
      if (s.max()) send(s.x, clamp(s.x.g + dx / fit, 0, s.max()));
      else { // everything is in view already: sideways movement chooses columns
        side = Math.sign(side) === Math.sign(dx) ? side + dx : dx;
        if (Math.abs(side) > 90) { if (ws !== active) pick(ws); s.step(Math.sign(side)); side = 0; }
        return;
      }
    }
    else {
      from ??= spaces.indexOf(active);
      send(cam.y, clamp(cam.y.g - dy, seat(spaces.length - 1), seat(0)));
      const n = spaces[nearest()];
      if (n !== active) setActive(n);
    }
    kick();
    clearTimeout(idle);
    idle = setTimeout(() => {
      const row = from; from = null;
      if (over !== 'open' || drag) return;
      if (row !== null && spaces[row] === active) { // a short flick is enough for the next workspace, as in niri
        const n = row + Math.sign(seat(row) - cam.y.g);
        if (spaces[n] && Math.abs(cam.y.g - seat(row)) > Math.abs(seat(n) - seat(row)) * 0.2) { pick(spaces[n]); return; }
      }
      pick(active);
    }, 160);
  }
  addEventListener('wheel', (e) => {
    if (!over || !wide.matches || e.ctrlKey) return;
    e.preventDefault();
    if (over !== 'open' || drag) return;
    const across = e.shiftKey && !e.deltaX ? e.deltaY : e.deltaX, up = e.shiftKey ? 0 : e.deltaY, unit = e.deltaMode ? 40 : 1;
    if (!across && (e.deltaMode || Math.abs(up) >= 100)) { // a mouse wheel: one notch, one workspace
      if (e.timeStamp - notch < 150) return;
      notch = e.timeStamp;
      const n = spaces[spaces.indexOf(active) + Math.sign(up)];
      if (n) pick(n);
    } else pan(e.target.closest?.('.ws') || active, across * unit, up * unit);
  }, { passive: false });

  // ---- drag a window to move its column, drag the gap to resize it ----
  let dragged = false, drag = null;
  main.addEventListener('pointerdown', (e) => {
    dragged = false;
    if (drag || e.button || !wide.matches || over === 'closing') return;
    const ws = e.target.closest('.ws'), s = strips.get(ws);
    if (e.pointerType !== 'mouse') { if (over) swipe(e, ws); return; }
    const grip = !over && e.target.closest('.grip');
    const held = over ? e.target.closest('.win') : e.target.closest('.win-bar') && !e.target.closest('button, a') && e.target.closest('.win');
    if (!s || (!grip && !held)) return;
    e.preventDefault();
    const col = e.target.closest('.col'), cols = s.cols, from = cols.indexOf(col), others = cols.filter((c) => c !== col);
    const z = over ? fit : 1, w0 = col.offsetWidth, mark = make('i', 'drop');
    let x = e.clientX, y = e.clientY, live = false, to = from, frame = 0, dx = 0, dy = 0;
    if (!busy.has(s.x) && !over) jump(s.x, s.el.scrollLeft);
    const x0 = x, y0 = y, pan0 = s.x.p;
    const place = () => {
      if (grip) {
        const text = s.hero ? cols.find((c) => c.matches('.col-text')) : null;
        const p = (w0 + x - x0 + s.gap) / (s.el.clientWidth - s.gap);
        col.style.setProperty('--p', clamp(p, 0.22, text && text !== col ? 1 - s.portion(text) : 1).toFixed(4));
        return;
      }
      dx = (x - x0) / z + s.x.p - pan0; dy = over ? (y - y0) / z : 0;
      col.style.transform = `translate(${dx}px, ${dy}px)`;
      const box = s.el.getBoundingClientRect(), at = (x - box.left) / z + s.x.p;
      const inside = !over || (y > box.top - EDGE && y < box.bottom + EDGE);
      to = inside ? others.filter((c) => c.offsetLeft + c.offsetWidth / 2 < at).length : from;
      mark.hidden = to === from;
      const next = others[to], prev = others[to - 1];
      mark.style.left = `${next ? next.offsetLeft - s.gap / 2 : prev.offsetLeft + prev.offsetWidth + s.gap / 2}px`;
    };
    const edge = () => { // the camera follows a window held against the edge of the screen
      const d = x > innerWidth - 60 ? 14 : x < 60 ? -14 : 0, n = clamp(s.x.p + d / z, 0, s.max());
      if (d && n !== s.x.p) { jump(s.x, n); s.put(); place(); }
      frame = requestAnimationFrame(edge);
    };
    const move = (m) => {
      x = m.clientX; y = m.clientY;
      if (!live) {
        if (Math.hypot(x - x0, y - y0) < 6) return;
        live = true;
        if (over) setActive(ws);
        s.focus(held || col.querySelector('.win') || s.focused, false);
        root.classList.add(grip ? 'is-sizing' : 'is-dragging'); col.classList.add('is-held');
        if (!grip) { s.track.append(mark); frame = requestAnimationFrame(edge); }
      }
      place();
    };
    const up = () => drag?.end(true);
    const stop = () => drag?.end(false);
    drag = {
      end(ok) {
        drag = null;
        removeEventListener('pointermove', move); removeEventListener('pointerup', up); removeEventListener('pointercancel', stop); removeEventListener('blur', stop);
        cancelAnimationFrame(frame);
        root.classList.remove('is-dragging', 'is-sizing'); col.classList.remove('is-held');
        mark.remove(); col.style.transform = '';
        if (!live) { if (!over && ok) s.focus(held || s.focused); return; }
        dragged = true; setTimeout(() => { dragged = false; });
        if (grip) { if (!ok) col.style.setProperty('--p', (w0 + s.gap) / (s.el.clientWidth - s.gap)); s.reveal(col); save(); return; }
        s.reorder(() => { if (ok && to !== from) { if (others[to]) others[to].before(col); else others.at(-1).after(col); } }, col, dx, dy);
        if (over !== 'closing') { s.reveal(col); if (over) pick(ws, s.focused); }
        if (ok && to !== from) s.tell();
      },
    };
    addEventListener('pointermove', move); addEventListener('pointerup', up); addEventListener('pointercancel', stop); addEventListener('blur', stop);
  });
  function swipe(e, ws) {
    let x = e.clientX, y = e.clientY, axis = '';
    const move = (m) => {
      if (m.pointerId !== e.pointerId) return;
      const dx = x - m.clientX, dy = y - m.clientY;
      if (!axis && Math.hypot(dx, dy) < 8) return;
      axis ||= Math.abs(dx) > Math.abs(dy) ? 'x' : 'y'; dragged = true;
      x = m.clientX; y = m.clientY;
      if (over === 'open') axis === 'x' ? pan(ws || active, dx, 0) : pan(ws || active, 0, dy);
    };
    const end = () => { removeEventListener('pointermove', move); removeEventListener('pointerup', end); removeEventListener('pointercancel', end); setTimeout(() => { dragged = false; }); };
    addEventListener('pointermove', move); addEventListener('pointerup', end); addEventListener('pointercancel', end);
  }

  // ---- start ----
  const io = new IntersectionObserver((es) => { for (const e of es) if (e.isIntersecting && !over) setActive(e.target); }, { rootMargin: '-45% 0px -54% 0px' });
  let width = innerWidth;
  spaces.forEach((ws) => { const c = make('canvas', 'ws-wall'); c.setAttribute('aria-hidden', 'true'); ws.prepend(c); });
  repaint();
  addEventListener('resize', () => {
    const turned = innerWidth !== width; width = innerWidth;
    if (!over) repaint();
    if (!over || (!wide.matches && !labels.offsetParent && !turned)) return;
    if (over === 'open' && wide.matches === main.inert) { // crossed the small-screen limit
      main.inert = false; busy.clear(); rest = null; undress();
      const y = start.y; finish(y); press(false);
      if (history.state?.overview) history.replaceState(null, '', location.pathname);
    } else if (over === 'open' && wide.matches) { measure(); aim(); wallpaper(); }
  });
  const was = restore();
  setActive(was || active);
  spaces.forEach((ws) => io.observe(ws));
  const direct = () => { if (location.hash === '#overview') { history.replaceState({ overview: 'direct' }, '', location.pathname); open(false); } };
  addEventListener('hashchange', direct);
  if (history.state?.overview) { if (was) setActive(was); open(false); } else direct();
})();
