import { test, expect } from 'vitest';
import { createDemoApi, demoToday, isDemo, DEMO_DAYS } from './demo';
import { ApiError } from './api';
import { memoryStorage } from '../scene/seen';
import { DAYS } from './days';

const make = (today = '2026-12-18', storage = memoryStorage()) => createDemoApi({ today, storage, delayMs: 0 });
const code = (p: Promise<unknown>) => p.then(() => 'ok', (e) => (e instanceof ApiError ? e.code : String(e)));

test('демо включается параметром ?demo, день можно выбрать', () => {
  expect(isDemo('')).toBe(false);
  expect(isDemo('?backend=x')).toBe(false);
  expect(isDemo('?demo')).toBe(true);
  expect(demoToday('?demo')).toBe('2026-12-18');
  expect(demoToday('?demo=2026-12-23')).toBe('2026-12-23');
  expect(demoToday('?demo=2027-01-01')).toBe('2026-12-18');
});

test('12 выдуманных дней, у всех есть название', () => {
  expect(DEMO_DAYS.map((d) => d.date)).toEqual(DAYS);
  expect(DEMO_DAYS.every((d) => d.title && d.emoji)).toBe(true);
});

test('календарь «как 18 декабря»: первая неделя открыта, закрытые дни без содержимого', async () => {
  const cal = await make().calendar();
  expect(cal.today).toBe('2026-12-18');
  expect(cal.days.filter((d) => d.state === 'open').map((d) => d.date)).toEqual(DAYS.slice(0, 5));
  expect(cal.days[5]).toEqual({ date: '2026-12-21', state: 'locked' });
});

test('картинка закрытого дня — locked', async () => {
  expect(await code(make().image('2026-12-21'))).toBe('locked');
});

test('ответ на задание сохраняется и виден в демо-админке, в том числе после перезагрузки', async () => {
  const storage = memoryStorage();
  const api = make('2026-12-18', storage);
  const task = DEMO_DAYS.find((d) => d.taskOn && d.date <= '2026-12-18')!;
  await api.submit({ date: task.date, name: 'Анна Петрова', branch: 'Калуга', group: '5', text: 'ответ', photos: [{ full: 'data:image/jpeg;base64,FULL', thumb: 'data:image/jpeg;base64,TH' }] });
  const again = make('2026-12-18', storage);
  const [a] = await again.answers('любой');
  expect(a).toMatchObject({ date: task.date, name: 'Анна Петрова', branch: 'Калуга', group: '5', text: 'ответ', thumbs: ['data:image/jpeg;base64,TH'], hidden: false });
  expect(await again.answerPhoto('любой', a.photoIds[0])).toMatch(/^data:image\/jpeg;base64,/);
  await again.hideAnswer('любой', a.id, true);
  expect((await make('2026-12-18', storage).answers('x'))[0].hidden).toBe(true);
});

test('день без задания или закрытый — task_closed', async () => {
  const api = make();
  const noTask = DEMO_DAYS.find((d) => !d.taskOn && d.date <= '2026-12-18')!;
  const base = { name: 'Анна', branch: 'Калуга' as const, group: '5', text: 'x', photos: [] };
  expect(await code(api.submit({ ...base, date: noTask.date }))).toBe('task_closed');
  expect(await code(api.submit({ ...base, date: '2026-12-28' }))).toBe('task_closed');
});

test('демо-админка: подходит любой непустой PIN', async () => {
  const api = make();
  expect(await code(api.login(''))).toBe('invalid_pin');
  expect(await code(api.login('0000'))).toBe('ok');
});

test('правка дня видна в календаре; стереть название открытого дня нельзя', async () => {
  const storage = memoryStorage();
  const api = make('2026-12-18', storage);
  const d14 = (await api.adminDays('x')).days[0];
  await api.saveDay('x', { ...d14, emoji: '🎉' });
  const cal = await make('2026-12-18', storage).calendar();
  expect(cal.days[0]).toMatchObject({ state: 'open', emoji: '🎉' });
  expect(await code(api.saveDay('x', { ...d14, title: '' }))).toBe('title_required');
});

test('картинка дня в демо-админке', async () => {
  const api = make();
  const day = await api.setDayImage('x', '2026-12-14', 'data:image/webp;base64,AAAA');
  expect(day.image).not.toBeNull();
  expect(await api.image('2026-12-14')).toBe('data:image/webp;base64,AAAA');
  expect(await api.adminImage('x', '2026-12-14')).toBe('data:image/webp;base64,AAAA');
});

test('демо: координатор открывает будущий день вручную и закрывает обратно', async () => {
  const storage = memoryStorage();
  const api = make('2026-12-18', storage);
  expect(await api.setManualOpen('1', '2026-12-21', true)).toMatchObject({ manualOpen: true, open: true });
  expect((await make('2026-12-18', storage).calendar()).days[5]).toMatchObject({ date: '2026-12-21', state: 'open' });
  await api.setManualOpen('1', '2026-12-21', false);
  expect((await api.calendar()).days[5]).toEqual({ date: '2026-12-21', state: 'locked' });
});

test('демо: день без названия вручную не открыть', async () => {
  const api = make();
  await api.saveDay('1', { date: '2026-12-22', title: '', emoji: '', text: '', taskOn: false, taskText: '' });
  expect(await code(api.setManualOpen('1', '2026-12-22', true))).toBe('title_required');
});
