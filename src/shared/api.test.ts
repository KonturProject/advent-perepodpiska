import { describe, test, expect } from 'vitest';
import { createApi, resolveBackend, ApiError } from './api';
import { setupBackend, TEST_ADMIN_PIN } from '../../apps-script/test/gas-harness.mjs';

/** fetch, который вместо сети гоняет настоящий Code.gs на имитации Google. */
function harnessFetch(b = setupBackend()) {
  const calls: { method: string; contentType: string | null }[] = [];
  const fetchFn = async (url: string, init: RequestInit = {}) => {
    const u = new URL(url);
    const method = init.method ?? 'GET';
    calls.push({ method, contentType: new Headers(init.headers).get('content-type') });
    const result = method === 'GET' ? b.get(Object.fromEntries(u.searchParams)) : b.postRaw(String(init.body));
    return new Response(JSON.stringify(result), { status: 200 });
  };
  return { b, calls, fetchFn: fetchFn as typeof fetch };
}

const URL_ = 'https://script.example/exec';

describe('api поверх настоящего сервера', () => {
  test('календарь: 12 дней, сегодня по серверу', async () => {
    const { fetchFn } = harnessFetch();
    const cal = await createApi({ url: () => URL_, fetchFn }).calendar();
    expect(cal.days).toHaveLength(12);
    expect(cal.today).toBe('2026-12-16');
  });

  test('сохранение дня и картинки, затем публичное чтение', async () => {
    const { fetchFn, calls } = harnessFetch();
    const api = createApi({ url: () => URL_, fetchFn });
    const day = await api.saveDay(TEST_ADMIN_PIN, { date: '2026-12-14', title: 'Пятница', emoji: '🍪', text: '', taskOn: false, taskText: '' });
    expect(day.open).toBe(true);
    const withImage = await api.setDayImage(TEST_ADMIN_PIN, '2026-12-14', 'data:image/webp;base64,AAAA');
    expect(withImage.image).not.toBeNull();
    expect(await api.image('2026-12-14')).toBe('data:image/webp;base64,AAAA');
    const post = calls.find((c) => c.method === 'POST');
    expect(post?.contentType).toBe('text/plain;charset=utf-8');
  });

  test('ручное открытие: будущий день открывается у всех и закрывается обратно', async () => {
    const { fetchFn } = harnessFetch();
    const api = createApi({ url: () => URL_, fetchFn });
    await api.saveDay(TEST_ADMIN_PIN, { date: '2026-12-17', title: 'Четверг', emoji: '', text: '', taskOn: false, taskText: '' });
    const opened = await api.setManualOpen(TEST_ADMIN_PIN, '2026-12-17', true);
    expect(opened).toMatchObject({ date: '2026-12-17', manualOpen: true, open: true });
    expect((await api.calendar()).days[3]).toMatchObject({ date: '2026-12-17', state: 'open' });
    expect(await api.setManualOpen(TEST_ADMIN_PIN, '2026-12-17', false)).toMatchObject({ manualOpen: false, open: false });
  });

  test('неверный PIN — ApiError invalid_pin', async () => {
    const { fetchFn } = harnessFetch();
    const err = await createApi({ url: () => URL_, fetchFn }).login('0000').catch((e) => e);
    expect(err).toBeInstanceOf(ApiError);
    expect(err.code).toBe('invalid_pin');
  });

  test('закрытый день — ApiError locked', async () => {
    const { fetchFn } = harnessFetch();
    const err = await createApi({ url: () => URL_, fetchFn }).image('2026-12-29').catch((e) => e);
    expect(err.code).toBe('locked');
  });
});

describe('сбои доставки', () => {
  const code = (p: Promise<unknown>) => p.then(() => 'ok', (e: ApiError) => e.code);

  test('fetch отклонён — network', async () => {
    const fetchFn = (async () => { throw new TypeError('Failed to fetch'); }) as typeof fetch;
    expect(await code(createApi({ url: () => URL_, fetchFn }).calendar())).toBe('network');
  });

  test('HTTP 500 — network', async () => {
    const fetchFn = (async () => new Response('oops', { status: 500 })) as typeof fetch;
    expect(await code(createApi({ url: () => URL_, fetchFn }).calendar())).toBe('network');
  });

  test('не JSON — network', async () => {
    const fetchFn = (async () => new Response('<html>Google login</html>', { status: 200 })) as typeof fetch;
    expect(await code(createApi({ url: () => URL_, fetchFn }).calendar())).toBe('network');
  });

  test('сервер молчит — network по таймауту', async () => {
    const fetchFn = (() => new Promise<Response>(() => {})) as typeof fetch;
    expect(await code(createApi({ url: () => URL_, fetchFn, timeoutMs: 50 }).calendar())).toBe('network');
  });

  test('адрес сервера не задан — network без запроса', async () => {
    let called = false;
    const fetchFn = (async () => { called = true; return new Response('{}'); }) as typeof fetch;
    expect(await code(createApi({ url: () => '', fetchFn }).calendar())).toBe('network');
    expect(called).toBe(false);
  });

  test('неизвестная ошибка сервера — server_error', async () => {
    const fetchFn = (async () => new Response(JSON.stringify({ ok: false, error: 'boom' }))) as typeof fetch;
    expect(await code(createApi({ url: () => URL_, fetchFn }).calendar())).toBe('server_error');
  });
});

describe('адрес сервера', () => {
  test('?backend= работает только в разработке или на своём компьютере', () => {
    expect(resolveBackend('?backend=http://x/exec', { dev: false, baked: 'B' })).toBe('B');
    expect(resolveBackend('?backend=http://x/exec', { dev: true, baked: 'B' })).toBe('http://x/exec');
    expect(resolveBackend('?backend=http://x/exec', { dev: false, baked: 'B', hostname: '127.0.0.1' })).toBe('http://x/exec');
    expect(resolveBackend('', { dev: true, baked: 'B' })).toBe('B');
  });
});
