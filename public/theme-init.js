// Runs in <head> before the first paint: the saved wallpaper is the theme.
(function () {
  var root = document.documentElement;
  var WIN = { // --win in wall.css
    split: '#0a0a0a', yamato: '#080d18', cobalt: '#06206f', damascus: '#12171b',
    coat: '#091129', taxi: '#090909', mandarin: '#fffbf3', dots: '#fdfcfa',
    amber: '#0f0902', gruvbox: '#221b16', tokyo: '#161827', nord: '#212835',
    copper: '#100a06', blueprint: '#0a2f73', espresso: '#160f0b', aubergine: '#170b18',
    sand: '#f7f1e5', lilac: '#f4f2f9', oled: '#000000', prism: '#0a0a0b',
    raster: '#f6f7f5', tiles: '#17191b',
  };
  var LIGHT = ['mandarin', 'dots', 'sand', 'lilac', 'raster'];
  root.classList.add('js');
  try {
    var saved = localStorage.getItem('wall');
    if (Object.hasOwn(WIN, saved)) root.dataset.wall = saved;
  } catch (e) {
    // storage may be blocked: keep the default
  }
  function sync() {
    root.classList.toggle('dark', LIGHT.indexOf(root.dataset.wall) < 0);
    document.querySelector('meta[name="theme-color"]').setAttribute('content', WIN[root.dataset.wall]);
  }
  sync();
  new MutationObserver(sync).observe(root, { attributes: true, attributeFilter: ['data-wall'] });
})();
