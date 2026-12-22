// The wallctl terminal, the AnkiFlow cards, and small helpers.
(() => {
  const term = document.querySelector('[data-term]');
  if (term) {
    const add = (cmd, out) => {
      const p = document.createElement('div');
      if (cmd) { const c = document.createElement('div'); c.className = 'cmd'; c.textContent = cmd; p.append(c); }
      if (out) { const o = document.createElement('div'); o.className = 'out'; o.textContent = out; p.append(o); }
      term.append(p);
      while (term.children.length > 14) term.firstChild.remove();
      term.scrollTop = term.scrollHeight;
    };
    SD.log = add;
    SD.run('list');
    SD.run('state');
  }

  const wait = (m) => (m < 60 ? `${m} min` : m === 1440 ? '1 day' : m < 1440 * 60 ? `${Math.round(m / 1440)} days` : m < 1440 * 730 ? `${Math.round(m / 43200)} months` : `${(m / 525600).toFixed(1)} years`);

  const anki = document.querySelector('[data-anki]');
  if (anki) {
    const { fresh, review } = globalThis.sm2;
    const deck = [['compositor', 'The program that draws every window on a Wayland desktop.'], ['idempotent', 'Running it twice leaves the same result as running it once.'], ['z-score', 'How many standard deviations a value sits from the mean.']];
    const steps = anki.querySelector('[data-steps]'), buttons = [...anki.querySelectorAll('[data-q]')];
    let i = 0, card = fresh(), history = [];
    const show = () => {
      anki.querySelector('[data-front]').textContent = deck[i][0];
      anki.querySelector('[data-back]').textContent = deck[i][1];
      buttons.forEach((b) => { b.querySelector('small').textContent = wait(review(card, +b.dataset.q).minutes); });
      steps.replaceChildren(...history.slice(-8).map((m) => {
        const li = document.createElement('li'), bar = document.createElement('i');
        bar.style.transform = `scaleY(${Math.min(1, 0.06 + Math.log10(m + 1) / 6.2)})`;
        li.append(bar, wait(m).replace(/ (min|d|m|y)\w*/, (_, u) => ` ${u === 'm' ? 'mo' : u}`)); return li;
      }));
    };
    const answer = (q) => { const r = review(card, q); card = r.card; history.push(r.minutes); };
    [3, 3, 3, 3].forEach(answer);
    buttons.forEach((b) => b.addEventListener('click', () => { answer(+b.dataset.q); show(); }));
    anki.querySelector('[data-next]').addEventListener('click', () => { i = (i + 1) % deck.length; card = fresh(); history = []; show(); });
    show();
  }

  const days = document.querySelector('[data-days]'), read = document.querySelector('[data-day]');
  if (days && read) {
    const rest = read.textContent;
    const at = (e) => { const b = e.target.closest('[data-ms]'); read.textContent = b ? `${b.dataset.date}: ${b.dataset.ms} ms on average` : rest; };
    days.addEventListener('pointerover', at);
    days.addEventListener('pointerleave', () => { read.textContent = rest; });
  }

  document.querySelectorAll('[data-copy]').forEach((b) => b.addEventListener('click', async () => {
    try { await navigator.clipboard.writeText(b.dataset.copy); b.textContent = 'Copied'; } catch { b.textContent = 'Press Ctrl+C'; }
    setTimeout(() => { b.textContent = 'Copy address'; }, 1600);
  }));

  const clock = document.querySelectorAll('[data-clock]');
  if (clock.length) {
    const f = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Tashkent', hour: '2-digit', minute: '2-digit' });
    const set = () => clock.forEach((c) => { c.textContent = f.format(new Date()); });
    set(); setInterval(set, 15000);
  }
})();
