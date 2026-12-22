// Runs in <head> before the first paint. Night is the default; day only when the visitor chose it.
(function () {
  var root = document.documentElement;
  root.classList.add('js');
  function syncBar() {
    var bar = document.querySelector('meta[name="theme-color"]');
    if (bar) bar.setAttribute('content', root.classList.contains('dark') ? '#0f1c30' : '#e9eff6');
  }
  try {
    root.classList.toggle('dark', localStorage.getItem('theme') !== 'light');
  } catch (e) {
    // storage may be blocked: stay with night
  }
  syncBar();
  new MutationObserver(syncBar).observe(root, { attributes: true, attributeFilter: ['class'] });
})();
