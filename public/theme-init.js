// Runs in <head> before the first paint: the saved wallpaper is the theme.
(function () {
  var root = document.documentElement;
  var WIN = { moire: '#0a1d21', raster: '#f6f7f5', strands: '#1f0d10', tiles: '#17191b' }; // --win in wall.css
  root.classList.add('js');
  try {
    var saved = localStorage.getItem('wall');
    if (Object.hasOwn(WIN, saved)) root.dataset.wall = saved;
  } catch (e) {
    // storage may be blocked: keep the default
  }
  function sync() {
    root.classList.toggle('dark', root.dataset.wall !== 'raster');
    document.querySelector('meta[name="theme-color"]').setAttribute('content', WIN[root.dataset.wall]);
  }
  sync();
  new MutationObserver(sync).observe(root, { attributes: true, attributeFilter: ['data-wall'] });
})();
