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
    } catch (e) {}
  }

  // 1. Theme toggle
  function setupThemeToggle() {
    var toggle = document.getElementById('theme-toggle');
    if (!toggle || toggle.dataset.bound) return;
    toggle.dataset.bound = 'true';
    toggle.setAttribute('aria-pressed', String(document.documentElement.classList.contains('dark')));
    toggle.addEventListener('click', function () {
      var isDark = document.documentElement.classList.toggle('dark');
      toggle.setAttribute('aria-pressed', String(isDark));
      try {
        localStorage.setItem('theme', isDark ? 'dark' : 'light');
      } catch (e) {}
    });
  }

  // Shortcut hint: Ctrl K by default, the Command key on macOS and iOS
  function setupShortcutHint() {
    var isMac = /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent);
    if (!isMac) return;
    document.querySelectorAll('[data-shortcut]').forEach(function (el) {
      el.textContent = '\u2318\u00a0K';
    });
    var trigger = document.getElementById('cmd-k-trigger');
    if (trigger) trigger.setAttribute('title', 'Search (\u2318K)');
  }

  // 2. Obfuscated email link decoder
  function setupEmail() {
    var emailLink = document.getElementById('contact-email');
    if (!emailLink || emailLink.dataset.bound) return;
    emailLink.dataset.bound = 'true';
    var user = emailLink.getAttribute('data-user');
    var domain = emailLink.getAttribute('data-domain');
    if (user && domain) {
      var email = user + '@' + domain;
      emailLink.setAttribute('href', 'mailto:' + email);
      emailLink.textContent = email;
    }
  }

  // 3. Blog post share and code block copy buttons
  function setupBlogInteractions() {
    var shareBtn = document.getElementById('share-btn');
    var shareText = document.getElementById('share-text');
    if (shareBtn && shareText && !shareBtn.dataset.bound) {
      shareBtn.dataset.bound = 'true';
      shareBtn.addEventListener('click', async function () {
        try {
          var orig = shareText.textContent;
          try {
            await navigator.clipboard.writeText(window.location.href);
            shareText.textContent = 'Link copied';
          } catch (err) {
            shareText.textContent = 'Copy failed: copy the address bar';
          }
          setTimeout(function () {
            shareText.textContent = orig;
          }, 2500);
        } catch (e) {}
      });
    }

    var blocks = document.querySelectorAll('pre');
    blocks.forEach(function (block) {
      if (block.parentElement.classList.contains('code-block')) return;
      // the controls sit on a wrapper: inside the <pre> they would scroll away with the code
      var box = document.createElement('div');
      box.className = 'code-block relative';
      block.replaceWith(box);
      box.appendChild(block);
      block.tabIndex = 0; // a wide block scrolls with the keyboard too

      // Language badge if code has language class
      var code = block.querySelector('code');
      if (code && code.className) {
        var match = code.className.match(/language-([a-zA-Z0-9_-]+)/);
        if (match && match[1]) {
          var badge = document.createElement('span');
          badge.className =
            'code-lang-badge absolute top-2 right-14 text-[10px] font-mono uppercase text-muted select-none';
          badge.textContent = match[1];
          badge.setAttribute('aria-hidden', 'true');
          box.appendChild(badge);
        }
      }

      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className =
        'code-copy-btn absolute top-2 right-2 px-2 py-1 text-[11px] font-mono rounded bg-neutral-200 dark:bg-neutral-800 text-neutral-700 dark:text-neutral-300 opacity-0 hover:opacity-100 focus:opacity-100 transition-opacity cursor-pointer';
      btn.setAttribute('aria-live', 'polite');
      btn.textContent = 'Copy';
      btn.setAttribute('aria-label', 'Copy code to clipboard');

      box.addEventListener('mouseenter', function () {
        btn.style.opacity = '1';
      });
      box.addEventListener('mouseleave', function () {
        btn.style.opacity = '';
      });

      btn.addEventListener('click', async function () {
        var textToCopy = code ? code.innerText : block.innerText;
        try {
          await navigator.clipboard.writeText(textToCopy);
          btn.textContent = 'Copied';
        } catch (e) {
          btn.textContent = 'Copy failed: select the code';
        }
        setTimeout(function () {
          btn.textContent = 'Copy';
        }, 2000);
      });

      box.appendChild(btn);
    });
  }

  // 4. Reading progress bar & TOC active heading highlight
  function setupReadingProgressAndToc() {
    var progressBar = document.getElementById('reading-progress');
    var tocLinks = document.querySelectorAll('nav[aria-label="Table of contents"] a');

    if (progressBar) {
      function updateProgress() {
        var scrollTop = window.scrollY || document.documentElement.scrollTop;
        var docHeight = document.documentElement.scrollHeight - window.innerHeight;
        var progress = docHeight > 0 ? (scrollTop / docHeight) * 100 : 0;
        progressBar.style.transform = 'scaleX(' + Math.min(1, Math.max(0, progress / 100)) + ')';
      }
      window.addEventListener('scroll', updateProgress, { passive: true });
      updateProgress();
    }

    if (tocLinks.length > 0 && 'IntersectionObserver' in window) {
      var headingIds = Array.from(tocLinks).map(function (link) {
        return link.getAttribute('href').replace('#', '');
      });
      var headings = headingIds
        .map(function (id) {
          return document.getElementById(id);
        })
        .filter(Boolean);

      var observer = new IntersectionObserver(
        function (entries) {
          entries.forEach(function (entry) {
            if (entry.isIntersecting) {
              var id = entry.target.id;
              tocLinks.forEach(function (link) {
                var isActive = link.getAttribute('href') === '#' + id;
                if (isActive) {
                  link.classList.add('text-accent-ink', 'font-medium');
                  link.classList.remove('text-muted');
                } else {
                  link.classList.remove('text-accent-ink', 'font-medium');
                  link.classList.add('text-muted');
                }
              });
            }
          });
        },
        { rootMargin: '-20% 0% -60% 0%' }
      );

      headings.forEach(function (h) {
        observer.observe(h);
      });
    }
  }

  // 5. Command palette trigger button
  function setupCommandPaletteTrigger() {
    var trigger = document.getElementById('cmd-k-trigger');
    if (!trigger || trigger.dataset.bound) return;
    trigger.dataset.bound = 'true';
    trigger.addEventListener('click', requestCommandPalette);
  }

  // The palette island hydrates on idle; a click before that is remembered and
  // replayed by the island on mount instead of being lost.
  function requestCommandPalette() {
    window.__sodopsPaletteRequested = true;
    window.dispatchEvent(new CustomEvent('open-command-palette'));
  }
  window.__sodopsOpenPalette = requestCommandPalette;

  // 7. Header gets a hairline once the page scrolls under it
  function setupHeaderScroll() {
    var header = document.getElementById('site-header');
    if (!header) return;
    var update = function () {
      header.setAttribute('data-scrolled', String(window.scrollY > 8));
    };
    update();
    if (!window.__sodopsHeaderBound) {
      window.__sodopsHeaderBound = true;
      window.addEventListener('scroll', function () {
        var h = document.getElementById('site-header');
        if (h) h.setAttribute('data-scrolled', String(window.scrollY > 8));
      }, { passive: true });
    }
  }

  // 8. The open phone menu covers the page, so Tab stays inside the header. The toggle comes
  // after the menu's links in the markup: without this, Tab leaves for the covered page.
  function setupMenuFocus() {
    var nav = document.getElementById('site-header');
    if (!nav || nav.dataset.focusBound) return;
    nav.dataset.focusBound = 'true';
    nav.addEventListener('keydown', function (e) {
      if (e.key !== 'Tab' || !nav.classList.contains('is-open')) return;
      var stops = Array.from(nav.querySelectorAll('a[href]:not(.skip-link), button')).filter(function (el) {
        return el.getClientRects().length > 0;
      });
      var edge = e.shiftKey ? stops[0] : stops[stops.length - 1];
      if (document.activeElement !== edge) return;
      e.preventDefault();
      (e.shiftKey ? stops[stops.length - 1] : stops[0]).focus();
    });
  }

  // 6. Visual content editor: only fetched when ?edit=1 is present, so regular
  // visitors never download it. Once loaded it handles later navigations itself.
  function loadContentEditorIfRequested() {
    if (window.__sodopsEditorLoaded) return;
    if (new URL(window.location.href).searchParams.get('edit') !== '1') return;
    window.__sodopsEditorLoaded = true;
    var script = document.createElement('script');
    script.src = '/content-editor.js';
    document.body.appendChild(script);
  }

  function init() {
    applyTheme();
    setupThemeToggle();
    var themeToggle = document.getElementById('theme-toggle');
    if (themeToggle) themeToggle.setAttribute('aria-pressed', String(document.documentElement.classList.contains('dark')));
    setupShortcutHint();
    setupEmail();
    setupBlogInteractions();
    setupReadingProgressAndToc();
    setupCommandPaletteTrigger();
    setupHeaderScroll();
    setupMenuFocus();
    loadContentEditorIfRequested();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }

  document.addEventListener('astro:page-load', init);
  document.addEventListener('astro:after-swap', init);
})();
