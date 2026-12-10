// ТОЛЬКО МОК: локальный сервер календаря для разработки. Выполняет настоящий apps-script/Code.gs поверх подделок
// сервисов Google и кладёт в него вымышленные праздники. Админ-PIN здесь 1234 — он известен и описан здесь,
// в боевом развёртывании PIN вписывает владелец.
// Запуск: npm run mock  → http://127.0.0.1:8788/exec
// Переменные: MOCK_TODAY=2026-12-16 (какой день «сегодня», часы идут от 10:00 МСК), MOCK_LATENCY_MS=0, PORT=8788.
import http from 'node:http';
import { pathToFileURL } from 'node:url';
import { setupBackend } from '../apps-script/test/gas-harness.mjs';

export const MOCK_ADMIN_PIN = '1234';

/** Вымышленные праздники первой недели; у 15 и 16 декабря есть задания. */
export const DEMO_DAYS = [
  { date: '2026-12-14', title: 'Мандариновый понедельник', emoji: '🍊', text: 'Неделя начинается с запаха Нового года!\n\nКаждый, кто сегодня закроет **переподписку**, получает мандарин от руководителя.', taskOn: false, taskText: '' },
  { date: '2026-12-15', title: 'Вторник тёплых слов', emoji: '💌', text: 'Сегодня говорим спасибо коллегам.\nПодробности — у руководителя группы.', taskOn: true, taskText: 'Пришлите фото открытки, которую подписала ваша группа' },
  { date: '2026-12-16', title: 'Среда рекордных звонков', emoji: '📞', text: 'Ставим рекорд направления! Лучшие звонки дня разберём на планёрке.\n\nПравила: https://example.com/pravila', taskOn: true, taskText: 'Пришлите ID самого крутого звонка дня' },
  { date: '2026-12-17', title: 'Четверг в свитерах', emoji: '🧶', text: 'Приходим в самых новогодних свитерах.', taskOn: true, taskText: 'Фото группы в свитерах' },
  { date: '2026-12-18', title: 'Вкусная пятница', emoji: '🍪', text: 'Несём печенье и пироги!', taskOn: false, taskText: '' },
];

function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    req.on('data', (c) => chunks.push(c));
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}

/** Поднимает мок на 127.0.0.1 (`port: 0` — свободный). Возвращает адрес `/exec`, сам сервер на имитации и `close()`. */
export async function startMockBackend({ port = 8788, today = '2026-12-16', latencyMs = 0, days = DEMO_DAYS } = {}) {
  const backend = setupBackend({ adminPin: MOCK_ADMIN_PIN, startAt: Date.parse(`${today}T10:00:00+03:00`), realClock: true });
  for (const d of days) {
    const r = backend.post({ action: 'saveDay', pin: MOCK_ADMIN_PIN, ...d });
    if (!r.ok) throw new Error(`Мок: не удалось сохранить ${d.date}: ${r.error}`);
  }
  const server = http.createServer(async (req, res) => {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Headers', 'content-type');
    const url = new URL(req.url, 'http://localhost');
    if (req.method === 'OPTIONS') return void res.writeHead(204).end();
    if (url.pathname !== '/exec' || (req.method !== 'GET' && req.method !== 'POST')) return void res.writeHead(404).end();
    const body = req.method === 'POST' ? await readBody(req) : '';
    if (latencyMs > 0) await new Promise((r) => setTimeout(r, latencyMs));
    const result = req.method === 'GET' ? backend.get(Object.fromEntries(url.searchParams)) : backend.postRaw(body);
    res.writeHead(200, { 'content-type': 'application/json; charset=utf-8' }).end(JSON.stringify(result));
  });
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(port, '127.0.0.1', resolve);
  });
  return {
    url: `http://127.0.0.1:${server.address().port}/exec`,
    backend,
    close: () => new Promise((resolve) => server.close(resolve)),
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const today = process.env.MOCK_TODAY ?? '2026-12-16';
  const mock = await startMockBackend({ port: Number(process.env.PORT ?? 8788), today, latencyMs: Number(process.env.MOCK_LATENCY_MS ?? 0) });
  console.log(`Мок (ТОЛЬКО МОК, сегодня ${today}, админ-PIN ${MOCK_ADMIN_PIN}): ${mock.url}`);
  console.log(`Календарь: http://127.0.0.1:5173/?backend=${mock.url}`);
  console.log(`Админка:   http://127.0.0.1:5173/admin.html?backend=${mock.url}`);
}
