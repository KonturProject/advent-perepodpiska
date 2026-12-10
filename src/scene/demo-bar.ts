import { DAYS, dayLabel, weekdayShort } from '../shared/days';
import type * as Demo from '../shared/demo';

function el<K extends keyof HTMLElementTagNameMap>(tag: K, className: string, parent: HTMLElement, text?: string): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  parent.appendChild(node);
  return node;
}

/** Плашка демо-режима: какой «сегодня» показать, переход календарь ↔ админка, сброс правок и ответов. */
export function mountDemoBar(demo: typeof Demo, o: { page?: 'calendar' | 'admin' } = {}): void {
  const today = demo.demoToday(location.search);
  const bar = el('div', 'demo-bar', document.body);
  el('span', 'demo-bar__chip', bar, 'Демо');
  el('span', 'demo-bar__text', bar, 'праздники выдуманные, ответы никуда не уходят');
  const label = el('label', 'demo-bar__day', bar, 'Как в день ');
  const select = el('select', '', label);
  for (const d of DAYS) el('option', '', select, `${weekdayShort(d)}, ${dayLabel(d)}`).value = d;
  select.value = today;
  select.addEventListener('change', () => {
    const params = new URLSearchParams(location.search);
    params.set('demo', select.value);
    location.search = params.toString();
  });
  const link = el('a', 'demo-bar__link', bar, o.page === 'admin' ? 'Календарь ↗' : 'Админка ↗');
  link.href = o.page === 'admin' ? `./?demo=${today}` : `admin.html?demo=${today}`;
  const reset = el('button', 'demo-bar__reset', bar, 'Сбросить');
  reset.type = 'button';
  reset.title = 'Вернуть выдуманные праздники и удалить демо-ответы';
  reset.addEventListener('click', () => {
    try {
      demo.resetDemo(window.localStorage);
    } catch {
      // хранилище недоступно — сбрасывать нечего
    }
    location.reload();
  });
}
