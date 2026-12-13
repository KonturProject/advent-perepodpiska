// @vitest-environment jsdom
import { test, expect, vi } from 'vitest';
import { mountDays } from './days';
import { DAYS } from '../shared/days';
import type { AdminDay } from '../shared/types';

const day = (date: string, extra: Partial<AdminDay> = {}): AdminDay => ({
  date, title: `День ${date.slice(8)}`, emoji: '🎄', text: '', taskOn: false, taskText: '', image: null, updatedAt: '', open: date <= '2026-12-16', manualOpen: false, ...extra,
});
const flush = () => new Promise((r) => setTimeout(r, 0));

async function mount(days: AdminDay[]) {
  const setManualOpen = vi.fn(async (_pin: string, date: string, open: boolean) => ({ ...days.find((d) => d.date === date)!, manualOpen: open, open: open || date <= '2026-12-16' }));
  const api = {
    adminDays: async () => ({ today: '2026-12-16', days }),
    saveDay: vi.fn(), setDayImage: vi.fn(), adminImage: vi.fn(), setManualOpen,
  };
  document.body.replaceChildren();
  const view = mountDays(document.body, { pin: () => '1', authLost: () => {}, api });
  await view.reload();
  return { setManualOpen };
}

const pick = (date: string) => {
  const items = [...document.querySelectorAll<HTMLButtonElement>('.day-item')];
  items[DAYS.indexOf(date)].click();
};
const openBtn = () => document.querySelector<HTMLButtonElement>('.manual__btn');

test('будущий заполненный день можно открыть для всех из админки', async () => {
  window.confirm = () => true;
  const { setManualOpen } = await mount(DAYS.map((d) => day(d)));
  pick('2026-12-17');
  expect(openBtn()!.textContent).toMatch(/Открыть сейчас для всех/);
  openBtn()!.click();
  await flush();
  expect(setManualOpen).toHaveBeenCalledWith('1', '2026-12-17', true);
  expect(document.querySelector('.editor__head .chip')!.textContent).toBe('открыт вручную');
  expect(document.querySelectorAll('.day-item')[3].textContent).toMatch(/открыт вручную/);
  expect(openBtn()!.textContent).toMatch(/Вернуть по расписанию/);
});

test('открытый вручную день можно вернуть по расписанию', async () => {
  window.confirm = () => true;
  const { setManualOpen } = await mount(DAYS.map((d) => day(d, d === '2026-12-18' ? { manualOpen: true, open: true } : {})));
  pick('2026-12-18');
  openBtn()!.click();
  await flush();
  expect(setManualOpen).toHaveBeenCalledWith('1', '2026-12-18', false);
  expect(document.querySelector('.editor__head .chip')!.textContent).toBe('закрыт до 18 декабря');
});

test('отказ в подтверждении ничего не открывает', async () => {
  window.confirm = () => false;
  const { setManualOpen } = await mount(DAYS.map((d) => day(d)));
  pick('2026-12-17');
  openBtn()!.click();
  await flush();
  expect(setManualOpen).not.toHaveBeenCalled();
});

test('день без названия открыть нельзя — кнопка неактивна', async () => {
  await mount(DAYS.map((d) => day(d, d === '2026-12-17' ? { title: '' } : {})));
  pick('2026-12-17');
  expect(openBtn()!.disabled).toBe(true);
});

test('у дня, чья дата уже наступила, кнопки нет — он открыт по расписанию', async () => {
  await mount(DAYS.map((d) => day(d)));
  pick('2026-12-15');
  expect(openBtn()).toBeNull();
});
