import type { AdminDay, DayInput } from '../shared/types';
import { DAYS, WEEKS, dayLabel, weekdayShort, weekLabel } from '../shared/days';
import type { Api } from '../shared/api';
import { compressImage } from '../shared/image';
import { errorText, isAuthError } from './errors';
import { openPreview } from './preview';

export const EMOJI = [
  '🎄', '🎁', '🍪', '🍊', '🍰', '☕', '🎉', '✨', '⭐', '❄️',
  '⛄', '🦌', '🔔', '🕯️', '🧦', '🎅', '🤶', '🍫', '🍬', '🍭',
  '🥂', '🍾', '🎶', '🎤', '📞', '📸', '🏆', '💪', '😎', '🥳',
  '🤩', '😂', '🙌', '👏', '💌', '📮', '🧁', '🍕', '🍔', '🥟',
];

export type DayStatus = { kind: 'open' | 'locked' | 'warn'; text: string };

export function dayStatus(d: AdminDay, today: string): DayStatus {
  if (d.open) return { kind: 'open', text: d.manualOpen && d.date > today ? 'открыт вручную' : 'открыт' };
  if (d.date <= today && !d.title) return { kind: 'warn', text: '⚠ дата наступила, но не заполнен' };
  return { kind: 'locked', text: `закрыт до ${dayLabel(d.date)}${d.title ? '' : ' · не заполнен'}` };
}

type Ctx = { pin(): string; authLost(): void; api: Pick<Api, 'adminDays' | 'saveDay' | 'setManualOpen' | 'setDayImage' | 'adminImage'> };

function el<K extends keyof HTMLElementTagNameMap>(tag: K, className: string, parent?: HTMLElement, text?: string): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  parent?.appendChild(node);
  return node;
}

function field(parent: HTMLElement, label: string, hint?: string): HTMLElement {
  const wrap = el('div', 'field', parent);
  el('div', 'field__label', wrap, label);
  if (hint) el('div', 'field__hint', wrap, hint);
  return wrap;
}

const time = () => new Date().toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' });

export function mountDays(host: HTMLElement, ctx: Ctx) {
  let days: AdminDay[] = [];
  let today = '';
  let current: string | null = null;
  let dirty = false;
  const imageCache = new Map<string, Promise<string>>();

  const root = el('section', 'days', host);
  const toolbar = el('div', 'toolbar', root);
  const previewLabel = el('label', 'toolbar__label', toolbar, 'Предпросмотр как в день ');
  const previewSelect = el('select', 'input input--select', previewLabel);
  for (const d of DAYS) el('option', '', previewSelect, `${weekdayShort(d)}, ${dayLabel(d)}`).value = d;
  const previewBtn = el('button', 'btn', toolbar, '👀 Показать');
  previewBtn.type = 'button';
  const loadStatus = el('span', 'status', toolbar);

  const layout = el('div', 'days__layout', root);
  const list = el('nav', 'days__list', layout);
  const editor = el('form', 'editor', layout);
  editor.noValidate = true;
  el('p', 'editor__empty', editor, 'Выберите день слева.');

  const adminImage = (date: string) => {
    const d = days.find((x) => x.date === date);
    const key = `${date}:${d?.image ?? ''}`;
    let p = imageCache.get(key);
    if (!p) {
      p = ctx.api.adminImage(ctx.pin(), date).catch((err) => {
        imageCache.delete(key);
        throw err;
      });
      imageCache.set(key, p);
    }
    return p;
  };

  function fail(err: unknown, status: HTMLElement) {
    if (isAuthError(err)) return ctx.authLost();
    status.textContent = errorText(err);
    status.className = 'status status--error';
  }

  function replaceDay(d: AdminDay) {
    days = days.map((x) => (x.date === d.date ? d : x));
    renderList();
  }

  function renderList() {
    list.replaceChildren();
    WEEKS.forEach((week, i) => {
      el('h3', 'days__week', list, `${i + 1}-я неделя · ${weekLabel(i as 0 | 1 | 2)}`);
      for (const date of week) {
        const d = days.find((x) => x.date === date);
        if (!d) continue;
        const status = dayStatus(d, today);
        const item = el('button', `day-item day-item--${status.kind}${date === current ? ' day-item--active' : ''}`, list);
        item.type = 'button';
        el('span', 'day-item__emoji', item, d.image ? '🖼️' : d.emoji || '·');
        const text = el('span', 'day-item__text', item);
        el('span', 'day-item__date', text, `${weekdayShort(date)}, ${dayLabel(date)}`);
        el('span', 'day-item__title', text, d.title || 'без названия');
        el('span', `chip chip--${status.kind}`, item, status.text);
        item.addEventListener('click', () => select(date));
      }
    });
  }

  function select(date: string) {
    if (date === current) return;
    if (dirty && !window.confirm('Есть несохранённые изменения. Перейти к другому дню без сохранения?')) return;
    current = date;
    dirty = false;
    renderList();
    renderEditor();
  }

  function renderEditor() {
    const d = days.find((x) => x.date === current);
    editor.replaceChildren();
    if (!d) return;
    const status = dayStatus(d, today);
    const head = el('div', 'editor__head', editor);
    el('h2', 'editor__title', head, `${weekdayShort(d.date)}, ${dayLabel(d.date)}`);
    const chip = el('span', `chip chip--${status.kind}`, head, status.text);
    const showStatus = (x: AdminDay) => {
      const st = dayStatus(x, today);
      chip.className = `chip chip--${st.kind}`;
      chip.textContent = st.text;
    };

    // Запасной выход на день запуска: открыть день у всех раньше срока или вернуть по расписанию.
    let paintManual: (x: AdminDay) => void = () => {};
    if (d.date > today) {
      const manual = el('div', 'manual', editor);
      const btn = el('button', 'btn manual__btn', manual);
      btn.type = 'button';
      const note = el('span', 'manual__note', manual);
      const manualStatus = el('span', 'status', manual);
      paintManual = (x) => {
        btn.textContent = x.manualOpen ? '🔒 Вернуть по расписанию' : '🔓 Открыть сейчас для всех';
        btn.classList.toggle('manual__btn--on', x.manualOpen);
        btn.disabled = !x.manualOpen && !x.title;
        note.textContent = x.manualOpen
          ? 'Открыт раньше срока: сотрудники уже видят этот день.'
          : x.title
            ? `Если что-то пошло не так — откройте день сразу, не дожидаясь ${dayLabel(x.date)}.`
            : 'Чтобы открыть раньше срока, сначала впишите и сохраните название.';
      };
      paintManual(d);
      btn.addEventListener('click', async () => {
        const now = days.find((x) => x.date === d.date)!;
        if (dirty) {
          manualStatus.className = 'status status--error';
          manualStatus.textContent = 'Сначала сохраните изменения дня.';
          return;
        }
        const open = !now.manualOpen;
        const question = open
          ? `Открыть «${now.title}» (${dayLabel(now.date)}) для всех прямо сейчас? Страницы сотрудников обновятся сами в течение 5 минут.`
          : `Вернуть ${dayLabel(now.date)} по расписанию? Окошко снова закроется до ${dayLabel(now.date)}.`;
        if (!window.confirm(question)) return;
        btn.disabled = true;
        manualStatus.className = 'status';
        manualStatus.textContent = open ? 'Открываю…' : 'Закрываю…';
        try {
          const saved = await ctx.api.setManualOpen(ctx.pin(), now.date, open);
          replaceDay(saved);
          if (current !== saved.date) return;
          showStatus(saved);
          paintManual(saved);
          manualStatus.className = 'status status--ok';
          manualStatus.textContent = `${open ? 'Открыт для всех' : 'Вернули по расписанию'} ✓ ${time()}`;
        } catch (err) {
          fail(err, manualStatus);
          paintManual(days.find((x) => x.date === d.date)!);
        }
      });
    }

    const titleField = field(editor, 'Название праздника', 'Без названия окошко не откроется.');
    const title = el('input', 'input', titleField);
    title.value = d.title;
    title.maxLength = 80;
    title.placeholder = 'Например: Вкусная пятница';

    const emojiField = field(editor, 'Эмодзи', 'Появляется в окошке и на карточке, если нет картинки.');
    const palette = el('div', 'palette', emojiField);
    const own = el('input', 'input input--emoji', emojiField);
    own.maxLength = 16;
    own.placeholder = 'свой';
    own.setAttribute('aria-label', 'Свой эмодзи');
    let emoji = d.emoji;
    const markEmoji = () => {
      palette.querySelectorAll('button').forEach((b) => b.classList.toggle('palette__item--on', b.textContent === emoji));
      own.value = EMOJI.includes(emoji) ? '' : emoji;
    };
    for (const e of EMOJI) {
      const b = el('button', 'palette__item', palette, e);
      b.type = 'button';
      b.addEventListener('click', () => {
        emoji = e;
        dirty = true;
        markEmoji();
      });
    }
    own.addEventListener('input', () => {
      emoji = own.value.trim();
      dirty = true;
      palette.querySelectorAll('button').forEach((b) => b.classList.toggle('palette__item--on', b.textContent === emoji));
    });
    markEmoji();

    const imageField = field(editor, 'Картинка дня', 'Важнее эмодзи. Сохраняется сразу, без кнопки «Сохранить».');
    const imageRow = el('div', 'image-row', imageField);
    const preview = el('div', 'image-row__preview', imageRow);
    const pick = el('label', 'btn btn--ghost', imageRow, '🖼️ Выбрать файл');
    const file = el('input', '', pick);
    file.type = 'file';
    file.accept = 'image/*';
    file.hidden = true;
    const remove = el('button', 'btn btn--ghost', imageRow, 'Убрать');
    remove.type = 'button';
    const imageStatus = el('span', 'status', imageField);
    const showImage = (src: string | null) => {
      preview.replaceChildren();
      remove.hidden = !src;
      if (src) {
        const img = el('img', '', preview);
        img.src = src;
        img.alt = '';
      } else {
        el('span', 'image-row__none', preview, 'нет');
      }
    };
    showImage(null);
    if (d.image) {
      preview.replaceChildren(el('span', 'image-row__none', undefined, '…'));
      remove.hidden = false;
      adminImage(d.date).then((src) => current === d.date && showImage(src), (err) => fail(err, imageStatus));
    }
    file.addEventListener('change', async () => {
      const chosen = file.files?.[0];
      file.value = '';
      if (!chosen) return;
      imageStatus.className = 'status';
      imageStatus.textContent = 'Сжимаю…';
      try {
        const dataUrl = await compressImage(chosen, { maxSide: 512, type: 'image/webp', quality: 0.85 });
        imageStatus.textContent = 'Загружаю…';
        const saved = await ctx.api.setDayImage(ctx.pin(), d.date, dataUrl);
        imageCache.set(`${saved.date}:${saved.image ?? ''}`, Promise.resolve(dataUrl));
        replaceDay(saved);
        if (current === d.date) showImage(dataUrl);
        imageStatus.className = 'status status--ok';
        imageStatus.textContent = `Картинка сохранена ✓ ${time()}`;
      } catch (err) {
        fail(err, imageStatus);
      }
    });
    remove.addEventListener('click', async () => {
      remove.disabled = true;
      try {
        const saved = await ctx.api.setDayImage(ctx.pin(), d.date, null);
        replaceDay(saved);
        if (current === d.date) showImage(null);
        imageStatus.className = 'status status--ok';
        imageStatus.textContent = `Картинка убрана ✓ ${time()}`;
      } catch (err) {
        fail(err, imageStatus);
      } finally {
        remove.disabled = false;
      }
    });

    const textField = field(editor, 'Текст карточки', 'Пустая строка — новый абзац. **так** — жирный. Ссылки с https:// станут кликабельными.');
    const text = el('textarea', 'input input--area', textField);
    text.value = d.text;
    text.maxLength = 4000;
    text.rows = 7;

    const taskField = field(editor, 'Задание');
    const taskToggle = el('label', 'check', taskField);
    const taskOn = el('input', '', taskToggle);
    taskOn.type = 'checkbox';
    taskOn.checked = d.taskOn;
    el('span', '', taskToggle, 'В этот день есть задание — ответы через почтовый ящик');
    const taskText = el('textarea', 'input input--area', taskField);
    taskText.value = d.taskText;
    taskText.maxLength = 1000;
    taskText.rows = 3;
    taskText.placeholder = 'Например: пришлите фото, как украсили рабочее место';
    const syncTask = () => { taskText.disabled = !taskOn.checked; };
    taskOn.addEventListener('change', syncTask);
    syncTask();

    for (const input of [title, text, taskText, taskOn]) input.addEventListener('input', () => { dirty = true; });

    const actions = el('div', 'editor__actions', editor);
    const save = el('button', 'btn btn--primary', actions, 'Сохранить');
    save.type = 'submit';
    const saveStatus = el('span', 'status', actions);

    editor.onsubmit = async (e) => {
      e.preventDefault();
      if (save.disabled) return;
      const input: DayInput = { date: d.date, title: title.value.trim(), emoji, text: text.value, taskOn: taskOn.checked, taskText: taskText.value.trim() };
      save.disabled = true;
      saveStatus.className = 'status';
      saveStatus.textContent = 'Сохраняю…';
      try {
        const saved = await ctx.api.saveDay(ctx.pin(), input);
        dirty = false;
        replaceDay(saved);
        showStatus(saved);
        paintManual(saved);
        saveStatus.className = 'status status--ok';
        saveStatus.textContent = `Сохранено ✓ ${time()}`;
      } catch (err) {
        fail(err, saveStatus);
      } finally {
        save.disabled = false;
      }
    };
  }

  previewBtn.addEventListener('click', () => {
    if (dirty && !window.confirm('Есть несохранённые изменения — в предпросмотре их не будет. Всё равно показать?')) return;
    openPreview(days, previewSelect.value, adminImage);
  });

  window.addEventListener('beforeunload', (e) => {
    if (dirty) e.preventDefault();
  });

  async function reload() {
    loadStatus.className = 'status';
    loadStatus.textContent = 'Загружаю дни…';
    try {
      const res = await ctx.api.adminDays(ctx.pin());
      days = res.days;
      today = res.today;
      loadStatus.textContent = '';
      previewSelect.value = DAYS.find((x) => x >= today) ?? DAYS[DAYS.length - 1];
      if (!current) current = DAYS.find((x) => x >= today) ?? DAYS[0];
      renderList();
      renderEditor();
    } catch (err) {
      fail(err, loadStatus);
    }
  }

  return { reload, root, titleOf: (date: string) => days.find((d) => d.date === date)?.title ?? '' };
}
