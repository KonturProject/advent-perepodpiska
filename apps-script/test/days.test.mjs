import { describe, test, expect } from 'vitest';
import { loadBackend, setupBackend, TEST_ADMIN_PIN as PIN } from './gas-harness.mjs';
import { DAYS } from '../../src/shared/days.ts';

// «Сегодня» во всех тестах — среда 2026-12-16, 10:00 по Москве; все праздники вымышленные.
const admin = (b, action, extra = {}) => b.post({ action, pin: PIN, ...extra });
const day = (date, extra = {}) => ({ date, title: 'Вкусная пятница', emoji: '🍪', text: 'Несём пироги', taskOn: false, taskText: '', ...extra });
const find = (cal, date) => cal.days.find((d) => d.date === date);

describe('календарь', () => {
  test('сервер знает те же 12 дней, что и страница', () => {
    expect([...loadBackend().run('calendarDays_')]).toEqual([...DAYS]);
  });

  test('после setup все 12 дней закрыты и ничего о себе не рассказывают', () => {
    const cal = setupBackend().get({ action: 'calendar' });
    expect(cal.ok).toBe(true);
    expect(cal.today).toBe('2026-12-16');
    expect(cal.days.map((d) => d.date)).toEqual([...DAYS]);
    for (const d of cal.days) expect(d).toEqual({ date: d.date, state: 'locked' });
  });

  test('без параметра action отдаётся календарь', () => {
    expect(setupBackend().get().days).toHaveLength(12);
  });

  test('заполненный прошедший день открыт со всем содержимым', () => {
    const b = setupBackend();
    expect(admin(b, 'saveDay', day('2026-12-14', { taskOn: true, taskText: 'Пришлите фото' })).ok).toBe(true);
    expect(find(b.get({ action: 'calendar' }), '2026-12-14')).toEqual({
      date: '2026-12-14', state: 'open', title: 'Вкусная пятница', emoji: '🍪', image: null, text: 'Несём пироги', task: 'Пришлите фото',
    });
  });

  test('будущий заполненный день закрыт, его текст не уходит со страницы', () => {
    const b = setupBackend();
    admin(b, 'saveDay', day('2026-12-17', { title: 'Секретный четверг', text: 'тайна' }));
    const cal = b.get({ action: 'calendar' });
    expect(find(cal, '2026-12-17')).toEqual({ date: '2026-12-17', state: 'locked' });
    expect(JSON.stringify(cal)).not.toContain('Секретный');
    expect(JSON.stringify(cal)).not.toContain('тайна');
  });

  test('день открывается ровно в полночь по Москве', () => {
    const b = setupBackend({ startAt: Date.parse('2026-12-16T23:59:59+03:00') });
    admin(b, 'saveDay', day('2026-12-17'));
    expect(find(b.get(), '2026-12-17').state).toBe('locked');
    b.advance(2000);
    expect(b.get().today).toBe('2026-12-17');
    expect(find(b.get(), '2026-12-17').state).toBe('open');
  });

  test('прошедший день без названия остаётся закрытым', () => {
    const b = setupBackend();
    admin(b, 'saveDay', day('2026-12-15', { title: '' }));
    expect(find(b.get(), '2026-12-15')).toEqual({ date: '2026-12-15', state: 'locked' });
  });

  test('выключенное задание не показывается, даже если текст есть', () => {
    const b = setupBackend();
    admin(b, 'saveDay', day('2026-12-14', { taskOn: false, taskText: 'Пришлите ID' }));
    expect(find(b.get(), '2026-12-14').task).toBeNull();
  });
});

describe('админка', () => {
  test('нельзя стереть название у дня, который уже открыт у всех', () => {
    const b = setupBackend();
    admin(b, 'saveDay', day('2026-12-14'));
    expect(admin(b, 'saveDay', day('2026-12-14', { title: '   ' }))).toEqual({ ok: false, error: 'title_required' });
    expect(find(b.get(), '2026-12-14').title).toBe('Вкусная пятница');
  });

  test('у будущего дня название можно стереть', () => {
    const b = setupBackend();
    admin(b, 'saveDay', day('2026-12-18'));
    const r = admin(b, 'saveDay', day('2026-12-18', { title: '' }));
    expect(r.ok).toBe(true);
    expect(r.day.title).toBe('');
  });

  test('неверный PIN не пускает', () => {
    const b = setupBackend();
    expect(b.post({ action: 'login', pin: '000000' })).toEqual({ ok: false, error: 'invalid_pin' });
    expect(b.post({ action: 'saveDay', pin: '000000', ...day('2026-12-14') })).toEqual({ ok: false, error: 'invalid_pin' });
    expect(b.post({ action: 'login', pin: PIN })).toEqual({ ok: true });
  });

  test('без свойства ADMIN_PIN не пускает никого', () => {
    const b = setupBackend({ adminPin: null });
    expect(b.post({ action: 'login', pin: '' })).toEqual({ ok: false, error: 'invalid_pin' });
    expect(b.post({ action: 'login' })).toEqual({ ok: false, error: 'invalid_pin' });
  });

  test('кривые данные дня отклоняются', () => {
    const b = setupBackend();
    expect(admin(b, 'saveDay', day('2026-12-19')).error).toBe('bad_request');
    expect(admin(b, 'saveDay', day('2026-12-14', { title: 'я'.repeat(81) })).error).toBe('bad_request');
    expect(admin(b, 'saveDay', day('2026-12-14', { taskOn: 'yes' })).error).toBe('bad_request');
    expect(admin(b, 'saveDay', day('2026-12-14', { text: 42 })).error).toBe('bad_request');
  });

  test('adminDays отдаёт все дни с содержимым, включая будущие', () => {
    const b = setupBackend();
    admin(b, 'saveDay', day('2026-12-14'));
    admin(b, 'saveDay', day('2026-12-29', { title: 'Финал', taskOn: true, taskText: 'Фото команды' }));
    const r = admin(b, 'adminDays');
    expect(r.today).toBe('2026-12-16');
    expect(r.days).toHaveLength(12);
    expect(r.days[0]).toMatchObject({ date: '2026-12-14', title: 'Вкусная пятница', open: true, image: null });
    expect(r.days[11]).toMatchObject({ date: '2026-12-29', title: 'Финал', taskOn: true, taskText: 'Фото команды', open: false });
    expect(r.days[11].updatedAt).toMatch(/^2026-12-16T10:00/);
  });

  test('мусор вместо тела и неизвестное действие — bad_request', () => {
    const b = setupBackend();
    expect(b.postRaw('не json')).toEqual({ ok: false, error: 'bad_request' });
    expect(b.postRaw('[1,2]')).toEqual({ ok: false, error: 'bad_request' });
    expect(b.post({ action: 'dropTables', pin: PIN })).toEqual({ ok: false, error: 'bad_request' });
  });
});

describe('ручное открытие', () => {
  test('будущий день, открытый вручную, виден всем со всем содержимым', () => {
    const b = setupBackend();
    admin(b, 'saveDay', day('2026-12-17', { taskOn: true, taskText: 'Пришлите фото' }));
    const r = admin(b, 'setManualOpen', { date: '2026-12-17', open: true });
    expect(r.ok).toBe(true);
    expect(r.day).toMatchObject({ date: '2026-12-17', manualOpen: true, open: true });
    expect(find(b.get(), '2026-12-17')).toEqual({
      date: '2026-12-17', state: 'open', title: 'Вкусная пятница', emoji: '🍪', image: null, text: 'Несём пироги', task: 'Пришлите фото',
    });
    expect(admin(b, 'adminDays').days[3]).toMatchObject({ date: '2026-12-17', manualOpen: true, open: true });
  });

  test('день без названия вручную не открыть', () => {
    const b = setupBackend();
    expect(admin(b, 'setManualOpen', { date: '2026-12-18', open: true })).toEqual({ ok: false, error: 'title_required' });
    expect(find(b.get(), '2026-12-18')).toEqual({ date: '2026-12-18', state: 'locked' });
  });

  test('ручное открытие можно снять — день снова закрыт и ничего не рассказывает', () => {
    const b = setupBackend();
    admin(b, 'saveDay', day('2026-12-17', { title: 'Секретный четверг' }));
    admin(b, 'setManualOpen', { date: '2026-12-17', open: true });
    const r = admin(b, 'setManualOpen', { date: '2026-12-17', open: false });
    expect(r.day).toMatchObject({ manualOpen: false, open: false });
    expect(find(b.get(), '2026-12-17')).toEqual({ date: '2026-12-17', state: 'locked' });
    expect(JSON.stringify(b.get())).not.toContain('Секретный');
  });

  test('у открытого вручную дня нельзя стереть название', () => {
    const b = setupBackend();
    admin(b, 'saveDay', day('2026-12-22'));
    admin(b, 'setManualOpen', { date: '2026-12-22', open: true });
    expect(admin(b, 'saveDay', day('2026-12-22', { title: '' }))).toEqual({ ok: false, error: 'title_required' });
  });

  test('правка дня не снимает ручное открытие', () => {
    const b = setupBackend();
    admin(b, 'saveDay', day('2026-12-22'));
    admin(b, 'setManualOpen', { date: '2026-12-22', open: true });
    admin(b, 'saveDay', day('2026-12-22', { title: 'Новое название' }));
    expect(find(b.get(), '2026-12-22')).toMatchObject({ state: 'open', title: 'Новое название' });
  });

  test('кривые запросы ручного открытия отклоняются, чужой PIN не пускает', () => {
    const b = setupBackend();
    admin(b, 'saveDay', day('2026-12-17'));
    expect(admin(b, 'setManualOpen', { date: '2026-12-19', open: true }).error).toBe('bad_request');
    expect(admin(b, 'setManualOpen', { date: '2026-12-17', open: 'yes' }).error).toBe('bad_request');
    expect(b.post({ action: 'setManualOpen', pin: '000000', date: '2026-12-17', open: true })).toEqual({ ok: false, error: 'invalid_pin' });
    expect(find(b.get(), '2026-12-17').state).toBe('locked');
  });

  test('живой лист без новой колонки: заголовок дописывается, старые дни читаются', () => {
    const b = setupBackend();
    admin(b, 'saveDay', day('2026-12-14'));
    admin(b, 'saveDay', day('2026-12-17'));
    const sheet = b.sheet('Days');
    for (const row of sheet.rows) row.length = 9; // так лист выглядел до ручного открытия
    expect(find(b.get(), '2026-12-14').state).toBe('open');
    expect(find(b.get(), '2026-12-17').state).toBe('locked');
    expect(admin(b, 'setManualOpen', { date: '2026-12-17', open: true }).ok).toBe(true);
    expect(sheet.rows[0][9]).toBe('manualOpen');
    expect(find(b.get(), '2026-12-17').state).toBe('open');
  });
});
