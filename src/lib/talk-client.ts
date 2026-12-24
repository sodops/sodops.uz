/* The part under a post: loads when the reader gets near it. All text is set as text, never as HTML. */
const root = document.querySelector<HTMLElement>('[data-talk]');

if (root) {
  const $ = <T extends Element = HTMLElement>(selector: string) => root.querySelector<T>(selector)!;
  const buttons = [...root.querySelectorAll<HTMLButtonElement>('[data-react]')];
  const form = $<HTMLFormElement>('form');
  const say = (text: string) => { $('.talk-say').textContent = text; };
  const date = new Intl.DateTimeFormat('en', { dateStyle: 'medium' });

  const api = async (body?: unknown): Promise<any> => {
    const response = await fetch(`/api/talk/${encodeURIComponent(root.dataset.talk!)}`, body
      ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }
      : undefined).catch(() => { throw new Error(root.dataset.offline); });
    const data = (await response.json().catch(() => ({}))) as any;
    if (!response.ok) throw new Error(data.error || root.dataset.offline);
    return data;
  };

  const drawReactions = ({ reactions, mine }: { reactions: Record<string, number>; mine: string[] }) => {
    for (const button of buttons) {
      const kind = button.dataset.react!;
      const count = reactions[kind] ?? 0;
      button.setAttribute('aria-pressed', String(mine.includes(kind)));
      button.setAttribute('aria-label', `${button.title}, ${count}`);
      button.querySelector('[data-count]')!.textContent = count ? String(count) : '';
    }
  };
  const drawComments = (comments: Array<{ name: string; body: string; created_at: string }>) => {
    $('[data-empty]').hidden = comments.length > 0;
    $('.talk-list').replaceChildren(...comments.map((comment) => {
      const item = document.createElement('li');
      const add = (tag: string, text: string) => {
        const el = item.appendChild(document.createElement(tag));
        el.textContent = text;
        return el;
      };
      add('b', comment.name);
      add('time', date.format(new Date(comment.created_at))).setAttribute('datetime', comment.created_at);
      add('p', comment.body);
      return item;
    }));
  };

  for (const button of buttons) {
    button.addEventListener('click', async () => {
      button.disabled = true;
      try {
        drawReactions(await api({ react: button.dataset.react, on: button.getAttribute('aria-pressed') !== 'true' }));
        say('');
      } catch (error) {
        say((error as Error).message);
      }
      button.disabled = false;
      button.focus();
    });
  }
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    const send = form.querySelector('button')!;
    send.disabled = true;
    try {
      await api(Object.fromEntries(new FormData(form)));
      form.reset();
      say(root.dataset.sent!);
    } catch (error) {
      say((error as Error).message); // the text stays in the form
    }
    send.disabled = false;
  });

  // Watches the text above, because a hidden section never comes into view.
  const watcher = new IntersectionObserver(async ([entry]) => {
    if (!entry.isIntersecting && entry.boundingClientRect.top > 0) return;
    watcher.disconnect();
    try {
      const talk = await api();
      drawReactions(talk);
      drawComments(talk.comments);
      root.hidden = false;
    } catch {
      // Without the database there is nothing to show; the article is complete without this part.
    }
  }, { rootMargin: '0px 0px 800px' });
  watcher.observe(root.previousElementSibling!);
}
