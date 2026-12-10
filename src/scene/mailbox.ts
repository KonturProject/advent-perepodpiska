import geometry from './geometry.json';
import { asset, showBubble } from './scene';
import { ApiError } from '../shared/api';
import { compressImage, ImageReadError } from '../shared/image';
import { renderMarkup } from '../shared/markup';
import { dayLabel } from '../shared/days';
import { BRANCHES, type Branch, type Calendar, type OpenDay, type Photo, type PublicDay, type Submission } from '../shared/types';

/** Открытые дни с заданием, новые первыми. */
export function activeTasks(days: PublicDay[]): OpenDay[] {
  return days
    .filter((d): d is OpenDay => d.state === 'open' && Boolean(d.task))
    .sort((a, b) => (a.date < b.date ? 1 : -1));
}

export type MailboxHandle = { update(cal: Calendar): void; openForm(date?: string): void };

type Deps = { submit(s: Submission): Promise<{ id: string }>; storage: Storage; compress?: typeof compressImage };

const PROFILE_KEY = 'advent.profile';
const PHOTOS_MAX = 3;
/** Пределы сервера (Code.gs): длина data URL полного фото и миниатюры. */
const FULL_MAX = 1_450_000;
const THUMB_MAX = 44_000;

const SEND_ERRORS: Partial<Record<string, string>> = {
  network: 'Не получилось отправить — проверьте интернет и попробуйте ещё раз',
  task_closed: 'Приём ответов на это задание закрыт',
  too_large: 'Фото слишком большие — уберите одно',
  bad_request: 'Проверьте, что всё заполнено, и попробуйте ещё раз',
};

type Profile = { name: string; branch: Branch; group: string };

function readProfile(storage: Storage): Partial<Profile> {
  try {
    const raw = JSON.parse(storage.getItem(PROFILE_KEY) ?? '{}');
    const out: Partial<Profile> = {};
    if (typeof raw.name === 'string') out.name = raw.name.slice(0, 80);
    if (typeof raw.group === 'string') out.group = raw.group.slice(0, 40);
    if (BRANCHES.includes(raw.branch)) out.branch = raw.branch;
    return out;
  } catch {
    return {};
  }
}

function writeProfile(storage: Storage, p: Profile) {
  try {
    storage.setItem(PROFILE_KEY, JSON.stringify(p));
  } catch {
    // не пишет — в следующий раз впишут заново
  }
}

function el<K extends keyof HTMLElementTagNameMap>(tag: K, className: string, parent?: HTMLElement, text?: string): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  parent?.appendChild(node);
  return node;
}

type PhotoItem = { node: HTMLElement; ready: Promise<void>; photo: Photo | null };

export function mountMailbox(scene: { layer: HTMLElement; mailbox: HTMLButtonElement }, deps: Deps): MailboxHandle {
  const compress = deps.compress ?? compressImage;
  const m = geometry.mailbox;
  let tasks: OpenDay[] = [];

  // Маркер: письмо подпрыгивает над ящиком, бирка «Есть задание!»; флажок поднимает CSS по классу mailbox--task.
  const letter = el('img', 'mailbox__letter', scene.mailbox);
  letter.src = asset('letter.webp');
  letter.alt = '';
  letter.draggable = false;
  Object.assign(letter.style, { left: `${(m.w - m.letter.w) / 2 - 22}px`, top: `${-m.letter.h - 18}px`, width: `${m.letter.w}px`, height: `${m.letter.h}px` });
  el('span', 'mailbox__tag', scene.mailbox, 'Есть задание!');

  scene.mailbox.addEventListener('click', () => openForm());

  const bubble = (text: string, ms?: number) => showBubble(scene.layer, m.x + m.w / 2, m.y - m.letter.h - 30, text, ms);

  let dialog: HTMLDialogElement | null = null;
  let form!: HTMLFormElement;
  let select!: HTMLSelectElement;
  let taskText!: HTMLElement;
  let photosBox!: HTMLElement;
  let addPhoto!: HTMLLabelElement;
  let sendBtn!: HTMLButtonElement;
  let status!: HTMLElement;
  let photos: PhotoItem[] = [];
  let sending = false;

  const input = (name: string) => form.querySelector<HTMLInputElement | HTMLTextAreaElement>(`[name=${name}]`)!;
  const errorFor = (name: string) => form.querySelector<HTMLElement>(`[data-error-for=${name}]`)!;

  function field(parent: HTMLElement, label: string, name: string): HTMLElement {
    const wrap = el('label', 'letter__field', parent);
    el('span', 'letter__label', wrap, label);
    const box = el('span', 'letter__control', wrap);
    el('span', 'letter__error', wrap).dataset.errorFor = name;
    return box;
  }

  function build() {
    dialog = el('dialog', 'letter');
    dialog.setAttribute('aria-label', 'Письмо в почтовый ящик');
    form = el('form', 'letter__paper', dialog);
    form.noValidate = true;
    const close = el('button', 'letter__close', form, '×');
    close.type = 'button';
    close.setAttribute('aria-label', 'Закрыть');
    close.addEventListener('click', closeDialog);
    el('h2', 'letter__title', form, 'Письмо в почтовый ящик');
    el('p', 'letter__sub', form, 'Ответ увидит только координатор');

    const taskBox = field(form, 'К какому заданию', 'date');
    select = el('select', 'letter__input', taskBox);
    select.name = 'date';
    taskText = el('div', 'letter__task', form);
    select.addEventListener('change', showTask);

    const name = el('input', 'letter__input', field(form, 'Имя и фамилия', 'name'));
    name.name = 'name';
    name.maxLength = 80;
    name.autocomplete = 'name';

    const branchWrap = el('fieldset', 'letter__field letter__branches', form);
    el('legend', 'letter__label', branchWrap, 'Филиал');
    const radios = el('span', 'letter__radios', branchWrap);
    for (const b of BRANCHES) {
      const lab = el('label', 'letter__radio', radios);
      const r = el('input', '', lab);
      r.type = 'radio';
      r.name = 'branch';
      r.value = b;
      el('span', '', lab, b);
    }
    el('span', 'letter__error', branchWrap).dataset.errorFor = 'branch';

    const group = el('input', 'letter__input', field(form, 'Группа', 'group'));
    group.name = 'group';
    group.maxLength = 40;

    const text = el('textarea', 'letter__input letter__area', field(form, 'Ответ', 'text'));
    text.name = 'text';
    text.maxLength = 2000;
    text.rows = 4;
    text.placeholder = 'Например: ID звонка 123456';

    const photoField = el('div', 'letter__field', form);
    el('span', 'letter__label', photoField, 'Фото — до трёх');
    photosBox = el('div', 'letter__photos', photoField);
    addPhoto = el('label', 'letter__add', photosBox, '📷 Добавить фото');
    const file = el('input', '', addPhoto);
    file.type = 'file';
    file.accept = 'image/*';
    file.multiple = true;
    file.hidden = true;
    file.addEventListener('change', () => {
      const files = [...(file.files ?? [])];
      file.value = '';
      for (const f of files) {
        if (photos.length >= PHOTOS_MAX) {
          status.textContent = 'Можно приложить до трёх фото';
          break;
        }
        addFile(f);
      }
    });

    const actions = el('div', 'letter__actions', form);
    sendBtn = el('button', 'letter__send', actions, 'Отправить');
    sendBtn.type = 'submit';
    status = el('p', 'letter__status', actions);
    status.setAttribute('role', 'status');

    form.addEventListener('submit', (e) => {
      e.preventDefault();
      void send();
    });
    document.body.appendChild(dialog);

    const p = readProfile(deps.storage);
    if (p.name) name.value = p.name;
    if (p.group) group.value = p.group;
    if (p.branch) form.querySelector<HTMLInputElement>(`[name=branch][value="${p.branch}"]`)!.checked = true;
  }

  function closeDialog() {
    if (!dialog) return;
    if (dialog.open && typeof dialog.close === 'function') dialog.close();
    else dialog.removeAttribute('open');
  }

  function showTask() {
    const day = tasks.find((t) => t.date === select.value);
    taskText.innerHTML = day?.task ? renderMarkup(day.task) : '';
  }

  function syncAdd() {
    addPhoto.hidden = photos.length >= PHOTOS_MAX;
  }

  function addFile(f: File) {
    const node = el('div', 'letter__photo letter__photo--busy', undefined, 'Сжимаю…');
    photosBox.insertBefore(node, addPhoto);
    const item: PhotoItem = { node, photo: null, ready: Promise.resolve() };
    const remove = el('button', 'letter__photo-x', undefined, '×');
    remove.type = 'button';
    remove.setAttribute('aria-label', 'Убрать фото');
    remove.addEventListener('click', () => {
      photos = photos.filter((p) => p !== item);
      node.remove();
      syncAdd();
    });
    item.ready = (async () => {
      try {
        let full = await compress(f, { maxSide: 1600, type: 'image/jpeg', quality: 0.82 });
        if (full.length > FULL_MAX) full = await compress(f, { maxSide: 1280, type: 'image/jpeg', quality: 0.6 });
        let thumb = await compress(f, { maxSide: 320, type: 'image/jpeg', quality: 0.7 });
        if (thumb.length > THUMB_MAX) thumb = await compress(f, { maxSide: 240, type: 'image/jpeg', quality: 0.5 });
        item.photo = { full, thumb };
        const img = el('img', '');
        img.src = thumb;
        img.alt = '';
        node.className = 'letter__photo';
        node.replaceChildren(img, remove);
      } catch (err) {
        node.className = 'letter__photo letter__photo--bad';
        node.replaceChildren(el('span', '', undefined, err instanceof ImageReadError ? 'Это фото не открылось — пришлите JPG или PNG' : 'Это фото не получилось подготовить'), remove);
      }
    })();
    photos.push(item);
    syncAdd();
  }

  function validate(): boolean {
    form.querySelectorAll<HTMLElement>('[data-error-for]').forEach((e) => { e.textContent = ''; });
    let ok = true;
    const set = (name: string, msg: string) => {
      if (ok) (name === 'branch' ? form.querySelector<HTMLInputElement>('[name=branch]') : input(name))?.focus();
      errorFor(name).textContent = msg;
      ok = false;
    };
    if (!select.value) set('date', 'Выберите задание');
    if (input('name').value.trim().length < 2) set('name', 'Напишите имя и фамилию');
    if (!form.querySelector<HTMLInputElement>('[name=branch]:checked')) set('branch', 'Выберите филиал');
    if (!input('group').value.trim()) set('group', 'Напишите группу');
    if (!input('text').value.trim() && !photos.some((p) => p.photo || !p.node.classList.contains('letter__photo--bad'))) set('text', 'Напишите ответ или добавьте фото');
    return ok;
  }

  async function send() {
    if (sending) return;
    if (!validate()) return;
    sending = true;
    sendBtn.disabled = true;
    sendBtn.textContent = 'Отправляем…';
    status.textContent = '';
    try {
      await Promise.all(photos.map((p) => p.ready));
      const ready = photos.map((p) => p.photo).filter((p): p is Photo => p !== null);
      const text = input('text').value.trim();
      if (!text && !ready.length) {
        errorFor('text').textContent = 'Напишите ответ или добавьте фото';
        return;
      }
      const profile: Profile = {
        name: input('name').value.trim(),
        branch: form.querySelector<HTMLInputElement>('[name=branch]:checked')!.value as Branch,
        group: input('group').value.trim(),
      };
      await deps.submit({ date: select.value, ...profile, text, photos: ready });
      writeProfile(deps.storage, profile);
      input('text').value = '';
      photos.forEach((p) => p.node.remove());
      photos = [];
      syncAdd();
      closeDialog();
      flyIntoSlot();
      bubble('Письмо отправлено!');
    } catch (err) {
      const code = err instanceof ApiError ? err.code : '';
      status.textContent = SEND_ERRORS[code] ?? 'Не получилось отправить — попробуйте ещё раз';
    } finally {
      sending = false;
      sendBtn.disabled = false;
      sendBtn.textContent = 'Отправить';
    }
  }

  /** Письмо падает в щель ящика: только transform и opacity. */
  function flyIntoSlot() {
    const fly = el('img', 'letter-fly', scene.layer);
    fly.src = asset('letter.webp');
    fly.alt = '';
    Object.assign(fly.style, { left: `${m.x + m.w * 0.42 - m.letter.w / 2}px`, top: `${m.y + m.h * 0.16 - m.letter.h / 2}px`, width: `${m.letter.w}px`, height: `${m.letter.h}px` });
    setTimeout(() => fly.remove(), 900);
  }

  function openForm(date?: string) {
    if (!tasks.length) {
      bubble('Сегодня заданий нет — загляни позже', 3000);
      return;
    }
    if (!dialog) build();
    const keep = date ?? select.value;
    select.replaceChildren(...tasks.map((t) => {
      const o = el('option', '', undefined, `${dayLabel(t.date)} — ${t.title}`);
      o.value = t.date;
      return o;
    }));
    select.value = tasks.some((t) => t.date === keep) ? keep : tasks[0].date;
    showTask();
    status.textContent = '';
    if (!dialog!.open) {
      if (typeof dialog!.showModal === 'function') dialog!.showModal();
      else dialog!.setAttribute('open', '');
    }
  }

  return {
    update(cal) {
      tasks = activeTasks(cal.days);
      scene.mailbox.classList.toggle('mailbox--task', tasks.length > 0);
      scene.mailbox.setAttribute('aria-label', tasks.length ? 'Почтовый ящик — есть задание' : 'Почтовый ящик');
    },
    openForm,
  };
}
