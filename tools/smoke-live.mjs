// Дымовая проверка настоящего сервера после развёртывания: node tools/smoke-live.mjs <адрес …/exec>
// Только чтение: GET календаря и один POST входа с заведомо неверным PIN (блокировки входа у сервера нет).
import { pathToFileURL } from 'node:url';

const DAYS = ['2026-12-14', '2026-12-15', '2026-12-16', '2026-12-17', '2026-12-18', '2026-12-21', '2026-12-22', '2026-12-23', '2026-12-24', '2026-12-25', '2026-12-28', '2026-12-29'];
const OPEN_KEYS = ['date', 'state', 'title', 'emoji', 'image', 'text', 'task'];
const SLOW_MS = 5_000;

/** Возвращает `{ failures, warnings, info }`; `fetchFn` подменяется в тестах. */
export async function smoke(url, { fetchFn = fetch } = {}) {
  const failures = [];
  const warnings = [];
  const info = [];
  const timed = async (label, request) => {
    const started = performance.now();
    const res = await request();
    const text = await res.text();
    const ms = Math.round(performance.now() - started);
    info.push(`${label}: HTTP ${res.status}, ${ms} мс, ${(text.length / 1024).toFixed(1)} КБ`);
    if (ms > SLOW_MS) warnings.push(`${label}: дольше ${SLOW_MS / 1000} с (Apps Script просыпался?)`);
    try {
      return { res, json: JSON.parse(text) };
    } catch {
      failures.push(`${label}: ответ не JSON (начало: ${JSON.stringify(text.slice(0, 80))})`);
      return { res, json: null };
    }
  };

  try {
    const sep = url.includes('?') ? '&' : '?';
    const cal = await timed('GET календарь', () => fetchFn(`${url}${sep}action=calendar`));
    const c = cal.json;
    if (c) {
      if (c.ok !== true) failures.push(`GET календарь: ok = ${c.ok}, error = ${c.error}`);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(c.today ?? '')) failures.push(`GET календарь: странное today = ${c.today}`);
      const days = Array.isArray(c.days) ? c.days : [];
      if (days.length !== 12 || days.some((d, i) => d.date !== DAYS[i])) failures.push(`GET календарь: ожидалось 12 дней 14–29 декабря по порядку, пришло ${days.length}`);
      let open = 0;
      for (const d of days) {
        const keys = Object.keys(d);
        if (d.state === 'locked') {
          const extra = keys.filter((k) => k !== 'date' && k !== 'state');
          if (extra.length) failures.push(`закрытый день ${d.date} отдаёт лишнее: ${extra.join(', ')}`);
        } else if (d.state === 'open') {
          open++;
          const extra = keys.filter((k) => !OPEN_KEYS.includes(k));
          if (extra.length) failures.push(`открытый день ${d.date} отдаёт лишнее: ${extra.join(', ')}`);
          if (d.date > c.today) warnings.push(`день ${d.date} открыт раньше срока (сегодня ${c.today}): так бывает, если координатор открыл его вручную`);
        } else {
          failures.push(`день ${d.date}: неизвестное состояние ${d.state}`);
        }
      }
      info.push(`сегодня по серверу ${c.today}, открыто окон ${open}`);
      const cors = cal.res.headers?.get?.('access-control-allow-origin');
      if (!cors) warnings.push('нет Access-Control-Allow-Origin: у Apps Script это нормально после редиректа, решает проверка в браузере');
    }

    const login = await timed('POST вход с неверным PIN', () => fetchFn(url, {
      method: 'POST',
      headers: { 'content-type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ action: 'login', pin: '0' }),
    }));
    if (login.json && !(login.json.ok === false && login.json.error === 'invalid_pin')) {
      failures.push(`POST вход: ожидалось invalid_pin, пришло ${JSON.stringify(login.json).slice(0, 120)}`);
    }

    // Новая версия знает ручное открытие и без PIN отвечает invalid_pin; старая не знает действия — bad_request.
    const manual = await timed('POST ручное открытие с неверным PIN', () => fetchFn(url, {
      method: 'POST',
      headers: { 'content-type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ action: 'setManualOpen', pin: '0', date: DAYS[DAYS.length - 1], open: true }),
    }));
    if (manual.json && !(manual.json.ok === false && manual.json.error === 'invalid_pin')) {
      failures.push(`ручное открытие: ожидалось invalid_pin, пришло ${JSON.stringify(manual.json).slice(0, 120)} — на сервере старая версия Code.gs?`);
    }
  } catch (e) {
    failures.push(`сеть: ${e.message}`);
  }
  return { failures, warnings, info };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const url = process.argv[2];
  if (!url || !/^https?:\/\//.test(url)) {
    console.error('Использование: node tools/smoke-live.mjs <адрес …/exec>');
    process.exit(2);
  }
  const { failures, warnings, info } = await smoke(url);
  for (const line of info) console.log(line);
  for (const line of warnings) console.warn(`ВНИМАНИЕ: ${line}`);
  if (failures.length) {
    console.error(`FAIL (${failures.length}):\n- ${failures.join('\n- ')}`);
    process.exit(1);
  }
  console.log('OK: календарь из 12 дней, закрытые дни без содержимого, чужой PIN не пускает');
}
