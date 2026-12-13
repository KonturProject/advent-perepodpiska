import { test, expect } from 'vitest';
import { previewCalendar } from './preview';
import type { AdminDay } from '../shared/types';
import { DAYS } from '../shared/days';

const admin = (date: string, extra: Partial<AdminDay> = {}): AdminDay => ({
  date, title: `День ${date.slice(8)}`, emoji: '🎄', text: 'текст', taskOn: false, taskText: '', image: null, updatedAt: '', open: false, manualOpen: false, ...extra,
});

test('в предпросмотре «как в день 17.12» 17-е открыто, 18-е закрыто', () => {
  const cal = previewCalendar(DAYS.map((d) => admin(d)), '2026-12-17');
  expect(cal.today).toBe('2026-12-17');
  expect(cal.days.find((d) => d.date === '2026-12-17')!.state).toBe('open');
  expect(cal.days.find((d) => d.date === '2026-12-18')!.state).toBe('locked');
});

test('закрытый день несёт только дату и состояние', () => {
  const cal = previewCalendar([admin('2026-12-18', { image: '123', taskOn: true, taskText: 'секрет' })], '2026-12-17');
  expect(cal.days[0]).toEqual({ date: '2026-12-18', state: 'locked' });
});

test('день без названия закрыт даже в свою дату', () => {
  const cal = previewCalendar([admin('2026-12-14', { title: '' })], '2026-12-17');
  expect(cal.days[0].state).toBe('locked');
});

test('галочка задания снята — задания нет, даже если текст остался', () => {
  const cal = previewCalendar([admin('2026-12-14', { taskOn: false, taskText: 'старое' })], '2026-12-17');
  expect(cal.days[0]).toMatchObject({ state: 'open', task: null });
});

test('задание включено — текст задания в дне, картинка — метка версии', () => {
  const cal = previewCalendar([admin('2026-12-14', { taskOn: true, taskText: 'фото ёлки', image: '42' })], '2026-12-17');
  expect(cal.days[0]).toEqual({ date: '2026-12-14', state: 'open', title: 'День 14', emoji: '🎄', image: '42', text: 'текст', task: 'фото ёлки' });
});

test('день, открытый вручную, в предпросмотре открыт и до своей даты', () => {
  const cal = previewCalendar([admin('2026-12-18', { manualOpen: true })], '2026-12-17');
  expect(cal.days[0]).toMatchObject({ date: '2026-12-18', state: 'open', title: 'День 18' });
});
