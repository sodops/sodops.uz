(function () {
  function applyTheme() {
    try {
      var stored = localStorage.getItem('theme');
      var isDark =
        stored === 'dark' ||
        (!stored && window.matchMedia('(prefers-color-scheme: dark)').matches);
      if (isDark) {
        document.documentElement.classList.add('dark');
      } else {
        document.documentElement.classList.remove('dark');
      }
    } catch (e) {
      // LocalStorage or matchMedia may be restricted in sandboxes
    }
  }

  // the kit reads <html data-tone> for its dark/light parts; keep it in step with .dark,
  // whichever control (toggle button, command palette) flips the class
  function syncTone() {
    var root = document.documentElement;
    var tone = root.classList.contains('dark') ? 'dark' : 'light';
    if (root.dataset.tone !== tone) root.dataset.tone = tone;
    // the browser bar follows the chosen theme, not only the system one (the metas are above
    // this script in <head>; both get the page colour, whatever their media query says)
    var bar = tone === 'dark' ? '#18191b' : '#eff0f1';
    var metas = document.querySelectorAll('meta[name="theme-color"]');
    for (var i = 0; i < metas.length; i++) {
      if (metas[i].getAttribute('content') !== bar) metas[i].setAttribute('content', bar);
    }
  }

  applyTheme();
  syncTone();
  document.addEventListener('astro:after-swap', applyTheme);
  try {
    new MutationObserver(syncTone).observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
  } catch (e) {}

  // taste-skill kit guards, before the first paint (kept here, not inline, for the CSP):
  // the hero's words wait for motion.js (700ms mark fades them in if it is late), and the
  // moments loader shows finished states if it has not started after 2.5s.
  var root = document.documentElement;
  root.classList.add('m-enter');
  setTimeout(function () { root.classList.add('m-enter-done'); }, 700);
  root.classList.add('mo-js');
  setTimeout(function () { root.classList.add('mo-safe'); }, 2500);
})();
