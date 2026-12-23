// Live view of the AI HOME scoring pipeline on simulated readings.
(() => {
  const ORDER = ['cpu', 'ram', 'network', 'error_rate', 'disk'];
  const KEEP = 90, COOLDOWN = 4; // one reading a minute; ANOMALY_ALERT_COOLDOWN_SEC = 240
  const fmt = { cpu: (v) => `${v.toFixed(1)}%`, ram: (v) => `${v.toFixed(1)}%`, disk: (v) => `${v.toFixed(1)}%`, network: (v) => `${v.toFixed(1)} Mbps`, error_rate: (v) => `${v.toFixed(1)}/min` };

  document.querySelectorAll('[data-monitor]').forEach((root) => {
    const $ = (s) => root.querySelector(s);
    const canvas = $('canvas'), ctx = canvas.getContext('2d');
    const model = createModel(), log = [];
    const sliders = [...root.querySelectorAll('input[type=range]')];
    let seed = 11, n = 0, burst = 0, load = 0, sent = -99, alert = null, w, h, timer = 0, drawn = false;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647 - 0.5);

    function read() {
      load = burst > 0 ? 1 : load < 0.02 ? 0 : load * 0.9; // the load drains instead of stopping dead
      if (burst) burst--;
      const held = Object.fromEntries(sliders.map((s) => [s.name, +s.value]));
      const base = { cpu: 24, ram: 47, network: 9.5, error_rate: 1, disk: 38, ...held };
      const peak = { cpu: 85, ram: 70, network: 68, error_rate: 4 };
      for (const k in peak) base[k] += Math.max(0, peak[k] - base[k]) * load;
      const m = {
        cpu: base.cpu + rnd() * 3 + Math.sin(n / 9) * 1.2, ram: base.ram + rnd() * 1.2, network: base.network + rnd() * 1.6,
        error_rate: Math.max(0, base.error_rate + rnd()), disk: base.disk + Math.min(1, n / 900),
      };
      for (const k in m) m[k] = Math.max(0, k === 'network' || k === 'error_rate' ? m[k] : Math.min(100, m[k]));
      const r = model(m);
      log.push({ m, ...r });
      if (log.length > KEEP) log.shift();
      if (r.severity !== 'OK' && n - sent >= COOLDOWN && r.score >= 1.8) { sent = n; alert = { ...r, m }; }
      n++;
    }

    function chart() {
      const c = (v) => SD.css(v);
      const ink = c('--dim'), line = c('--line'), acc = c('--acc'), crit = c('--crit'), warn = c('--warn');
      const L = 34, R = w - 2, split = h * 0.64, top = 10, sTop = split + 24, sBot = h - 4;
      const X = (i) => L + (R - L) * (i + KEEP - log.length) / (KEEP - 1);
      const Y = (v) => split - (split - top) * Math.min(100, Math.max(0, v)) / 100;
      const S = (v) => sBot - (sBot - sTop) * Math.min(1, v / 7);
      ctx.clearRect(0, 0, w, h);
      ctx.font = '11px "Commit Mono", monospace'; ctx.textBaseline = 'middle';
      ctx.lineWidth = 1; ctx.strokeStyle = line; ctx.fillStyle = ink;
      for (const v of [0, 50, 100]) { ctx.beginPath(); ctx.moveTo(L, Y(v)); ctx.lineTo(R, Y(v)); ctx.stroke(); ctx.fillText(v, 0, Y(v) + (v === 100 ? 3 : v ? 0 : -3)); }
      ctx.globalAlpha = 0.22; ctx.fillStyle = acc; ctx.beginPath();
      log.forEach((d, i) => ctx.lineTo(X(i), Y(d.mean + d.std)));
      for (let i = log.length - 1; i >= 0; i--) ctx.lineTo(X(i), Y(log[i].mean - log[i].std));
      ctx.fill(); ctx.globalAlpha = 1;
      ctx.strokeStyle = c('--ink'); ctx.lineWidth = 1.75; ctx.lineJoin = 'round'; ctx.beginPath();
      log.forEach((d, i) => ctx.lineTo(X(i), Y(d.m.cpu))); ctx.stroke();
      const bw = Math.max(1.5, (R - L) / KEEP - 1.5);
      log.forEach((d, i) => {
        ctx.fillStyle = d.score >= 4.2 ? crit : d.score >= 1.8 ? warn : ink;
        ctx.globalAlpha = d.score >= 1.8 ? 1 : 0.55;
        ctx.fillRect(X(i) - bw, S(d.score), bw, sBot - S(d.score));
      });
      ctx.globalAlpha = 1; ctx.setLineDash([3, 4]); ctx.lineWidth = 1;
      for (const [v, col] of [[1.8, warn], [4.2, crit]]) {
        ctx.strokeStyle = col; ctx.beginPath(); ctx.moveTo(L, S(v)); ctx.lineTo(R, S(v)); ctx.stroke();
        ctx.fillStyle = ink; ctx.fillText(v.toFixed(1), 0, S(v));
      }
      ctx.setLineDash([]);
    }

    function show() {
      const d = log[log.length - 1];
      $('[data-severity]').textContent = d.severity;
      root.dataset.level = d.severity;
      $('[data-score]').textContent = d.score.toFixed(2);
      $('[data-confidence]').textContent = `${Math.round(d.confidence * 100)}%`;
      for (const k of ORDER) {
        const el = $(`[data-metric="${k}"]`);
        if (!el) continue;
        el.querySelector('[data-value]').textContent = fmt[k](d.m[k]);
        el.classList.toggle('is-hot', d.active.includes(k));
      }
      d.parts.forEach((p) => {
        const el = $(`[data-part="${p.name}"]`);
        if (!el) return;
        el.querySelector('[data-z]').textContent = p.z === null ? '' : Math.abs(p.z).toFixed(2);
        el.querySelector('[data-points]').textContent = p.points.toFixed(2);
        el.querySelector('i').style.transform = `scaleX(${Math.min(1, p.points / 3.5)})`;
      });
      const out = $('[data-alert]') || document.querySelector('[data-alert-copy]');
      if (out && alert && out.dataset.n !== String(sent)) {
        out.dataset.n = sent;
        const m = (v) => v.toFixed(1);
        out.replaceChildren();
        let box;
        const row = (tag, text) => { if (tag === 'b') out.append(box = document.createElement('p')); const e = document.createElement(tag); e.textContent = text; box.append(e); };
        row('b', `AI Anomaly ${alert.severity}`);
        row('span', `Score: ${alert.score.toFixed(3)} | Confidence: ${alert.confidence.toFixed(2)}`);
        row('span', `CPU: ${m(alert.m.cpu)}% RAM: ${m(alert.m.ram)}% DISK: ${m(alert.m.disk)}% ERR: ${m(alert.m.error_rate)}/min`);
        row('span', `Signals: ${alert.active.join(', ') || 'none'}`);
        row('b', 'Recommended actions');
        alert.actions.forEach((a) => row('span', `- ${a}`));
      }
      chart(); drawn = true;
    }

    function size() {
      const b = canvas.getBoundingClientRect(), k = document.documentElement.classList.contains('overview') ? 0 : 1;
      if (!k || !b.width) return;
      const d = Math.min(2, devicePixelRatio || 1);
      w = b.width; h = b.height; canvas.width = w * d; canvas.height = h * d;
      ctx.setTransform(d, 0, 0, d, 0, 0);
      if (drawn) chart();
    }

    // Start with a full window that already holds one incident and its recovery.
    for (let i = 0; i < KEEP; i++) { if (i === 50) burst = 6; read(); }
    size(); show();
    document.fonts.ready.then(chart);
    new ResizeObserver(size).observe(canvas);
    SD.onChange(chart);

    const loop = () => { read(); show(); };
    new IntersectionObserver(([e]) => {
      clearInterval(timer); timer = 0;
      if (e.isIntersecting) timer = setInterval(() => { if (!document.hidden && (!SD.reduced.matches || load > 0)) loop(); }, 900); // reduced motion: only a load test moves it
    }).observe(canvas);

    const stress = $('[data-stress]');
    stress?.addEventListener('click', () => {
      burst = 6; loop();
      stress.disabled = true; stress.textContent = 'Load is running';
      setTimeout(() => { stress.disabled = false; stress.textContent = 'Run a load test'; }, 5400);
    });
    sliders.forEach((s) => s.addEventListener('input', () => { s.nextElementSibling.textContent = fmt[s.name](+s.value); }));
    root.querySelectorAll('[data-preset]').forEach((b) => b.addEventListener('click', () => {
      const v = JSON.parse(b.dataset.preset);
      sliders.forEach((s) => { s.value = v[s.name]; s.dispatchEvent(new Event('input')); });
      loop();
    }));
  });
})();
