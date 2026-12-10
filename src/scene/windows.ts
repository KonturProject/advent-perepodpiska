import geometry from './geometry.json';
import { asset, place } from './scene';
import type { SeenStore } from './seen';
import type { Calendar, OpenDay, PublicDay } from '../shared/types';
import { DAYS, dayLabel, dayNumber } from '../shared/days';

export type WindowView = 'locked' | 'ready' | 'seen';

export function windowView(day: PublicDay, seen: ReadonlySet<string>): WindowView {
  if (day.state !== 'open') return 'locked';
  return seen.has(day.date) ? 'seen' : 'ready';
}

/** Шахматка по этажам (5 / 5 / окно + витрина), витрина всегда зелёная — как на утверждённом эскизе. */
export function shutterColor(index: number): 'red' | 'green' {
  if (index === DAYS.length - 1) return 'green';
  const row = index < 5 ? 0 : index < 10 ? 1 : 2;
  const col = index < 10 ? index % 5 : 0;
  return (row + col) % 2 ? 'green' : 'red';
}

export type WindowsHandle = { update(cal: Calendar): void; open(date: string): void };

type Deps = { loadImage(date: string): Promise<string>; seen: SeenStore; onOpened(day: OpenDay): void };

/** Через сколько после клика показать карточку, мс: створки распахнулись (1,5 с в scene.css) и картинка дня выскочила. */
export const OPEN_MS = 1700;

type Win = { date: string; button: HTMLButtonElement; inside: HTMLElement; pic: HTMLElement; day: PublicDay; picKey: string };

function span(className: string, parent: HTMLElement): HTMLSpanElement {
  const s = document.createElement('span');
  s.className = className;
  parent.appendChild(s);
  return s;
}

export function mountWindows(scene: { under: HTMLElement; layer: HTMLElement }, deps: Deps): WindowsHandle {
  const touch = typeof window.matchMedia === 'function' && window.matchMedia('(hover: none)').matches;
  const reducedMotion = typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const wins: Win[] = geometry.windows.map((g, i) => {
    const date = g.date;
    const inside = place(document.createElement('div'), { x: g.x - 3, y: g.y - 3, w: g.w + 6, h: g.h + 6 });
    inside.className = `win-inside${g.wide ? ' win-inside--wide' : ''}`;
    inside.dataset.date = date;
    const interior = document.createElement('img');
    interior.className = 'win-inside__room';
    interior.src = asset(g.wide ? 'interior-wide.webp' : 'interior.webp');
    interior.alt = '';
    inside.appendChild(interior);
    const pic = span('win-pic', inside);
    scene.under.appendChild(inside);

    const button = place(document.createElement('button'), g) as HTMLButtonElement;
    button.type = 'button';
    button.className = `win win--locked${g.wide ? ' win--wide' : ''}`;
    button.dataset.date = date;
    const color = shutterColor(i);
    for (const side of ['l', 'r'] as const) {
      const shutter = span(`win__shutter win__shutter--${side}`, button);
      shutter.style.backgroundImage = `url("${asset(g.wide ? `shutter-wide-${side}.webp` : `shutter-${color}-${side}.webp`)}")`;
      span('win__num', shutter).textContent = dayNumber(date);
      span('win__shade', shutter);
    }
    span('win__glow', button);
    scene.layer.appendChild(button);
    const win: Win = { date, button, inside, pic, day: { date, state: 'locked' }, picKey: '' };
    button.addEventListener('click', () => handleClick(win));
    return win;
  });

  function render(win: Win) {
    const view = windowView(win.day, deps.seen.all());
    const b = win.button;
    b.classList.toggle('win--locked', view === 'locked');
    b.classList.toggle('win--ready', view === 'ready');
    b.classList.toggle('win--seen', view === 'seen');
    b.disabled = view === 'locked';
    b.tabIndex = view === 'locked' ? -1 : 0;
    const label = dayLabel(win.date);
    b.setAttribute('aria-label', view === 'locked' ? `${label} — откроется позже` : `${label} — ${(win.day as OpenDay).title}`);
    if (touch && view === 'ready') b.classList.add('win--hint');
    renderPic(win);
  }

  /** Картинка дня в окне: эмодзи сразу, загруженная картинка — когда придёт. Закрытый день — пусто. */
  function renderPic(win: Win) {
    const day = win.day;
    const key = day.state === 'open' ? `${day.emoji}|${day.image ?? ''}` : '';
    if (key === win.picKey) return;
    win.picKey = key;
    win.pic.replaceChildren();
    if (day.state !== 'open') return;
    const emoji = span('win-pic__emoji', win.pic);
    emoji.textContent = day.emoji || '✨';
    if (day.image) {
      const want = key;
      deps.loadImage(day.date).then((src) => {
        if (win.picKey !== want) return;
        const img = document.createElement('img');
        img.className = 'win-pic__img';
        img.alt = '';
        img.src = src;
        win.pic.replaceChildren(img);
      }, () => { /* картинка не пришла — остаётся эмодзи */ });
    }
  }

  function handleClick(win: Win) {
    const day = win.day;
    if (day.state !== 'open' || win.button.classList.contains('win--opening')) return;
    if (deps.seen.has(day.date)) {
      deps.onOpened(day);
      return;
    }
    win.button.classList.remove('win--hint');
    win.button.classList.add('win--opening');
    win.inside.classList.add('win-inside--reveal');
    setTimeout(() => {
      deps.seen.add(day.date);
      win.button.classList.remove('win--opening');
      render(win);
      deps.onOpened(day);
    }, reducedMotion ? 350 : OPEN_MS);
  }

  return {
    update(cal) {
      const byDate = new Map(cal.days.map((d) => [d.date, d]));
      for (const win of wins) {
        win.day = byDate.get(win.date) ?? { date: win.date, state: 'locked' };
        render(win);
      }
    },
    open(date) {
      const win = wins.find((w) => w.date === date);
      if (win) handleClick(win);
    },
  };
}
