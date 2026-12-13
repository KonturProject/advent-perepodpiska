import { describe, test, expect } from 'vitest';
import { setupBackend, TEST_ADMIN_PIN as PIN } from './gas-harness.mjs';

// «Сегодня» — 2026-12-16, 10:00 МСК.
const admin = (b, action, extra = {}) => b.post({ action, pin: PIN, ...extra });
const dataUrl = (text, type = 'image/webp') => `data:${type};base64,${Buffer.from(text).toString('base64')}`;
const filled = (b, date) => admin(b, 'saveDay', { date, title: 'Праздник', emoji: '🎉', text: '', taskOn: false, taskText: '' });
const find = (cal, date) => cal.days.find((d) => d.date === date);
const liveFiles = (b) => [...b.drive.files.values()].filter((f) => !f.trashed);

describe('картинка дня', () => {
  test('у открытого дня картинку видно и её можно скачать', () => {
    const b = setupBackend();
    filled(b, '2026-12-14');
    const r = admin(b, 'setDayImage', { date: '2026-12-14', dataUrl: dataUrl('пряник') });
    expect(r.ok).toBe(true);
    expect(typeof r.day.image).toBe('string');
    expect(find(b.get(), '2026-12-14').image).toBe(r.day.image);
    expect(b.get({ action: 'image', date: '2026-12-14' })).toEqual({ ok: true, dataUrl: dataUrl('пряник') });
  });

  test('картинку закрытого дня не отдают никому, кроме админки', () => {
    const b = setupBackend();
    filled(b, '2026-12-17');
    admin(b, 'setDayImage', { date: '2026-12-17', dataUrl: dataUrl('сюрприз') });
    expect(find(b.get(), '2026-12-17')).toEqual({ date: '2026-12-17', state: 'locked' });
    expect(b.get({ action: 'image', date: '2026-12-17' })).toEqual({ ok: false, error: 'locked' });
    expect(admin(b, 'adminImage', { date: '2026-12-17' })).toEqual({ ok: true, dataUrl: dataUrl('сюрприз') });
    expect(b.post({ action: 'adminImage', pin: '0', date: '2026-12-17' }).error).toBe('invalid_pin');
  });

  test('замена картинки убирает старый файл в корзину и меняет версию', () => {
    const b = setupBackend();
    filled(b, '2026-12-14');
    const first = admin(b, 'setDayImage', { date: '2026-12-14', dataUrl: dataUrl('один') }).day.image;
    b.advance(1000);
    const second = admin(b, 'setDayImage', { date: '2026-12-14', dataUrl: dataUrl('два', 'image/jpeg') }).day.image;
    expect(second).not.toBe(first);
    expect(liveFiles(b)).toHaveLength(1);
    expect(b.get({ action: 'image', date: '2026-12-14' }).dataUrl).toBe(dataUrl('два', 'image/jpeg'));
  });

  test('null убирает картинку', () => {
    const b = setupBackend();
    filled(b, '2026-12-14');
    admin(b, 'setDayImage', { date: '2026-12-14', dataUrl: dataUrl('один') });
    const r = admin(b, 'setDayImage', { date: '2026-12-14', dataUrl: null });
    expect(r.day.image).toBeNull();
    expect(liveFiles(b)).toHaveLength(0);
    expect(b.get({ action: 'image', date: '2026-12-14' })).toEqual({ ok: false, error: 'not_found' });
  });

  test('слишком большая или не картинка — отказ', () => {
    const b = setupBackend();
    filled(b, '2026-12-14');
    const prefix = 'data:image/webp;base64,';
    expect(admin(b, 'setDayImage', { date: '2026-12-14', dataUrl: prefix + 'A'.repeat(250001 - prefix.length) }).error).toBe('too_large');
    expect(admin(b, 'setDayImage', { date: '2026-12-14', dataUrl: dataUrl('<script>', 'text/html') }).error).toBe('bad_request');
    expect(admin(b, 'setDayImage', { date: '2026-12-14', dataUrl: 'data:image/png;base64,не base64' }).error).toBe('bad_request');
    expect(admin(b, 'setDayImage', { date: '2026-12-14', dataUrl: 42 }).error).toBe('bad_request');
    expect(liveFiles(b)).toHaveLength(0);
  });

  test('ответ с картинкой кэшируется на время', () => {
    const b = setupBackend();
    filled(b, '2026-12-14');
    const version = admin(b, 'setDayImage', { date: '2026-12-14', dataUrl: dataUrl('кэш') }).day.image;
    b.get({ action: 'image', date: '2026-12-14' });
    expect(b.cache.get(`img:2026-12-14:${version}`)?.value).toBe(dataUrl('кэш'));
  });

  test('дата не из календаря — bad_request', () => {
    const b = setupBackend();
    expect(b.get({ action: 'image', date: '2026-12-19' })).toEqual({ ok: false, error: 'bad_request' });
  });
});

test('картинка дня, открытого вручную, отдаётся всем', () => {
  const b = setupBackend();
  b.post({ action: 'saveDay', pin: PIN, date: '2026-12-17', title: 'Четверг', emoji: '', text: '', taskOn: false, taskText: '' });
  b.post({ action: 'setDayImage', pin: PIN, date: '2026-12-17', dataUrl: 'data:image/png;base64,iVBORw0KGgo=' });
  expect(b.get({ action: 'image', date: '2026-12-17' })).toEqual({ ok: false, error: 'locked' });
  b.post({ action: 'setManualOpen', pin: PIN, date: '2026-12-17', open: true });
  expect(b.get({ action: 'image', date: '2026-12-17' })).toEqual({ ok: true, dataUrl: 'data:image/png;base64,iVBORw0KGgo=' });
});
