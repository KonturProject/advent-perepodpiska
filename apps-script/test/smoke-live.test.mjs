import { test, expect } from 'vitest';
import { smoke } from '../../tools/smoke-live.mjs';
import { setupBackend, TEST_ADMIN_PIN } from './gas-harness.mjs';

/** fetch поверх настоящего Code.gs на имитации Google; `tamper` портит ответ, чтобы проверить, что smoke это ловит. */
function harnessFetch(b, tamper = (x) => x) {
  return async (url, init = {}) => {
    const u = new URL(url);
    const method = init.method ?? 'GET';
    const result = method === 'GET' ? b.get(Object.fromEntries(u.searchParams)) : b.postRaw(String(init.body));
    return new Response(JSON.stringify(tamper(result, method, String(init.body ?? ''))), { status: 200, headers: { 'access-control-allow-origin': '*' } });
  };
}

const URL_ = 'https://script.example/exec';

test('настоящий сервер проходит проверку', async () => {
  const b = setupBackend();
  b.post({ action: 'saveDay', pin: TEST_ADMIN_PIN, date: '2026-12-14', title: 'Пятница', emoji: '🍪', text: 'т', taskOn: true, taskText: 'фото' });
  const r = await smoke(URL_, { fetchFn: harnessFetch(b) });
  expect(r.failures).toEqual([]);
});

test('закрытый день с лишним полем — провал', async () => {
  const b = setupBackend();
  const leak = (res, method) => (method === 'GET' ? { ...res, days: res.days.map((d) => (d.state === 'locked' ? { ...d, title: 'секрет' } : d)) } : res);
  const r = await smoke(URL_, { fetchFn: harnessFetch(b, leak) });
  expect(r.failures.join('\n')).toMatch(/закрытый день 2026-12-\d\d отдаёт лишнее: title/);
});

test('сервер пускает с чужим PIN — провал', async () => {
  const b = setupBackend();
  const open = (res, method) => (method === 'POST' ? { ok: true } : res);
  const r = await smoke(URL_, { fetchFn: harnessFetch(b, open) });
  expect(r.failures.join('\n')).toMatch(/invalid_pin/);
});

test('не 12 дней — провал', async () => {
  const b = setupBackend();
  const cut = (res, method) => (method === 'GET' ? { ...res, days: res.days.slice(1) } : res);
  const r = await smoke(URL_, { fetchFn: harnessFetch(b, cut) });
  expect(r.failures.join('\n')).toMatch(/12 дней/);
});

test('день, открытый вручную раньше срока, — не провал, а предупреждение', async () => {
  const b = setupBackend();
  b.post({ action: 'saveDay', pin: TEST_ADMIN_PIN, date: '2026-12-17', title: 'Четверг', emoji: '', text: '', taskOn: false, taskText: '' });
  b.post({ action: 'setManualOpen', pin: TEST_ADMIN_PIN, date: '2026-12-17', open: true });
  const r = await smoke(URL_, { fetchFn: harnessFetch(b) });
  expect(r.failures).toEqual([]);
  expect(r.warnings.join('\n')).toMatch(/2026-12-17 открыт раньше срока/);
});

test('сервер без ручного открытия (старая версия) — провал', async () => {
  const b = setupBackend();
  const old = (res, method, body) => (method === 'POST' && body.includes('setManualOpen') ? { ok: false, error: 'bad_request' } : res);
  const r = await smoke(URL_, { fetchFn: harnessFetch(b, old) });
  expect(r.failures.join('\n')).toMatch(/ручное открытие/);
});
