import { describe, test, expect } from 'vitest';
import { setupBackend, TEST_ADMIN_PIN as PIN } from './gas-harness.mjs';

// «Сегодня» — 2026-12-16, 10:00 МСК. Имена вымышленные.
const admin = (b, action, extra = {}) => b.post({ action, pin: PIN, ...extra });
const jpeg = (text) => `data:image/jpeg;base64,${Buffer.from(text).toString('base64')}`;
const photo = (n) => ({ full: jpeg(`полное фото ${n}`), thumb: jpeg(`миниатюра ${n}`) });
const letter = (extra = {}) => ({ action: 'submit', date: '2026-12-16', name: 'Анна Тестова', branch: 'Калуга', group: 'Группа 3', text: 'ID 12345', photos: [], ...extra });

function withTask(options) {
  const b = setupBackend(options);
  admin(b, 'saveDay', { date: '2026-12-16', title: 'День звонков', emoji: '📞', text: '', taskOn: true, taskText: 'Пришлите ID звонков' });
  admin(b, 'saveDay', { date: '2026-12-15', title: 'Без задания', emoji: '🍪', text: '', taskOn: false, taskText: 'старое задание' });
  admin(b, 'saveDay', { date: '2026-12-17', title: 'Завтра', emoji: '⭐', text: '', taskOn: true, taskText: 'Фото группы' });
  return b;
}

describe('почтовый ящик', () => {
  test('письмо с фото доходит до координатора, полное фото открывается', () => {
    const b = withTask();
    const sent = b.post(letter({ photos: [photo(1), photo(2)] }));
    expect(sent.ok).toBe(true);
    const { answers } = admin(b, 'answers');
    expect(answers).toHaveLength(1);
    const a = answers[0];
    expect(a).toMatchObject({ id: sent.id, date: '2026-12-16', name: 'Анна Тестова', branch: 'Калуга', group: 'Группа 3', text: 'ID 12345', hidden: false });
    expect(a.at).toMatch(/^2026-12-16T10:00/);
    expect(a.thumbs).toEqual([jpeg('миниатюра 1'), jpeg('миниатюра 2')]);
    expect(a.photoIds).toHaveLength(2);
    expect(admin(b, 'answerPhoto', { id: a.photoIds[1] })).toEqual({ ok: true, dataUrl: jpeg('полное фото 2') });
  });

  test('ответы видит только админка', () => {
    const b = withTask();
    b.post(letter());
    expect(b.post({ action: 'answers', pin: '000' }).error).toBe('invalid_pin');
    expect(JSON.stringify(b.get())).not.toContain('Анна');
  });

  test('новые ответы первыми', () => {
    const b = withTask();
    b.post(letter({ name: 'Первый Автор' }));
    b.advance(60_000);
    b.post(letter({ name: 'Второй Автор' }));
    expect(admin(b, 'answers').answers.map((a) => a.name)).toEqual(['Второй Автор', 'Первый Автор']);
  });

  test('на день без задания, закрытый день или выключенное задание ответить нельзя', () => {
    const b = withTask();
    expect(b.post(letter({ date: '2026-12-15' }))).toEqual({ ok: false, error: 'task_closed' });
    expect(b.post(letter({ date: '2026-12-17' }))).toEqual({ ok: false, error: 'task_closed' });
    expect(b.post(letter({ date: '2026-12-14' }))).toEqual({ ok: false, error: 'task_closed' });
    admin(b, 'saveDay', { date: '2026-12-16', title: 'День звонков', emoji: '📞', text: '', taskOn: false, taskText: 'Пришлите ID звонков' });
    expect(b.post(letter())).toEqual({ ok: false, error: 'task_closed' });
  });

  test('без подписи или с пустым письмом — bad_request', () => {
    const b = withTask();
    expect(b.post(letter({ text: '', photos: [] })).error).toBe('bad_request');
    expect(b.post(letter({ name: 'А' })).error).toBe('bad_request');
    expect(b.post(letter({ group: '  ' })).error).toBe('bad_request');
    expect(b.post(letter({ branch: 'Москва' })).error).toBe('bad_request');
    expect(b.post(letter({ photos: [photo(1), photo(2), photo(3), photo(4)] })).error).toBe('bad_request');
    expect(b.post(letter({ photos: [{ full: jpeg('x') }] })).error).toBe('bad_request');
    expect(b.post(letter({ photos: [{ full: 'data:image/png;base64,AAAA', thumb: jpeg('x') }] })).error).toBe('bad_request');
    expect(b.post(letter({ date: '2026-12-19' })).error).toBe('bad_request');
    expect(admin(b, 'answers').answers).toHaveLength(0);
  });

  test('слишком большое фото — too_large, на Диск ничего не попадает', () => {
    const b = withTask();
    const prefix = 'data:image/jpeg;base64,';
    const huge = { full: prefix + 'A'.repeat(1_500_001 - prefix.length), thumb: jpeg('m') };
    expect(b.post(letter({ photos: [huge] }))).toEqual({ ok: false, error: 'too_large' });
    const bigThumb = { full: jpeg('f'), thumb: prefix + 'A'.repeat(45_001 - prefix.length) };
    expect(b.post(letter({ photos: [bigThumb] }))).toEqual({ ok: false, error: 'too_large' });
    const answersFiles = [...b.drive.files.values()];
    expect(answersFiles).toHaveLength(0);
  });

  test('answerPhoto не отдаёт чужие файлы', () => {
    const b = withTask();
    const day = admin(b, 'setDayImage', { date: '2026-12-17', dataUrl: 'data:image/webp;base64,AAAA' });
    expect(day.ok).toBe(true);
    const fileId = [...b.drive.files.keys()][0];
    expect(admin(b, 'answerPhoto', { id: fileId })).toEqual({ ok: false, error: 'not_found' });
  });

  test('скрытый ответ остаётся в списке с пометкой', () => {
    const b = withTask();
    const { id } = b.post(letter());
    expect(admin(b, 'hideAnswer', { id, hidden: true })).toEqual({ ok: true });
    expect(admin(b, 'answers').answers[0].hidden).toBe(true);
    expect(admin(b, 'hideAnswer', { id, hidden: false })).toEqual({ ok: true });
    expect(admin(b, 'answers').answers[0].hidden).toBe(false);
    expect(admin(b, 'hideAnswer', { id: 'нет-такого', hidden: true }).error).toBe('not_found');
    expect(admin(b, 'hideAnswer', { id, hidden: 'да' }).error).toBe('bad_request');
  });

  test('имя с HTML хранится как есть — экранирует страница', () => {
    const b = withTask();
    b.post(letter({ name: '<img src=x onerror=alert(1)>' }));
    expect(admin(b, 'answers').answers[0].name).toBe('<img src=x onerror=alert(1)>');
  });
});

test('на день, открытый вручную, письмо принимается', () => {
  const b = setupBackend();
  b.post({ action: 'saveDay', pin: PIN, date: '2026-12-18', title: 'Пятница', emoji: '', text: '', taskOn: true, taskText: 'Пришлите ID' });
  expect(b.post(letter({ date: '2026-12-18' }))).toEqual({ ok: false, error: 'task_closed' });
  b.post({ action: 'setManualOpen', pin: PIN, date: '2026-12-18', open: true });
  expect(b.post(letter({ date: '2026-12-18' })).ok).toBe(true);
});
