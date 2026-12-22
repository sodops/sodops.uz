// The landscape on the home and 404 pages: the cut and the snow.
// Snow follows wallctl's rule: it moves on mains power and holds one frame on battery.
(function () {
  var scene = document.querySelector('.scene');
  if (!scene) return;
  var halves = scene.querySelectorAll('.scene__half');
  var seam = scene.querySelector('.scene__seam');
  var still = window.matchMedia('(prefers-reduced-motion: reduce)');
  var W = 0, H = 0;

  // ---------- the cut: a line through the whole scene; each half keeps one side and slides along it
  var line = null, sparks = [];
  function defaultLine() { return W > 700 ? [0, 0.84 * H, W, 0.1 * H] : [0, 0.38 * H, W, 0.08 * H]; }
  function setCut(l) {
    line = l;
    var dx = l[2] - l[0], dy = l[3] - l[1], len = Math.hypot(dx, dy) || 1;
    if (dx < 0) { dx = -dx; dy = -dy; }
    dx /= len; dy /= len;
    var R = 2 * (W + H), cx = (l[0] + l[2]) / 2, cy = (l[1] + l[3]) / 2;
    var a = [cx - dx * R, cy - dy * R], b = [cx + dx * R, cy + dy * R];
    // the normal that points up the screen (left for a vertical cut)
    var n = [dy * R, -dx * R];
    function poly(s) {
      return 'polygon(' + [a, b, [b[0] + n[0] * s, b[1] + n[1] * s], [a[0] + n[0] * s, a[1] + n[1] * s]]
        .map(function (p) { return p[0].toFixed(1) + 'px ' + p[1].toFixed(1) + 'px'; }).join() + ')';
    }
    halves[0].style.clipPath = poly(1);
    halves[1].style.clipPath = poly(-1);
    scene.style.setProperty('--dx', dx.toFixed(4));
    scene.style.setProperty('--dy', dy.toFixed(4));
    var t = [dy * 0.8, -dx * 0.8];
    seam.style.clipPath = 'polygon(' + [[a[0] + t[0], a[1] + t[1]], [b[0] + t[0], b[1] + t[1]], [b[0] - t[0], b[1] - t[1]], [a[0] - t[0], a[1] - t[1]]]
      .map(function (p) { return p[0].toFixed(1) + 'px ' + p[1].toFixed(1) + 'px'; }).join() + ')';
  }
  var timer = 0;
  function strike(l) {
    clearTimeout(timer);
    scene.classList.remove('is-cut', 'is-struck');
    setCut(l);
    void scene.offsetWidth;
    scene.classList.add('is-struck');
    timer = setTimeout(function () { scene.classList.add('is-cut'); }, still.matches ? 0 : 260);
    if (still.matches) return;
    for (var i = 0; i < 90; i++) {
      var k = Math.random();
      sparks.push({ x: l[0] + (l[2] - l[0]) * k, y: l[1] + (l[3] - l[1]) * k, vx: (Math.random() - 0.5) * 260, vy: (Math.random() - 0.7) * 200, a: 1 });
    }
    sync();
  }

  // ---------- drawing a cut with the pointer
  var from = null, trail = null;
  scene.addEventListener('pointerdown', function (e) {
    if (e.button || e.target.closest('a, button')) return;
    from = [e.clientX, e.clientY - scene.getBoundingClientRect().top];
    if (e.pointerType === 'mouse') e.preventDefault();
  });
  window.addEventListener('pointermove', function (e) {
    if (from) { trail = [from[0], from[1], e.clientX, e.clientY - scene.getBoundingClientRect().top]; sync(); }
    if (e.pointerType === 'mouse' && !still.matches && visible) {
      scene.style.setProperty('--mx', (e.clientX / W - 0.5).toFixed(3));
      scene.style.setProperty('--my', (e.clientY / H - 0.5).toFixed(3));
    }
  }, { passive: true });
  function drop(ok) {
    if (ok && trail && Math.hypot(trail[2] - trail[0], trail[3] - trail[1]) > 90) strike(trail);
    from = trail = null;
  }
  window.addEventListener('pointerup', function () { drop(true); });
  window.addEventListener('pointercancel', function () { drop(false); });
  var slash = scene.querySelector('[data-slash]');
  if (slash) {
    slash.hidden = false;
    slash.addEventListener('click', function () {
      var up = Math.random() < 0.5, y = H * (0.15 + Math.random() * 0.25), tilt = H * (0.25 + Math.random() * 0.4);
      strike(up ? [0, y + tilt, W, y] : [0, y, W, y + tilt]);
    });
  }

  // ---------- snow
  var canvas = scene.querySelector('canvas');
  var button = scene.querySelector('[data-snow]');
  var note = scene.querySelector('[data-snow-note]');
  var ctx = canvas.getContext('2d');
  var flakes = Array.from({ length: 170 }, function () { return { x: Math.random(), y: Math.random(), z: 0.25 + Math.random() * 0.75 }; });
  var last = 0, frame = 0, onBattery = false, visible = true, choice = null;
  function draw() {
    ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = '#eef4fb';
    flakes.forEach(function (f) {
      ctx.globalAlpha = 0.16 + f.z * 0.5;
      ctx.beginPath();
      ctx.arc(f.x * W, f.y * H, f.z * 1.6, 0, 7);
      ctx.fill();
    });
    sparks.forEach(function (s) { ctx.globalAlpha = s.a; ctx.fillRect(s.x, s.y, 2.2, 2.2); });
    if (trail) {
      ctx.globalAlpha = 1;
      ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.5; ctx.shadowColor = '#bcd8ff'; ctx.shadowBlur = 14;
      ctx.beginPath(); ctx.moveTo(trail[0], trail[1]); ctx.lineTo(trail[2], trail[3]); ctx.stroke();
      ctx.shadowBlur = 0;
    }
  }
  function step(now) {
    // about 30 frames a second is enough for snow and halves its cost
    if (now - last < 30) { frame = requestAnimationFrame(step); return; }
    var dt = Math.min(60, now - last) / 1000;
    last = now;
    if (wanted()) flakes.forEach(function (f) {
      f.y += dt * (0.012 + f.z * 0.035);
      f.x -= dt * f.z * 0.014;
      if (f.y > 1) f.y -= 1;
      if (f.x < 0) f.x += 1;
    });
    sparks = sparks.filter(function (s) { s.x += s.vx * dt; s.y += s.vy * dt; s.vy += 160 * dt; s.a -= dt * 1.1; return s.a > 0; });
    draw();
    frame = wanted() || sparks.length || trail ? requestAnimationFrame(step) : 0;
  }
  function wanted() { return choice === null ? !onBattery && !still.matches : choice; }
  function sync() {
    if (visible && (wanted() || sparks.length || trail)) { if (!frame) { last = performance.now(); frame = requestAnimationFrame(step); } }
    else { cancelAnimationFrame(frame); frame = 0; if (W) draw(); }
    if (button) { button.hidden = false; button.textContent = wanted() ? 'Stop the snow' : 'Let it snow'; }
    if (note) note.textContent = choice === null && onBattery ? 'You are on battery, so the snow holds still.' : '';
  }
  if (button) button.addEventListener('click', function () { choice = !wanted(); sync(); });
  new IntersectionObserver(function (entries) { visible = entries[0].isIntersecting; sync(); }).observe(scene);
  // the header gets its own ground as soon as the scene's links would run under it
  new IntersectionObserver(function (entries) { document.body.classList.toggle('is-past-scene', !entries[0].isIntersecting); }, { rootMargin: '-60% 0px 0px' }).observe(scene);
  if (navigator.getBattery)
    navigator.getBattery().then(function (battery) {
      function read() { onBattery = !battery.charging; sync(); }
      battery.addEventListener('chargingchange', read);
      read();
    }).catch(function () {});
  still.addEventListener('change', sync);

  // ---------- size
  function resize() {
    var w = scene.clientWidth, h = scene.clientHeight;
    if (w === W && h === H) return;
    var sx = W ? w / W : 1, sy = H ? h / H : 1, had = line;
    W = w; H = h;
    var ratio = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = W * ratio; canvas.height = H * ratio;
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    if (had) setCut([had[0] * sx, had[1] * sy, had[2] * sx, had[3] * sy]);
    draw();
  }
  window.addEventListener('resize', resize);
  resize();
  setCut(defaultLine());
  if (still.matches) scene.classList.add('is-struck', 'is-cut');
  else setTimeout(function () { strike(defaultLine()); }, 350);
  sync();
})();
