import type { OpenDay } from '../shared/types';
import { dayLabel, weekdayFull } from '../shared/days';
import { renderMarkup } from '../shared/markup';

function el<K extends keyof HTMLElementTagNameMap>(tag: K, className: string, parent: HTMLElement): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  node.className = className;
  parent.appendChild(node);
  return node;
}

/** Карточка праздника — праздничный свиток поверх сцены. Закрывается крестиком, Esc и кликом мимо свитка. */
export function openCard(day: OpenDay, deps: { imageUrl: string | null; onTask(date: string): void }): void {
  document.querySelectorAll('dialog.card').forEach((d) => d.remove());

  const dialog = document.createElement('dialog');
  dialog.className = 'card';
  dialog.setAttribute('aria-label', day.title);
  const paper = el('div', 'card__paper', dialog);

  const close = () => {
    if (dialog.open && typeof dialog.close === 'function') dialog.close();
    dialog.remove();
  };

  const closeBtn = el('button', 'card__close', paper);
  closeBtn.type = 'button';
  closeBtn.setAttribute('aria-label', 'Закрыть');
  closeBtn.textContent = '×';
  closeBtn.addEventListener('click', close);

  const body = el('div', 'card__body', paper);
  el('p', 'card__date', body).textContent = `${weekdayFull(day.date)}, ${dayLabel(day.date)}`;
  const pic = el('div', 'card__pic', body);
  if (deps.imageUrl) {
    const img = el('img', '', pic);
    img.src = deps.imageUrl;
    img.alt = '';
  } else {
    pic.textContent = day.emoji || '✨';
  }
  el('h2', 'card__title', body).textContent = day.title;
  if (day.text.trim()) el('div', 'card__text', body).innerHTML = renderMarkup(day.text);

  if (day.task) {
    const task = el('section', 'card__task', body);
    el('h3', 'card__task-title', task).textContent = 'Задание дня';
    el('div', 'card__task-text', task).innerHTML = renderMarkup(day.task);
    const send = el('button', 'card__send', task);
    send.type = 'button';
    send.textContent = '📮 Отправить через почтовый ящик';
    send.addEventListener('click', () => {
      close();
      deps.onTask(day.date);
    });
  }

  dialog.addEventListener('close', () => dialog.remove());
  dialog.addEventListener('click', (e) => {
    if (e.target === dialog) close();
  });

  document.body.appendChild(dialog);
  if (typeof dialog.showModal === 'function') dialog.showModal();
  else dialog.setAttribute('open', '');
  closeBtn.blur();
}
