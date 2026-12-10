// @vitest-environment jsdom
import { describe, test, expect } from 'vitest';
import { windowView, shutterColor, mountWindows } from './windows';
import type { Calendar, OpenDay, PublicDay } from '../shared/types';
import { DAYS } from '../shared/days';

const open = (date: string, extra: Partial<OpenDay> = {}): OpenDay => ({ date, state: 'open', title: 'Праздник', emoji: '🎉', image: null, text: '', task: null, ...extra });
const locked = (date: string): PublicDay => ({ date, state: 'locked' });

function memorySeen(dates: string[] = []) {
  const s = new Set(dates);
  return { has: (d: string) => s.has(d), add: (d: string) => { s.add(d); }, all: () => new Set(s) };
}

describe('состояние окна', () => {
  test('закрытый день — locked, даже если когда-то открывали', () => {
    expect(windowView(locked('2026-12-17'), new Set(['2026-12-17']))).toBe('locked');
  });
  test('открытый, но ещё не открытый в этом браузере — ready', () => {
    expect(windowView(open('2026-12-16'), new Set())).toBe('ready');
  });
  test('открытый и уже открытый здесь — seen', () => {
    expect(windowView(open('2026-12-14'), new Set(['2026-12-14']))).toBe('seen');
  });
});

describe('цвет ставен как на эскизе', () => {
  test('шахматка по этажам, витрина зелёная', () => {
    expect(DAYS.map((_, i) => shutterColor(i))).toEqual([
      'red', 'green', 'red', 'green', 'red',
      'green', 'red', 'green', 'red', 'green',
      'red', 'green',
    ]);
  });
});

describe('окна на странице', () => {
  function setup(days: PublicDay[], seen = memorySeen()) {
    const under = document.createElement('div');
    const layer = document.createElement('div');
    const opened: string[] = [];
    const h = mountWindows({ under, layer }, { loadImage: async () => 'data:image/webp;base64,AAAA', seen, onOpened: (d) => opened.push(d.date) });
    const cal: Calendar = { today: '2026-12-14', now: '', days };
    h.update(cal);
    return { under, layer, opened, h };
  }

  test('12 кнопок, доступна только открытая', () => {
    const { layer } = setup(DAYS.map((d) => (d === '2026-12-14' ? open(d) : locked(d))));
    const buttons = [...layer.querySelectorAll('button')];
    expect(buttons).toHaveLength(12);
    const enabled = buttons.filter((b) => !b.disabled);
    expect(enabled.map((b) => b.dataset.date)).toEqual(['2026-12-14']);
    expect(enabled[0].classList.contains('win--ready')).toBe(true);
  });

  test('уже открытое в этом браузере окно сразу распахнуто, клик открывает карточку без анимации', () => {
    const { layer, opened } = setup(DAYS.map((d) => (d === '2026-12-14' ? open(d) : locked(d))), memorySeen(['2026-12-14']));
    const btn = layer.querySelector<HTMLButtonElement>('[data-date="2026-12-14"]')!;
    expect(btn.classList.contains('win--seen')).toBe(true);
    btn.click();
    expect(opened).toEqual(['2026-12-14']);
  });

  test('закрытое окно на клик не реагирует', () => {
    const { layer, opened } = setup(DAYS.map(locked));
    layer.querySelector<HTMLButtonElement>('[data-date="2026-12-15"]')!.click();
    expect(opened).toEqual([]);
  });

  test('содержимое закрытого дня в разметку не попадает', () => {
    const { under } = setup(DAYS.map((d) => (d === '2026-12-14' ? open(d, { emoji: '🍪' }) : locked(d))));
    expect(under.textContent).toContain('🍪');
    expect(under.querySelectorAll('.win-pic:not(:empty)')).toHaveLength(1);
  });
});
