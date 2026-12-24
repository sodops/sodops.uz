import type { Item } from './store';
import { get } from './store';

type Child = Node | string | null | undefined | false | Child[];
/** Appends children, skipping empty ones. (The Workers types describe another `append`, hence the cast.) */
export function put(el: unknown, ...children: Child[]) {
  (el as ParentNode).append(...(children.flat(9) as Array<Node | string>).filter(Boolean));
}
/** Builds an element: `on…` props are listeners, booleans are properties, the rest attributes. Text is never parsed as HTML. */
export function h<K extends keyof HTMLElementTagNameMap>(tag: K, props: Record<string, any> = {}, ...children: Child[]): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  for (const [key, value] of Object.entries(props)) {
    if (value == null || value === false) continue;
    if (key.startsWith('on')) el.addEventListener(key.slice(2), value);
    else if (value === true) el.setAttribute(key, '');
    else el.setAttribute(key, String(value));
  }
  put(el, ...children);
  return el;
}
export const button = (text: string, onclick: (event: MouseEvent) => void, className = 'btn', props: Record<string, any> = {}) =>
  h('button', { type: 'button', class: className, onclick, ...props }, text);

export const PAGES: Array<[string, string, string]> = [
  ['home', 'Bosh sahifa', '/'], ['now', 'Now', '/now'], ['uses', 'Uses', '/uses'],
  ['blog', 'Writing', '/blog'], ['projects', 'Projects', '/projects'], ['shared', 'Menyu va footer', '/now'],
];
const TEXT_NAMES: Record<string, string> = {
  'home.headline': 'Sarlavha', 'home.about': 'Tanishtiruv', 'home.work': 'Ish va o‘qish',
  'blog.title': 'Sarlavha', 'blog.description': 'Tavsif', 'projects.title': 'Sarlavha', 'projects.description': 'Tavsif',
  'uses.title': 'Sarlavha', 'uses.description': 'Tavsif', 'now.title': 'Sarlavha', 'now.intro': 'Kirish',
  'now.engineering.title': 'Ish: sarlavha', 'now.engineering.body': 'Ish: matn', 'now.engineering.link': 'Ish: havola matni',
  'now.learning.title': 'O‘qish: sarlavha', 'now.learning.body': 'O‘qish: matn', 'now.learning.link': 'O‘qish: havola matni',
  'now.location.title': 'Joylashuv: sarlavha', 'now.location.body': 'Joylashuv: matn',
  'nav.blog': 'Menyu: Writing', 'nav.projects': 'Menyu: Projects', 'nav.uses': 'Menyu: Uses', 'nav.now': 'Menyu: Now', 'footer.license': 'Litsenziya',
};
/** 'uses.cloud.0.name' has no fixed name, so it is described by its place. */
export const textName = (key: string) => {
  if (TEXT_NAMES[key]) return TEXT_NAMES[key];
  const [, group, index, part] = key.split('.');
  const groups: Record<string, string> = { cloud: 'Cloud', dev: 'Development', infra: 'Infrastructure' };
  const name = groups[group] ?? group;
  return index === 'title' ? `${name}: sarlavha` : `${name} ${Number(index) + 1}: ${part === 'name' ? 'nomi' : 'tavsifi'}`;
};
export const pageOf = (key: string) => (/^(nav|footer)\./.test(key) ? 'shared' : key.split('.')[0]);

export const label = (item: Item): string =>
  item.kind === 'text' ? textName(item.id) : get(item, item.kind === 'post' ? 'title' : 'name') || (item.kind === 'post' ? 'Nomsiz post' : 'Nomsiz loyiha');
export const place = (item: Item): string => {
  if (item.isNew) return 'Hali saqlanmagan';
  if (item.kind === 'post') return item.fields.published ? `Nashr qilingan, ${item.fields.date}` : 'Qoralama';
  if (item.kind === 'project') return item.fields.status === 'paused' ? 'To‘xtatilgan' : 'Kuzatuvda';
  return get(item, 'value');
};

const time = new Intl.DateTimeFormat('ru', { timeZone: 'Asia/Tashkent', dateStyle: 'short', timeStyle: 'short' });
/** D1's own timestamps are UTC without a zone. */
export const when = (stamp: string) => time.format(new Date(/[zZ]|[+-]\d\d:\d\d$/.test(stamp) ? stamp : `${stamp.replace(' ', 'T')}Z`));

/** Resolves to true when the owner confirms. */
export function ask(title: string, text: string, action: string, danger = false): Promise<boolean> {
  return new Promise((resolve) => {
    let answer = false;
    const dialog = h('dialog', { class: 'ask', 'aria-label': title }, h('h3', {}, title), h('p', {}, text), h('div', { class: 'acts' },
      button('Yopish', () => dialog.close()),
      button(action, () => { answer = true; dialog.close(); }, danger ? 'btn is-danger' : 'btn is-main')));
    dialog.addEventListener('close', () => { dialog.remove(); resolve(answer); });
    put(document.querySelector('.admin')!, dialog);
    dialog.showModal();
  });
}

let toastTimer: ReturnType<typeof setTimeout>;
export function toast(text: string) {
  const el = document.querySelector<HTMLElement>('.toast')!;
  el.textContent = text;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { el.textContent = ''; }, 6000);
}
/** Runs an action whose failure has no place of its own on the screen. */
export async function attempt(action: () => Promise<unknown>): Promise<boolean> {
  try {
    await action();
    return true;
  } catch (error) {
    toast(error instanceof Error ? error.message : String(error));
    return false;
  }
}
