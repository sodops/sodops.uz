// The scene on the home and 404 pages: one cut on load, then snow. The snow follows wallctl's rule:
// it moves on mains power and holds one frame on battery.
(function () {
  var scene = document.querySelector('.scene');
  if (!scene) return;
  var still = window.matchMedia('(prefers-reduced-motion: reduce)');
  if (still.matches) scene.classList.add('is-struck', 'is-cut');
  else
    requestAnimationFrame(function () {
      scene.classList.add('is-struck');
      setTimeout(function () { scene.classList.add('is-cut'); }, 380);
    });

  var canvas = scene.querySelector('canvas');
  var button = scene.querySelector('[data-snow]');
  var note = scene.querySelector('[data-snow-note]');
  var ctx = canvas && canvas.getContext('2d');
  if (!ctx) return;
  var flakes = Array.from({ length: 150 }, function () {
    return { x: Math.random(), y: Math.random(), z: 0.25 + Math.random() * 0.75 };
  });
  var width = 0, height = 0, last = 0, frame = 0, onBattery = false, visible = true, choice = null;

  function draw() {
    ctx.clearRect(0, 0, width, height);
    ctx.fillStyle = '#e6eef8';
    flakes.forEach(function (f) {
      ctx.globalAlpha = 0.16 + f.z * 0.5;
      ctx.beginPath();
      ctx.arc(f.x * width, f.y * height, f.z * 1.5, 0, 7);
      ctx.fill();
    });
  }
  function resize() {
    var ratio = Math.min(2, window.devicePixelRatio || 1);
    width = canvas.clientWidth;
    height = canvas.clientHeight;
    canvas.width = width * ratio;
    canvas.height = height * ratio;
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    draw();
  }
  function step(now) {
    // about 30 frames a second is enough for snow and halves its cost
    if (now - last < 30) { frame = requestAnimationFrame(step); return; }
    var dt = Math.min(50, now - last) / 1000;
    last = now;
    flakes.forEach(function (f) {
      f.y += dt * (0.012 + f.z * 0.035);
      f.x -= dt * f.z * 0.014;
      if (f.y > 1.02) { f.y = -0.02; f.x = Math.random(); }
      if (f.x < -0.02) f.x = 1.02;
    });
    draw();
    frame = requestAnimationFrame(step);
  }
  function wanted() { return choice === null ? !onBattery && !still.matches : choice; }
  function sync() {
    cancelAnimationFrame(frame);
    if (wanted() && visible) { last = performance.now(); frame = requestAnimationFrame(step); }
    if (button) { button.hidden = false; button.textContent = wanted() ? 'Stop the snow' : 'Let it snow'; }
    if (note) note.textContent = choice === null && onBattery ? 'You are on battery, so the snow holds still. ' : '';
  }
  if (button) button.addEventListener('click', function () { choice = !wanted(); sync(); });
  new IntersectionObserver(function (entries) { visible = entries[0].isIntersecting; sync(); }).observe(canvas);
  if (navigator.getBattery)
    navigator.getBattery().then(function (battery) {
      function read() { onBattery = !battery.charging; sync(); }
      battery.addEventListener('chargingchange', read);
      read();
    }).catch(function () {});
  still.addEventListener('change', sync);
  window.addEventListener('resize', resize);
  resize();
  sync();
})();
