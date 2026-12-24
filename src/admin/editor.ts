import { api, destroy, discard, edit, get, move, onChange, resetText, save, saveAnyway, type Item } from './store';
import { ask, attempt, button, h, label, put, textName, toast, when } from './ui';

interface Hooks {
  /** Redraw everything: the item is gone, or was replaced by another version. */
  reload: (id?: string) => void;
  images: boolean;
}

function statusLine(item: Item): Array<Node | string> {
  const dot = (kind = '') => h('i', { class: `dot ${kind}` });
  switch (item.state) {
    case 'dirty': return [dot('is-slow'), 'Saqlanmagan o‘zgarish bor'];
    case 'saving': return ['Saqlanmoqda'];
    case 'saved': return [dot(), `Saqlandi, ${item.savedAt}.${item.stale ? ' Saytda bir necha daqiqadan keyin ko‘rinadi.' : ''}`];
    case 'error': return [dot('is-down'), 'Saqlanmadi'];
    case 'conflict': return [dot('is-down'), 'Saqlanmadi: boshqa oynada o‘zgargan'];
    case 'signedout': return [dot('is-down'), 'Saqlanmadi: tizimdan chiqib qolgansiz'];
    default: return [item.isNew ? 'Hali saqlanmagan' : 'O‘zgarish yo‘q'];
  }
}

/** What went wrong and what to do about it. The typed text is always kept. */
function trouble(item: Item): Node[] {
  if (item.state === 'error') return [h('p', {}, item.error), button('Qayta urinish', () => save(item), 'bar-btn')];
  if (item.state === 'conflict') {
    return [
      h('p', {}, 'Bu yozuv boshqa oynada o‘zgartirilgan, shuning uchun ustidan yozilmadi. Baribir saqlasangiz, o‘sha variant Tarixda qoladi.'),
      button('Baribir saqlash', () => saveAnyway(item), 'bar-btn'),
    ];
  }
  if (item.state === 'signedout') {
    return [
      h('p', {}, 'Sessiya tugagan. Matningiz shu brauzerda turibdi: yangi oynada kiring, keyin shu yerda saqlang.'),
      h('a', { class: 'bar-btn', href: '/admin', target: '_blank' }, 'Kirish'),
      button('Saqlash', () => save(item), 'bar-btn'),
    ];
  }
  return [];
}

export function editor(item: Item, { reload, images }: Hooks): HTMLElement {
  let count = 0;
  const syncers: Array<() => void> = [];
  const field = (name: string, key: string, props: Record<string, any> = {}, note?: string) => {
    const id = `field-${key}-${count++}`;
    const el = h((props.rows ? 'textarea' : 'input') as 'textarea', { id, class: 'field', 'data-field': key, ...props, oninput: () => edit(item, key, el.value) });
    const sync = () => { if (el !== document.activeElement && el.value !== String(get(item, key))) el.value = String(get(item, key)); };
    sync();
    syncers.push(sync);
    return h('div', { class: `f f-${key}` }, h('label', { for: id }, name), el, note && h('p', { class: 'note' }, note));
  };
  const choice = (name: string, key: string, options: Array<[string, string]>) => {
    const buttons = options.map(([value, text]) => button(text, () => edit(item, key, value), ''));
    syncers.push(() => options.forEach(([value], i) => buttons[i].setAttribute('aria-pressed', String(get(item, key) === value))));
    return h('div', { class: 'f' }, h('span', { class: 'f-label' }, name), h('div', { class: 'seg', role: 'group', 'aria-label': name }, buttons));
  };
  const removeButton = (what: string, text: string) => !item.isNew && button(`${what}ni o‘chirish`, async () => {
    if (await ask(`“${label(item)}” o‘chirilsinmi?`, text, 'O‘chirish', true) && await attempt(() => destroy(item))) {
      toast('O‘chirildi. Tarix bo‘limidan qaytarish mumkin.');
      reload();
    }
  }, 'link-btn is-crit');

  const body = h('div', { class: 'ed-body' });
  if (item.kind === 'post') {
    const content = field('Matn (Markdown)', 'content', { rows: 12, class: 'field is-code', spellcheck: 'false' });
    const area = content.querySelector('textarea')!;
    const upload = async (file: File) => {
      toast('Rasm yuklanmoqda');
      const form = new FormData();
      form.append('file', file);
      await attempt(async () => {
        const { url } = await api('upload', 'POST', form);
        area.setRangeText(`\n![Rasm tavsifi](${url})\n`, area.selectionStart, area.selectionEnd, 'end');
        edit(item, 'content', area.value);
        toast('Rasm qo‘shildi. Kvadrat qavs ichiga tavsifini yozing.');
      });
    };
    const picker = h('input', { type: 'file', accept: 'image/png,image/jpeg,image/webp,image/avif,image/gif', hidden: true, onchange: () => { if (picker.files?.[0]) upload(picker.files[0]); picker.value = ''; } });
    const take = (event: Event, files?: FileList) => {
      const image = [...(files ?? [])].find((file) => file.type.startsWith('image/'));
      if (!images || !image) return;
      event.preventDefault();
      upload(image);
    };
    area.addEventListener('paste', (event) => take(event, event.clipboardData?.files));
    area.addEventListener('drop', (event) => take(event, event.dataTransfer?.files));
    put(body, field('Sarlavha', 'title', { maxlength: 200 }), content,
      ...(images ? [h('div', {}, button('Rasm qo‘shish', () => picker.click()), picker)] : []),
      h('details', { class: 'more' }, h('summary', {}, 'Manzil, sana, teglar va qisqa tavsif'),
        field('Manzil: sodops.uz/blog/', 'slug', { maxlength: 200 }, 'O‘zgartirsangiz, nashr qilingan eski havola yangisiga yo‘naltiriladi.'),
        field('Nashr sanasi', 'date', { type: 'date' }, 'Bo‘sh bo‘lsa, birinchi nashr kuni yoziladi.'),
        field('Teglar, vergul bilan', 'tags'), field('Qisqa tavsif', 'excerpt', { rows: 3 }, 'Bo‘sh bo‘lsa, matn boshidan olinadi.'),
        removeButton('Post', 'Post saytdan olib tashlanadi. Uni keyin Tarix bo‘limidan qaytarish mumkin.')));
  } else if (item.kind === 'text') {
    put(body, field(textName(item.id), 'value', { rows: 6 }), h('p', { class: 'note' }, 'Faqat matn, formatlashsiz. Saqlangach saytda yangilanadi.'),
      ...(item.overridden ? [h('div', {}, button('Koddagi matnga qaytarish', async () => {
        if (await ask('Koddagi matnga qaytarilsinmi?', 'Hozirgi matn Tarixda qoladi.', 'Qaytarish') && await attempt(() => resetText(item))) reload(item.id);
      }, 'link-btn'))] : []));
  } else {
    const check = item.lastCheck;
    const target = h('div', { class: 'f-pair' }, field('Host', 'check_host', { placeholder: 'mc.sodops.uz' }), field('Port', 'check_port', { inputmode: 'numeric' }));
    const address = field('Tekshiriladigan manzil', 'status_url', { type: 'url' }, 'Bo‘sh bo‘lsa, yuqoridagi manzil tekshiriladi. Faqat sodops.uz va subdomenlari.');
    syncers.push(() => {
      const http = get(item, 'check_type') === 'http';
      target.hidden = http;
      address.hidden = !http;
    });
    put(body, 
      ...(check ? [h('p', { class: 'note' }, h('i', { class: `dot ${check.status === 'up' ? '' : check.status === 'degraded' ? 'is-slow' : 'is-down'}` }),
        `Oxirgi tekshiruv ${when(check.timestamp)}: ${check.status === 'up' ? 'ishlayapti' : check.status === 'degraded' ? 'sekin' : 'ishlamayapti'}, ${check.latency_ms} ms`)] : []),
      field('Nomi', 'name'), field('Tavsif', 'description', { rows: 4 }), field('Manzil', 'url', { type: 'url' }), field('Kod manzili (GitHub)', 'repo_url', { type: 'url' }),
      choice('Kuzatuv', 'status', [['active', 'Yoqilgan'], ['paused', 'To‘xtatilgan']]),
      choice('Tekshiruv turi', 'check_type', [['http', 'Sayt'], ['tcp', 'Port'], ['minecraft', 'Minecraft']]), address, target,
      ...(item.isNew ? [] : [h('div', { class: 'acts' },
        button('Yuqoriga', async () => { if (await attempt(() => move(item, -1))) reload(item.id); }),
        button('Pastga', async () => { if (await attempt(() => move(item, 1))) reload(item.id); })),
      h('div', {}, removeButton('Loyiha', 'Loyihani Tarixdan qaytarish mumkin, lekin uning uptime yozuvlari butunlay o‘chadi.'))]));
  }

  const past = h('div', { class: 'past' });
  put(body, past);
  if (!item.isNew) {
    api(`history?kind=${item.kind}&id=${encodeURIComponent(item.id)}`).then(({ revisions }) => {
      if (revisions.length) put(past, h('h3', {}, 'Oldingi variantlar'), ...revisions.slice(0, 5).map((revision: any) => revisionRow(revision, reload, item)));
    }).catch(() => put(past, h('p', { class: 'note' }, 'Tarixni ochib bo‘lmadi.')));
  }

  const strip = h('div', { class: 'strip-msg', role: 'alert' });
  const status = h('span', { class: 'state-line', role: 'status' });
  const actions = h('div', { class: 'foot-acts' });
  const root = h('div', { class: 'ed' }, strip, body, h('div', { class: 'win-foot ed-foot' }, status, actions));

  const paint = (changed: Item) => {
    if (changed !== item) return;
    const saving = item.state === 'saving';
    const action = (text: string, onclick: () => void, main = false, enabled = true) => button(text, onclick, main ? 'btn is-main' : 'btn', { disabled: saving || !enabled });
    syncers.forEach((sync) => sync());
    strip.replaceChildren(...trouble(item));
    strip.hidden = !strip.children.length;
    status.replaceChildren(...statusLine(item));
    if (item.draft && !saving) {
      put(status, ' ', button('Bekor qilish', async () => {
        if (await ask('Yozganlaringiz bekor qilinsinmi?', 'Saqlanmagan o‘zgarishlar o‘chadi va ularni qaytarib bo‘lmaydi.', 'Bekor qilish', true)) {
          discard(item);
          reload(item.isNew ? undefined : item.id);
        }
      }, 'link-btn'));
    }
    const dirty = Boolean(item.draft);
    const busy = (text: string) => (saving ? 'Saqlanmoqda' : text);
    actions.replaceChildren(...(item.kind !== 'post' ? [action(busy('Saqlash'), () => save(item), true, dirty)]
      : item.fields.published
        ? [action('Nashrdan olish', () => save(item, { published: false })), action(busy('Saqlash'), () => save(item), true, dirty)]
        : [action('Qoralamani saqlash', () => save(item), false, dirty), action(busy('Nashr qilish'), () => save(item, { published: true }), true)]));
  };
  const stop = onChange((changed) => (root.isConnected ? paint(changed) : stop()));
  paint(item);
  root.addEventListener('keydown', (event) => {
    if ((event.ctrlKey || event.metaKey) && event.key === 's') {
      event.preventDefault();
      if (item.draft) save(item);
    }
  });
  return root;
}

const ACTIONS: Record<string, string> = { update: 'O‘zgartirishdan oldin', delete: 'O‘chirishdan oldin', restore: 'Qaytarishdan oldin', import: 'Zaxiradan tiklashdan oldin' };
const KINDS: Record<string, string> = { post: 'Post', text: 'Matn', project: 'Loyiha' };

/** One earlier state with a button to go back to it. `item` is set inside that item's own editor. */
export function revisionRow(revision: any, reload: (id?: string) => void, item?: Item) {
  const { state, kind } = revision;
  const old = kind === 'text' ? state.value ?? 'Koddagi matn' : kind === 'post' ? state.content : state.description ?? state.name;
  const title = kind === 'text' ? textName(revision.item_id) : state.title ?? state.name ?? revision.item_id;
  return h('div', { class: 'hist' },
    h('div', { class: 'hist-top' }, (!item || kind !== 'text') && h('b', {}, title),
      h('span', { class: 'note' }, `${item ? '' : `${KINDS[kind]}. `}${ACTIONS[revision.action]}, ${when(revision.created_at)}`),
      button('Qaytarish', async () => {
        if (item?.draft) return toast('Avval yozganlaringizni saqlang yoki bekor qiling.');
        if (await attempt(() => api(`history/${revision.id}`, 'POST'))) {
          toast('Qaytarildi.');
          reload(item?.id);
        }
      }, 'link-btn')),
    h('p', {}, String(old ?? '').slice(0, 260)));
}
