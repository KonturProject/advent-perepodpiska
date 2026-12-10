import type { Api } from '../shared/api';
import { BRANCHES, type Answer, type Branch } from '../shared/types';
import { DAYS, dayLabel, weekdayShort } from '../shared/days';
import { errorText, isAuthError } from './errors';

export type AnswerFilter = { date: string | 'all'; branch: Branch | 'all'; showHidden: boolean };

export function filterAnswers(list: Answer[], f: AnswerFilter): Answer[] {
  return list.filter((a) => (f.showHidden || !a.hidden) && (f.date === 'all' || a.date === f.date) && (f.branch === 'all' || a.branch === f.branch));
}

/** '2026-12-16T10:42:00+03:00' → '16.12, 10:42' (время сервера, МСК). */
export function formatAt(iso: string): string {
  const m = /^\d{4}-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec(iso);
  return m ? `${m[2]}.${m[1]}, ${m[3]}:${m[4]}` : iso;
}

type Ctx = {
  pin(): string;
  authLost(): void;
  titleOf(date: string): string;
  api: Pick<Api, 'answers' | 'answerPhoto' | 'hideAnswer'>;
};

function el<K extends keyof HTMLElementTagNameMap>(tag: K, className: string, parent?: HTMLElement, text?: string): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  parent?.appendChild(node);
  return node;
}

const SAFE_THUMB = /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/;

export function mountAnswers(host: HTMLElement, ctx: Ctx) {
  let list: Answer[] = [];
  const root = el('section', 'answers', host);
  const toolbar = el('div', 'toolbar', root);
  const daySel = el('select', 'input input--select', toolbar);
  daySel.setAttribute('aria-label', 'Задание');
  el('option', '', daySel, 'Все задания').value = 'all';
  for (const d of DAYS) el('option', '', daySel, `${weekdayShort(d)}, ${dayLabel(d)}`).value = d;
  const branchSel = el('select', 'input input--select', toolbar);
  branchSel.setAttribute('aria-label', 'Филиал');
  el('option', '', branchSel, 'Оба филиала').value = 'all';
  for (const b of BRANCHES) el('option', '', branchSel, b).value = b;
  const hiddenLabel = el('label', 'check', toolbar);
  const showHidden = el('input', '', hiddenLabel);
  showHidden.type = 'checkbox';
  el('span', '', hiddenLabel, 'Показать скрытые');
  const refresh = el('button', 'btn', toolbar, '⟳ Обновить');
  refresh.type = 'button';
  const count = el('span', 'answers__count', toolbar);
  const status = el('span', 'status', toolbar);

  const table = el('table', 'answers__table', root);
  const head = el('tr', '', el('thead', '', table));
  for (const h of ['Когда', 'Задание', 'Кто', 'Ответ', 'Фото', '']) el('th', '', head, h);
  const body = el('tbody', '', table);
  const empty = el('p', 'answers__empty', root);

  function fail(err: unknown) {
    if (isAuthError(err)) return ctx.authLost();
    status.textContent = errorText(err);
    status.className = 'status status--error';
  }

  function render() {
    const shown = filterAnswers(list, {
      date: daySel.value,
      branch: branchSel.value as Branch | 'all',
      showHidden: showHidden.checked,
    });
    count.textContent = `Ответов: ${shown.length}`;
    empty.textContent = list.length ? (shown.length ? '' : 'По этому фильтру ответов нет.') : 'Пока никто не прислал ответ.';
    table.hidden = shown.length === 0;
    body.replaceChildren(...shown.map(row));
  }

  function row(a: Answer): HTMLTableRowElement {
    const tr = el('tr', a.hidden ? 'answer answer--hidden' : 'answer');
    tr.dataset.id = a.id;
    el('td', 'answer__at', tr, formatAt(a.at));
    const title = ctx.titleOf(a.date);
    el('td', 'answer__task', tr, title ? `${dayLabel(a.date)} · ${title}` : dayLabel(a.date));
    const who = el('td', 'answer__who', tr);
    el('div', 'answer__name', who, a.name);
    el('div', 'answer__meta', who, `${a.branch} · группа ${a.group}`);
    el('td', 'answer__text', tr, a.text);
    const photos = el('td', 'answer__photos', tr);
    a.photoIds.forEach((id, i) => {
      const src = a.thumbs[i];
      const btn = el('button', 'answer__thumb', photos);
      btn.type = 'button';
      btn.setAttribute('aria-label', `Фото ${i + 1}`);
      if (src && SAFE_THUMB.test(src)) {
        const img = el('img', '', btn);
        img.src = src;
        img.alt = '';
      } else {
        btn.textContent = `📷 ${i + 1}`;
      }
      btn.addEventListener('click', () => openPhoto(id, `${a.name} — ${dayLabel(a.date)}`, `answer-${a.date}-${i + 1}.jpg`));
    });
    const act = el('td', 'answer__act', tr);
    const hide = el('button', 'btn btn--ghost answer__hide', act, a.hidden ? 'Вернуть' : 'Скрыть');
    hide.type = 'button';
    hide.addEventListener('click', async () => {
      hide.disabled = true;
      try {
        await ctx.api.hideAnswer(ctx.pin(), a.id, !a.hidden);
        list = list.map((x) => (x.id === a.id ? { ...x, hidden: !a.hidden } : x));
        render();
      } catch (err) {
        hide.disabled = false;
        fail(err);
      }
    });
    return tr;
  }

  function openPhoto(id: string, caption: string, fileName: string) {
    const box = el('div', 'lightbox', document.body);
    box.setAttribute('role', 'dialog');
    box.setAttribute('aria-label', caption);
    const close = el('button', 'lightbox__close', box, '×');
    close.type = 'button';
    close.setAttribute('aria-label', 'Закрыть');
    const stage = el('div', 'lightbox__stage', box, 'Загружаю фото…');
    const bar = el('div', 'lightbox__bar', box);
    el('span', '', bar, caption);
    const shut = () => {
      box.remove();
      document.removeEventListener('keydown', onKey);
    };
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') shut(); };
    document.addEventListener('keydown', onKey);
    close.addEventListener('click', shut);
    box.addEventListener('click', (e) => { if (e.target === box || e.target === stage) shut(); });
    close.focus();
    ctx.api.answerPhoto(ctx.pin(), id).then((src) => {
      if (!box.isConnected || !SAFE_THUMB.test(src)) return;
      const img = el('img', '');
      img.src = src;
      img.alt = caption;
      stage.replaceChildren(img);
      const save = el('a', 'btn', bar, '⬇ Скачать');
      save.href = src;
      save.download = fileName;
    }, (err) => {
      if (isAuthError(err)) {
        shut();
        ctx.authLost();
      } else {
        stage.textContent = errorText(err);
      }
    });
  }

  daySel.addEventListener('change', render);
  branchSel.addEventListener('change', render);
  showHidden.addEventListener('change', render);
  refresh.addEventListener('click', () => void reload());

  async function reload() {
    refresh.disabled = true;
    status.className = 'status';
    status.textContent = 'Загружаю ответы…';
    try {
      list = await ctx.api.answers(ctx.pin());
      status.textContent = '';
      render();
    } catch (err) {
      fail(err);
    } finally {
      refresh.disabled = false;
    }
  }

  return { reload, root };
}
