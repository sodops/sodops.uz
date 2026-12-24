import '../styles/global.css';
import '../styles/admin.css';
import { editor, revisionRow } from './editor';
import { api, create, find, get, importBackup, items, load, onChange, open, unkept, type Item, type Kind } from './store';
import { ask, attempt, button, h, label, pageOf, PAGES, place, put, toast, when } from './ui';

const TABS = [['post', 'Postlar'], ['text', 'Matnlar'], ['project', 'Loyihalar'], ['comments', 'Izohlar'], ['history', 'Tarix'], ['backup', 'Zaxira']] as const;
const KIND_TABS = ['post', 'text', 'project'];
const root = document.querySelector<HTMLElement>('.admin')!;
const tiles = root.querySelector<HTMLElement>('.tiles')!;
const nav = root.querySelector('nav')!;
const viewButton = root.querySelector<HTMLElement>('.view-btn')!;
const phone = matchMedia('(max-width: 899px)');

let tab = 'post';
let current: Item | undefined;
let query = '';
let showView = true;

/* ---------- the address bar holds the place: #text/home.about ---------- */
const go = (to: string, id?: string) => {
  const hash = `#${to}${id ? `/${encodeURIComponent(id)}` : ''}`;
  if (location.hash === hash) draw();
  else location.hash = hash;
};

const windowOf = (className: string, title: string, ...children: Array<Node | false>) =>
  h('section', { class: `win ${className}`, 'aria-label': title }, h('div', { class: 'win-bar' }, h('span', { class: 'win-title' }, title),
    /^w-(edit|view)/.test(className) && button('Ro‘yxat', () => go(tab), 'link-btn back'),
    /^w-(edit|view)/.test(className) && h('div', { class: 'seg', role: 'group', 'aria-label': 'Oyna' },
      ([['Yozish', false], ['Ko‘rish', true]] as const).map(([name, viewing]) =>
        button(name, () => tiles.classList.toggle('is-viewing', viewing), '', { 'aria-pressed': String(viewing === className.startsWith('w-view')) })))), ...children);

/* ---------- list ---------- */
const rows = h('div', { class: 'rows scroll' });
function drawRows() {
  const words = query.trim().toLowerCase();
  const found = items.filter((item) => item.kind === tab &&
    [label(item), place(item), item.id, ...Object.values(item.fields), ...Object.values(item.draft ?? {})].join(' ').toLowerCase().includes(words));
  const row = (item: Item) => h('button', { type: 'button', 'aria-current': item === current ? 'true' : null, onclick: () => go(tab, item.id) },
    h('b', {}, label(item)), item.draft && h('i', { class: 'dot is-slow', role: 'img', 'aria-label': 'Saqlanmagan' }), h('span', { class: 'note' }, place(item)));
  if (!found.length) {
    rows.replaceChildren(h('div', { class: 'empty' }, h('h3', {}, words ? 'Hech narsa topilmadi' : 'Hali bo‘sh'),
      h('p', {}, words ? 'Bu bo‘limda bunday so‘z yo‘q.' : '“Yangi” tugmasi bilan birinchisini qo‘shing.')));
  } else if (tab === 'text') {
    rows.replaceChildren(...PAGES.flatMap(([page, name]) => {
      const group = found.filter((item) => pageOf(item.id) === page);
      return group.length ? [h('h3', {}, name), ...group.map(row)] : [];
    }));
  } else rows.replaceChildren(...found.map(row));
}

/* ---------- preview: a post rendered by the site's own pipeline, or the real page with the unsaved text in it ---------- */
let viewRun = 0;
let frame: HTMLIFrameElement | undefined;
const view = h('div', { class: 'view' });
const pagePath = (item: Item) => (item.kind === 'project' ? '/projects' : PAGES.find(([page]) => page === pageOf(item.id))![2]);

async function drawPost(item: Item) {
  const run = ++viewRun;
  const { renderAndSanitizeMarkdown } = await import('../lib/markdown');
  const html = await renderAndSanitizeMarkdown(String(get(item, 'content')));
  if (run !== viewRun) return; // newer text is already being rendered
  // Sanitized with the same rules as the published post.
  const content = h('div', { class: 'prose prose-neutral dark:prose-invert max-w-none' });
  content.innerHTML = html;
  content.querySelectorAll('a').forEach((link) => { link.target = '_blank'; link.rel = 'noopener'; });
  const top = view.scrollTop;
  view.replaceChildren(h('article', { class: 'post-view' }, h('h1', {}, get(item, 'title') || 'Sarlavhasiz'),
    h('p', { class: 'note' }, [get(item, 'date'), get(item, 'tags')].filter(Boolean).join(', ')), content));
  view.scrollTop = top;
}

/** Puts every present text into the page, so an unsaved one is seen in its place. */
function fillPage() {
  const page = frame?.contentDocument;
  if (!page || !current) return;
  page.querySelectorAll<HTMLElement>('[data-edit-key]').forEach((el) => {
    const item = find('text', el.dataset.editKey!);
    if (item) el.textContent = get(item, 'value');
    el.classList.toggle('is-picked', item === current);
  });
  page.querySelectorAll<HTMLElement>('[data-project-field]').forEach((el) => {
    const item = find('project', el.dataset.projectId!);
    if (item) el.textContent = get(item, el.dataset.projectField!);
    el.classList.toggle('is-picked', item === current);
  });
}
/** The same text can also stand in a menu that is hidden at this width. */
function showPicked() {
  const picked = [...(frame?.contentDocument?.querySelectorAll('.is-picked') ?? [])];
  picked.find((el) => el.getClientRects().length)?.scrollIntoView({ block: 'center' });
}
async function drawPage(item: Item) {
  const run = ++viewRun;
  const path = pagePath(item);
  if (frame?.isConnected && frame.dataset.path === path) {
    fillPage();
    showPicked();
    return;
  }
  try {
    const page = new DOMParser().parseFromString(await (await fetch(path)).text(), 'text/html');
    if (run !== viewRun) return;
    page.querySelectorAll('script, .themes, #cmd-k-trigger, astro-island').forEach((el) => el.remove());
    page.documentElement.className = document.documentElement.className;
    page.documentElement.dataset.wall = document.documentElement.dataset.wall;
    put(page.head, h('style', {}, '.is-picked { outline: 2px solid var(--warn); outline-offset: 5px; border-radius: 3px; } [data-edit-key], [data-project-field] { cursor: pointer; }'));
    // Same origin, so the texts can be filled in; no scripts, so the page only shows itself.
    frame = h('iframe', { title: `Sahifa: ${path}`, sandbox: 'allow-same-origin', 'data-path': path, srcdoc: `<!doctype html>${page.documentElement.outerHTML}` });
    frame.addEventListener('load', () => {
      const inside = frame!.contentDocument!;
      fillPage();
      showPicked();
      inside.addEventListener('click', (event) => {
        event.preventDefault();
        const el = (event.target as Element).closest<HTMLElement>('[data-edit-key], [data-project-field]');
        if (el?.dataset.editKey) go('text', el.dataset.editKey);
        else if (el) go('project', el.dataset.projectId);
        else toast('Bu matn kodda turadi, uni bu yerdan o‘zgartirib bo‘lmaydi.');
      });
    });
    view.replaceChildren(frame);
  } catch {
    view.replaceChildren(h('p', { class: 'empty' }, 'Sahifani ko‘rsatib bo‘lmadi.'));
  }
}
const drawView = (item: Item) => (item.kind === 'post' ? drawPost(item) : drawPage(item));

/* ---------- history and backup ---------- */
async function drawHistory(box: HTMLElement) {
  const { revisions } = await api('history');
  box.replaceChildren(revisions.length
    ? h('div', { class: 'hist-list' }, revisions.map((revision: any) => revisionRow(revision, () => reload())))
    : h('div', { class: 'empty' }, h('h3', {}, 'Hali o‘zgarish yo‘q'), h('p', {}, 'Biror narsani saqlasangiz, eski varianti shu yerda chiqadi va uni qaytarsa bo‘ladi.')));
}
function backupView() {
  const overwrite = h('input', { type: 'checkbox', id: 'overwrite' });
  const status = h('p', { role: 'status' });
  const picker = h('input', { type: 'file', accept: 'application/json,.json', hidden: true, onchange: async () => {
    const file = picker.files?.[0];
    picker.value = '';
    if (!file) return;
    try {
      const total = await importBackup(JSON.parse(await file.text()), overwrite.checked, (done, all) => { status.textContent = `Tiklanmoqda: ${done} / ${all}`; });
      await load();
      status.textContent = `Tiklandi: ${total.posts} ta post, ${total.texts} ta matn, ${total.projects} ta loyiha. Qolganlari saytda bor edi.`;
    } catch (error) {
      status.textContent = error instanceof SyntaxError ? 'Bu JSON fayl emas.' : `To‘xtadi: ${error instanceof Error ? error.message : error}`;
    }
  } });
  return h('div', { class: 'backup' },
    h('h3', {}, 'Yuklab olish'), h('p', {}, 'Postlar, matnlar va loyihalar bitta faylda. Rasmlar, uptime va tarix kirmaydi.'),
    h('div', {}, h('a', { class: 'btn is-main', href: '/admin/api/export', download: '' }, 'Zaxira nusxani yuklab olish')),
    h('h3', {}, 'Tiklash'), h('p', {}, 'Faylda bor, lekin saytda yo‘q narsalar qo‘shiladi.'),
    h('label', { class: 'check', for: 'overwrite' }, overwrite, 'Saytda bor narsalarni ham fayldagisiga almashtirish. Hozirgi variantlar Tarixda qoladi.'),
    h('div', {}, button('Fayl tanlash', () => picker.click()), picker), status);
}

/* ---------- comments: nothing is public before the owner says so ---------- */
let waiting = 0;
const tabName = (key: string, name: string) => (key === 'comments' && waiting ? `${name} (${waiting})` : name);
async function loadComments(): Promise<any[]> {
  const { comments } = await api('comments');
  waiting = comments.filter((comment: any) => !comment.approved).length;
  drawTabs();
  return comments;
}
async function drawComments(box: HTMLElement) {
  const comments = await loadComments();
  const act = (method: string, id: number, body?: unknown) => attempt(async () => {
    await api(`comments/${id}`, method, body);
    await drawComments(box);
  });
  box.replaceChildren(comments.length
    ? h('div', { class: 'hist-list' }, comments.map((comment: any) => h('div', { class: 'hist' },
      h('div', { class: 'hist-top' }, h('b', {}, comment.name),
        h('span', { class: 'note' }, `${comment.approved ? 'Saytda' : 'Kutmoqda'}. ${comment.title ?? 'O‘chirilgan post'}, ${when(comment.created_at)}`),
        button(comment.approved ? 'Saytdan olish' : 'Saytga chiqarish', () => act('PUT', comment.id, { approved: !comment.approved }), 'link-btn'),
        button('O‘chirish', async () => {
          if (await ask('Izoh o‘chirilsinmi?', 'Uni qaytarib bo‘lmaydi. Faqat yashirish kerak bo‘lsa, saytdan oling.', 'O‘chirish', true)) await act('DELETE', comment.id);
        }, 'link-btn is-crit')),
      h('p', { class: 'said' }, comment.body))))
    : h('div', { class: 'empty' }, h('h3', {}, 'Hali izoh yo‘q'), h('p', {}, 'Yangi izohlar avval shu yerga tushadi. Siz chiqarmaguningizcha saytda ko‘rinmaydi.')));
}

/* ---------- the three windows ---------- */
const drawTabs = () => nav.replaceChildren(...TABS.map(([key, name]) => button(tabName(key, name), () => go(key), '', { 'aria-current': key === tab ? 'page' : null })));
async function reload(id?: string) {
  await attempt(load);
  go(tab, id);
}
async function draw() {
  const [to, id] = location.hash.slice(1).split('/').map(decodeURIComponent);
  const next = TABS.some(([key]) => key === to) ? to : 'post';
  if (next !== tab) query = '';
  tab = next;
  viewRun++;
  drawTabs();
  viewButton.hidden = !KIND_TABS.includes(tab);

  if (!KIND_TABS.includes(tab)) {
    current = undefined;
    tiles.className = 'tiles is-whole';
    const box = h('div', { class: 'scroll' }, tab === 'backup' ? backupView() : h('p', { class: 'empty' }, 'Yuklanmoqda'));
    tiles.replaceChildren(windowOf('', { backup: 'zaxira nusxa', comments: 'izohlar' }[tab] ?? 'tarix', box));
    if (tab === 'history' && !(await attempt(() => drawHistory(box)))) box.replaceChildren(h('p', { class: 'empty' }, 'Tarixni ochib bo‘lmadi.'));
    if (tab === 'comments' && !(await attempt(() => drawComments(box)))) box.replaceChildren(h('p', { class: 'empty' }, 'Izohlarni ochib bo‘lmadi.'));
    return;
  }

  current = id ? find(tab as Kind, id) : phone.matches ? undefined : items.find((item) => item.kind === tab);
  const item = current;
  tiles.className = `tiles${showView ? '' : ' no-view'}${id && item ? ' is-editing' : ''}`;
  const search = h('input', { class: 'field', type: 'search', placeholder: 'Qidirish', 'aria-label': 'Qidirish', oninput: () => { query = search.value; drawRows(); } });
  search.value = query;
  drawRows();
  const list = windowOf('w-list', TABS.find(([key]) => key === tab)![1].toLowerCase(),
    h('div', { class: 'tools' }, search, tab !== 'text' && button('Yangi', () => { go(tab, create(tab as 'post' | 'project').id); }, 'btn is-main')), rows);
  // The list keeps its place while the owner goes through it.
  const top = rows.scrollTop;
  if (!item) {
    tiles.replaceChildren(list);
    rows.scrollTop = top;
    return;
  }
  const edit = windowOf('w-edit is-active', item.kind === 'text' ? item.id : label(item), h('p', { class: 'empty' }, 'Yuklanmoqda'));
  tiles.replaceChildren(list, edit, windowOf('w-view', item.kind === 'post' ? 'saytda shunday ko‘rinadi' : 'sahifadagi joyi', view));
  rows.scrollTop = top;
  if (!(await attempt(() => open(item)))) return edit.lastElementChild!.replaceWith(h('p', { class: 'empty' }, 'Postni ochib bo‘lmadi. Sahifani yangilang.'));
  if (item !== current) return;
  edit.lastElementChild!.replaceWith(editor(item, { reload, images: root.dataset.images === 'true' }));
  if (item.isNew) edit.querySelector<HTMLElement>('.field')?.focus();
  await drawView(item);
}

let renderTimer: ReturnType<typeof setTimeout>;
onChange((item) => {
  drawRows();
  if (item !== current) return;
  // A new item gets its real address with the first save.
  if (item.state === 'saved' && location.hash.includes('/new-')) history.replaceState(null, '', `#${tab}/${encodeURIComponent(item.id)}`);
  clearTimeout(renderTimer);
  if (item.kind === 'post') renderTimer = setTimeout(() => drawPost(item), 150);
  else fillPage();
});
viewButton.addEventListener('click', () => {
  showView = !showView;
  viewButton.setAttribute('aria-pressed', String(showView));
  tiles.classList.toggle('no-view', !showView);
});
window.addEventListener('hashchange', draw);
phone.addEventListener('change', draw);
// Drafts are kept in this browser, so leaving asks only during a save or when they could not be stored.
window.addEventListener('beforeunload', (event) => { if (unkept.size || items.some((item) => item.state === 'saving')) event.preventDefault(); });

if (await attempt(load)) {
  draw();
  attempt(loadComments);
} else tiles.replaceChildren(h('div', { class: 'win empty' }, h('h3', {}, 'Ma’lumotni yuklab bo‘lmadi'), button('Qayta urinish', () => location.reload())));
