import { test, expect } from 'vitest';
import { startNotice } from './calendar';
import type { Calendar } from './types';
import { DAYS } from './days';

const cal = (today: string, open: string[] = []): Calendar => ({
  today, now: '',
  days: DAYS.map((date) => (open.includes(date)
    ? { date, state: 'open', title: 'П', emoji: '', image: null, text: '', task: null }
    : { date, state: 'locked' })),
});

test('до 14 декабря — подсказка, когда откроется первое окошко', () => {
  expect(startNotice(cal('2026-12-13'))).toBe('Первое окошко откроется в понедельник, 14 декабря');
});

test('координатор открыл окошко раньше — подсказки нет', () => {
  expect(startNotice(cal('2026-12-13', ['2026-12-14']))).toBe('');
});

test('с 14 декабря подсказки нет', () => {
  expect(startNotice(cal('2026-12-14'))).toBe('');
});
