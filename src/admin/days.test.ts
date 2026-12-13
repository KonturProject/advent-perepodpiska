import { test, expect } from 'vitest';
import { dayStatus, EMOJI } from './days';
import { errorText } from './errors';
import { ApiError } from '../shared/api';
import { ImageReadError } from '../shared/image';
import type { AdminDay } from '../shared/types';

const admin = (date: string, extra: Partial<AdminDay> = {}): AdminDay => ({
  date, title: 'Праздник', emoji: '🎄', text: '', taskOn: false, taskText: '', image: null, updatedAt: '', open: false, manualOpen: false, ...extra,
});

test('открытый день', () => {
  expect(dayStatus(admin('2026-12-14', { open: true }), '2026-12-16')).toEqual({ kind: 'open', text: 'открыт' });
});

test('будущий день, открытый вручную', () => {
  expect(dayStatus(admin('2026-12-17', { open: true, manualOpen: true }), '2026-12-16')).toEqual({ kind: 'open', text: 'открыт вручную' });
});

test('будущий день', () => {
  expect(dayStatus(admin('2026-12-17'), '2026-12-16')).toEqual({ kind: 'locked', text: 'закрыт до 17 декабря' });
});

test('будущий незаполненный день', () => {
  expect(dayStatus(admin('2026-12-17', { title: '' }), '2026-12-16')).toEqual({ kind: 'locked', text: 'закрыт до 17 декабря · не заполнен' });
});

test('дата наступила, а названия нет — предупреждение', () => {
  expect(dayStatus(admin('2026-12-15', { title: '' }), '2026-12-16')).toEqual({ kind: 'warn', text: '⚠ дата наступила, но не заполнен' });
});

test('палитра — 40 разных эмодзи', () => {
  expect(EMOJI).toHaveLength(40);
  expect(new Set(EMOJI).size).toBe(40);
});

test('понятные тексты ошибок', () => {
  expect(errorText(new ApiError('title_required'))).toBe('Этот день уже открыт у всех. Без названия окошко закроется — впишите название.');
  expect(errorText(new ApiError('network'))).toMatch(/Нет связи/);
  expect(errorText(new ImageReadError())).toMatch(/не открылась/);
  expect(errorText(new Error('x'))).toMatch(/Попробуйте ещё раз/);
});
