# «Новогодний движ в переподписке» — план работ

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Адвент-календарь «Дом переподписки»: терем с 12 окнами-ставнями, снеговик, почтовый ящик для заданий, админка координатора. Сайт на GitHub Pages, сервер на Apps Script.

**Architecture:**
- **Страница** — обычный DOM: слои WebP-картинок от Codex в сцене 1536×1024, вписанной в окно. Анимации только `transform`/`opacity`.
- **Сервер** — один `Code.gs`. «Сегодня» считает он по Москве и не отдаёт содержимое закрытых дней. Дни и ответы хранятся в Google Таблице, картинки и фото — в папке на Диске владельца.
- **Тесты сервера** гоняют настоящий `Code.gs` в Node поверх имитации Google — схема из «Новогодней площади».

**Tech Stack:** TypeScript 7, Vite 8, Vitest 5, без фреймворка; шрифты из `@fontsource`; Python 3 + Pillow + numpy для упаковки картинок; Apps Script V8; GitHub Actions → Pages.

**Spec:** `docs/superpowers/specs/2026-12-10-advent-calendar-design.md`

## Global Constraints

- Дни окошек: `2026-12-14`…`18`, `2026-12-21`…`25`, `2026-12-28`, `2026-12-29` — ровно 12. Часовой пояс `Europe/Moscow`. День открывается в 00:00 МСК.
- Окно доступно, только если `date <= today` (МСК, по серверу) **и** у дня заполнено название. Часы компьютера пользователя ничего не открывают.
- Для закрытого дня сервер отдаёт только `{date, state:'locked'}`: ни название, ни эмодзи, ни картинку, ни текст, ни задание.
- PIN админки — свойство `ADMIN_PIN` Apps Script, сравнение как есть. Хешей, блокировок и смены PIN нет.
- Филиалы — ровно `'Калуга'` и `'Нижний Новгород'`.
- На картинках нет текста. Заголовок «Новогодний движ / в переподписке», табличку «‹ переподписка ›», номера дней и подписи недель рисует код.
- Анимации — только `transform` и `opacity`. Не больше одного `requestAnimationFrame` на странице, на скрытой вкладке он на паузе. При `prefers-reduced-motion: reduce` движение сведено к минимуму.
- Картинки сцены — WebP, всего не больше ~3 МБ.
- Публичный репозиторий: в git нет текстов дней, ответов, PIN, имён, фото и адреса `/exec`. Адрес передаётся через переменную репозитория `BACKEND_URL`.
- Интерфейс по-русски, идентификаторы по-английски.
- Пуш, создание репозитория, выкладка `Code.gs` и запись в живую таблицу — только после «да» владельца. PIN вводит только человек.
- Каждая картинка Codex идёт в сцену только после «нравится» владельца.

## Review Focus

1. **Сервер молчит или отвечает медленно** (холодный старт Apps Script, нет сети). Сцена всё равно красивая, все ставни закрыты, внизу тихая строка «Календарь просыпается…», через 5 с повтор. По часам компьютера ничего не открывается. → тест в Task 6, проверка в Task 9.
2. **Чужой текст со скриптом или HTML** в названии, тексте дня, имени или ответе. На странице и в админке он выводится как текст. → тесты `markup` в Task 10, `textContent` в Task 11 и Task 13.
3. **Огромное или неподдерживаемое фото с телефона** (HEIC, 12 Мп). Фото сжимается. Если браузер не может его прочесть — понятная ошибка «Это фото не открылось — пришлите JPG или PNG», и отправка всего письма не срывается. → тест `compressImage` в Task 12, проверка сервером `too_large` в Task 5.
4. **Двойное нажатие «Отправить» или медленная сеть.** Кнопка неактивна, пока письмо уходит, повторного письма нет. → тест в Task 12.
5. **Координатор стирает название у дня, который уже открыт.** Окошко не должно молча закрыться у всех: сервер отвечает `title_required`, админка объясняет почему. → тест в Task 3.

---

## Карта файлов

| Файл | Отвечает за |
|---|---|
| `package.json`, `tsconfig.json`, `vite.config.ts`, `.gitignore`, `CLAUDE.md`, `CREDITS.md` | проект, сборка (`index.html` + `admin.html`), правила |
| `src/shared/days.ts` | 12 дат, недели, подписи, правило доступности |
| `src/shared/types.ts` | общие типы ответов сервера |
| `src/shared/api.ts` | все запросы к серверу, `ApiError`, `resolveBackend` |
| `src/shared/markup.ts` | безопасная простая разметка текста дня |
| `src/shared/image.ts` | сжатие картинок в браузере |
| `src/scene/geometry.json` | координаты окон и деталей в сцене (пишет `tools/pack.py`) |
| `src/scene/scene.ts` | слои сцены, вписывание в окно, снег, дым, дыхание снеговика |
| `src/scene/windows.ts` | окна: состояния, подёргивание, открытие, картинка дня |
| `src/scene/seen.ts` | что открыто в этом браузере |
| `src/scene/card.ts` | карточка дня |
| `src/scene/mailbox.ts` | маркер ящика, форма ответа |
| `src/main.ts`, `src/styles/scene.css`, `index.html` | страница календаря |
| `src/admin/*.ts`, `src/styles/admin.css`, `admin.html` | админка: вход, дни, предпросмотр, ответы |
| `apps-script/Code.gs`, `appsscript.json`, `README.md` | сервер и его развёртывание |
| `apps-script/test/gas-harness.mjs`, `apps-script/test/*.test.mjs` | имитация Google и тесты сервера |
| `tools/mock-backend.mjs` | локальный сервер с вымышленными днями |
| `tools/pack.py`, `tools/test_pack.py` | упаковка картинок Codex → `public/assets`, `geometry.json` |
| `tools/agent-bridge/bridge.py` | мост к Codex (уже есть) |
| `.github/workflows/pages.yml`, `docs/deploy.md` | выпуск |

---

### Task 1: Каркас проекта

**Files:**
- Create: `package.json`, `tsconfig.json`, `vite.config.ts`, `.gitignore`, `CLAUDE.md`, `CREDITS.md`, `index.html`, `admin.html`, `src/main.ts`, `src/admin/main.ts`, `src/shared/smoke.test.ts`

**Interfaces:**
- Produces: `npm run dev | build | test | mock`. Сборка выдаёт `dist/index.html` и `dist/admin.html`. Алиас `@` → `src`.

- [ ] **Step 1:** `git init`, ветка `main`. В `.gitignore`: `node_modules/`, `dist/`, `work/`, `.superpowers/`, `refs/*.png` кроме `refs/keyart-terem.png`, `*.log`.
- [ ] **Step 2:** `package.json` по образцу `sales-new-year`:
  - зависимости разработки: `typescript`, `vite`, `vitest`, `@types/node`, `jsdom`;
  - зависимости: `@fontsource/ruslan-display` (заголовок), `@fontsource/marck-script` («в переподписке»), `@fontsource-variable/nunito` (текст);
  - скрипты: `dev` (`vite --host 127.0.0.1`), `build` (`tsc --noEmit && vite build`), `test` (`vitest run`), `mock` (`node tools/mock-backend.mjs`).

  Если какого-то пакета шрифта нет в npm, взять ближайший кириллический из `@fontsource` и записать замену в `CLAUDE.md`.
- [ ] **Step 3:** `vite.config.ts`:
  - `base: './'`;
  - входы `index.html` и `admin.html`;
  - `test.include: ['src/**/*.test.ts', 'apps-script/test/**/*.test.mjs']`;
  - `test.environment: 'node'`; DOM-тесты включают jsdom комментарием `// @vitest-environment jsdom`.
- [ ] **Step 4:** Написать `src/shared/smoke.test.ts` с проверкой `expect(1 + 1).toBe(2)`, затем `npm install && npm test`. Ожидается: 1 passed. Ещё `npm run build` → появляются `dist/index.html` и `dist/admin.html`.
- [ ] **Step 5:** `CLAUDE.md` (до 30 строк):
  - что за проект;
  - где спека и план;
  - правила из Global Constraints;
  - команды.

  `CREDITS.md`: графика — Codex image_gen по заданиям проекта (10.12.2026); шрифты — SIL OFL.
- [ ] **Step 6:** Коммит `chore: каркас проекта`. Коммиты — локально по задачам (одобрены вместе с планом), пуш — только по «да».

### Task 2: Правила дат

**Files:**
- Create: `src/shared/days.ts`, `src/shared/days.test.ts`, `src/shared/types.ts`

**Interfaces:**
- Produces:
  - `DAYS: readonly string[]` — 12 дат `YYYY-MM-DD` по порядку.
  - `WEEKS: readonly (readonly string[])[]` — `[[14…18], [21…25], [28, 29]]`.
  - `FIRST_DAY = '2026-12-14'`.
  - `weekdayShort(date: string): string` — `'пн'`…`'вс'`.
  - `dayLabel(date: string): string` — `'14 декабря'`.
  - `weekLabel(i: 0|1|2): string` — `'14–18 декабря'`, `'21–25 декабря'`, `'28–29 декабря'`.
  - `isAvailable(date: string, today: string, filled: boolean): boolean`.
- Produces (`types.ts`):
  ```ts
  export type Branch = 'Калуга' | 'Нижний Новгород';
  export const BRANCHES: readonly Branch[];
  export type LockedDay = { date: string; state: 'locked' };
  export type OpenDay = { date: string; state: 'open'; title: string; emoji: string; image: string | null; text: string; task: string | null };
  export type PublicDay = LockedDay | OpenDay;
  export type Calendar = { today: string; now: string; days: PublicDay[] };
  export type DayInput = { date: string; title: string; emoji: string; text: string; taskOn: boolean; taskText: string };
  export type AdminDay = DayInput & { image: string | null; updatedAt: string; open: boolean };
  export type Photo = { full: string; thumb: string };
  export type Submission = { date: string; name: string; branch: Branch; group: string; text: string; photos: Photo[] };
  export type Answer = { id: string; at: string; date: string; name: string; branch: Branch; group: string; text: string; thumbs: string[]; photoIds: string[]; hidden: boolean };
  ```
  Поле `image` хранит метку версии картинки (момент загрузки) или `null`, если картинки нет.

- [ ] **Step 1: Тесты** `days.test.ts`:
  - `DAYS` — 12 дат, все будние. Первая `2026-12-14`, последняя `2026-12-29`. `WEEKS.flat()` совпадает с `DAYS`.
  - `weekdayShort('2026-12-14') === 'пн'`, `weekdayShort('2026-12-29') === 'вт'`, `dayLabel('2026-12-29') === '29 декабря'`, `weekLabel(2) === '28–29 декабря'`.
  - `isAvailable('2026-12-16', '2026-12-16', true) === true`.
  - `isAvailable('2026-12-17', '2026-12-16', true) === false`.
  - `isAvailable('2026-12-14', '2026-12-16', false) === false` — незаполненный день закрыт.
  - `isAvailable('2026-12-29', '2027-01-10', true) === true` — после конца открыты все.
- [ ] **Step 2:** `npx vitest run src/shared/days.test.ts` → FAIL (нет модуля).
- [ ] **Step 3:** Реализовать `days.ts` и `types.ts`. Даты сравниваются строками.
- [ ] **Step 4:** Тест → PASS.
- [ ] **Step 5:** Коммит `feat: правила дат календаря`.

### Task 3: Сервер — календарь и дни

**Files:**
- Create: `apps-script/Code.gs`, `apps-script/appsscript.json`, `apps-script/test/gas-harness.mjs`, `apps-script/test/days.test.mjs`

**Interfaces:**
- Consumes: значения дат из Task 2. Сервер держит свою копию и сверяет её тестом.
- Produces (HTTP):
  - `GET ?action=calendar` → `{ok:true, today, now, days: PublicDay[]}`.
  - `POST {action:'login', pin}` → `{ok:true}` | `{ok:false, error:'invalid_pin'}`.
  - `POST {action:'adminDays', pin}` → `{ok:true, today, days: AdminDay[]}`.
  - `POST {action:'saveDay', pin, ...DayInput}` → `{ok:true, day: AdminDay}`. Ошибки: `bad_request`, `title_required`.
  - Неизвестное действие или мусор в теле → `{ok:false, error:'bad_request'}`. Исключение → `server_error`.
  - Функции редактора: `setup()` (листы «Days» и «Answers», 12 строк дней, папка на Диске → свойство `FOLDER_ID`), `calendarDays_()` (копия `DAYS`).
- Produces (harness): `loadBackend({ startAt = Date.parse('2026-12-16T10:00:00+03:00'), realClock = false, adminPin = '123456' })` → `{ get(params), post(body), postRaw(text), run(name, ...args), advance(ms), now(), props, sheet(name), drive }`. `adminPin: null` не задаёт свойство.

**Решения:**
- Лист «Days»: столбцы `date, title, emoji, imageId, imageVersion, text, taskOn, taskText, updatedAt`. Лист «Answers»: `id, at, date, name, branch, group, text, photoIds, thumb1, thumb2, thumb3, hidden`. Все ячейки текстовые (`'@'`), как в `sales-new-year`.
- Лимиты:

  | Поле | Предел |
  |---|---|
  | `title` | 80 |
  | `emoji` | 16 |
  | `text` | 4000 |
  | `taskText` | 1000 |

  Строки обрезаются по краям (trim), больше предела → `bad_request`.
- `appsscript.json`: `timeZone: "Europe/Moscow"`, `webapp: {access: "ANYONE_ANONYMOUS", executeAs: "USER_DEPLOYING"}`, `runtimeVersion: "V8"`.
- Харнесс копируется из `Happy New Year/apps-script/test/gas-harness.mjs` и упрощается:
  - убрать хеши, CacheService оставить;
  - добавить `DriveApp` (фейковые папки и файлы в памяти, `getFolderById`, `createFolder`, `createFile(blob)`, `getFileById`, `setTrashed`);
  - добавить `Utilities.newBlob` / `base64Decode` / `base64Encode`.

  `ADMIN_PIN` в тестах — `'123456'`.

- [ ] **Step 1: Тесты** `days.test.mjs`. «Сегодня» — `2026-12-16 10:00 МСК`. Все названия вымышленные.
  - `calendarDays_()` совпадает с `DAYS` из `src/shared/days.ts` (импорт ts через vitest).
  - Пустой календарь после `setup` → 12 дней, все `{date, state:'locked'}`, у них ровно два ключа.
  - `saveDay` 14.12 с `title:'Вкусная пятница', emoji:'🍪', text:'…', taskOn:true, taskText:'Пришлите фото'`. После этого `calendar` даёт 14.12 `state:'open'` с этими полями и `task:'Пришлите фото'`.
  - `saveDay` 17.12 (будущий) → в `calendar` день 17.12 по-прежнему только `{date, state}`. Строки `'Вкусная'` нет нигде в `JSON.stringify(calendar)`.
  - После `advance` до `2026-12-17 00:00:01 МСК` день 17.12 открыт; в `2026-12-16 23:59:59` закрыт.
  - Открытый день с пустым `title` → `locked`.
  - `taskOn:false` → `task:null`.
  - `saveDay` с `title:''` для уже открытого дня → `{ok:false, error:'title_required'}`, название не изменилось. Для будущего дня пустое название разрешено.
  - Неверный PIN → `invalid_pin`. Отсутствие свойства `ADMIN_PIN` → `invalid_pin` для любого PIN.
  - `saveDay` с датой не из `DAYS`, `title` в 81 символ или `taskOn:'yes'` → `bad_request`.
  - `adminDays` отдаёт все 12 дней с содержимым и `open` для каждого.
  - `postRaw('не json')` → `bad_request`.
- [ ] **Step 2:** `npx vitest run apps-script/test/days.test.mjs` → FAIL.
- [ ] **Step 3:** Реализовать в `Code.gs`:
  - `doGet(e)` и `doPost(e)` → `jsonResponse_`;
  - `today_()` (`Utilities.formatDate(new Date(), 'Europe/Moscow', 'yyyy-MM-dd')`);
  - `isAvailable_(date, today, filled)`;
  - `readDays_()`, `publicDay_(row, today)`, `adminDay_(row, today)`;
  - `checkPin_(pin)`;
  - `saveDayAction_(body)` под `LockService`;
  - `setup()`.
- [ ] **Step 4:** Тесты → PASS.
- [ ] **Step 5:** Коммит `feat(server): дни календаря и админ-доступ`.

### Task 4: Сервер — картинки дня

**Files:**
- Modify: `apps-script/Code.gs`, `apps-script/test/gas-harness.mjs`
- Create: `apps-script/test/images.test.mjs`

**Interfaces:**
- Produces:
  - `POST {action:'setDayImage', pin, date, dataUrl: string|null}` → `{ok:true, day: AdminDay}`. `null` убирает картинку: файл в корзину.
  - `GET ?action=image&date=` → `{ok:true, dataUrl}` | `{ok:false, error:'locked'|'not_found'}`.
  - `POST {action:'adminImage', pin, date}` → `{ok:true, dataUrl}` для любого дня.

**Решения:**
- Допустимы `dataUrl` с типами `image/webp`, `image/jpeg`, `image/png`, длиной до 250 000 символов. Иначе — `too_large` или `bad_request`.
- Файл кладётся в папку `FOLDER_ID` с именем `day-<date>-<version>.<ext>`.
- `imageVersion` — `String(Date.now())`.
- Ответ `image` кэшируется в `CacheService` на 6 ч по ключу `img:<date>:<version>`, если он короче 100 000 символов.

- [ ] **Step 1: Тесты:**
  - загрузка → `calendar` у открытого дня даёт `image: <version>`, а `image&date=` возвращает тот же `dataUrl`;
  - у закрытого дня с картинкой `calendar` не содержит `image`, `image&date=` → `locked`, `adminImage` → `dataUrl`;
  - замена картинки кладёт старый файл в корзину и меняет `version`;
  - `null` → `image:null`, `image&date=` → `not_found`;
  - `dataUrl` длиной 250 001 → `too_large`;
  - `data:text/html;base64,…` → `bad_request`.
- [ ] **Step 2:** Тесты → FAIL. **Step 3:** Реализовать `setDayImageAction_`, `imageGet_`, `adminImageAction_`, `parseDataUrl_(s, maxLen)`. **Step 4:** Тесты → PASS.
- [ ] **Step 5:** Коммит `feat(server): картинки дня на Диске`.

### Task 5: Сервер — почтовый ящик

**Files:**
- Modify: `apps-script/Code.gs`
- Create: `apps-script/test/answers.test.mjs`

**Interfaces:**
- Produces:
  - `POST {action:'submit', ...Submission}` → `{ok:true, id}`. Ошибки: `bad_request`, `task_closed`, `too_large`.
  - `POST {action:'answers', pin}` → `{ok:true, answers: Answer[]}`, новые первыми.
  - `POST {action:'answerPhoto', pin, id: fileId}` → `{ok:true, dataUrl}` | `not_found`. Отдаёт только id, которые есть в листе «Answers».
  - `POST {action:'hideAnswer', pin, id, hidden: boolean}` → `{ok:true}`.

**Решения:**
- Обязательные поля:

  | Поле | Условие |
  |---|---|
  | `name` | 2–80 символов |
  | `branch` | из `BRANCHES` |
  | `group` | 1–40 символов |

- `text` — до 2000 символов. Должен быть `text` или хотя бы одно фото.
- `photos` — до 3 штук:
  - `full` — `image/jpeg`, до 1 500 000 символов;
  - `thumb` — `image/jpeg`, до 45 000 символов.
- Весь запрос — до 5 000 000 символов.
- День должен быть открыт, а задание включено, иначе `task_closed`.
- Полные фото лежат на Диске в подпапке `answers`, миниатюры — в ячейках `thumb1..3`.
- `id` — `Utilities.getUuid()`.

- [ ] **Step 1: Тесты:**
  - ответ на открытый день с заданием сохраняется; `answers` возвращает его с `thumbs` и `photoIds`;
  - `answerPhoto` отдаёт полное фото;
  - день без задания, закрытый день или день с выключенным заданием → `task_closed`;
  - пустые `text` и `photos` → `bad_request`;
  - 4 фото или `branch:'Москва'` → `bad_request`;
  - `full` длиннее предела → `too_large`;
  - `answerPhoto` с id файла картинки дня → `not_found`;
  - `hideAnswer` ставит `hidden:true`, ответ остаётся в списке;
  - имя `<img src=x onerror=alert(1)>` хранится и отдаётся как есть, строкой. Экранирует клиент.
- [ ] **Step 2:** FAIL. **Step 3:** Реализовать `submitAction_`, `answersAction_`, `answerPhotoAction_`, `hideAnswerAction_`. **Step 4:** PASS.
- [ ] **Step 5:** Коммит `feat(server): почтовый ящик и ответы`.

### Task 6: Клиент сервера и мок

**Files:**
- Create: `src/shared/api.ts`, `src/shared/api.test.ts`, `tools/mock-backend.mjs`

**Interfaces:**
- Consumes: HTTP-действия из Task 3–5, типы из Task 2.
- Produces:
  ```ts
  export type ApiErrorCode = 'network'|'invalid_pin'|'bad_request'|'locked'|'not_found'|'task_closed'|'too_large'|'title_required'|'server_error';
  export class ApiError extends Error { readonly code: ApiErrorCode }
  export function resolveBackend(search: string, o: { dev: boolean; baked: string }): string;
  export function createApi(o: { url: () => string; fetchFn?: typeof fetch; timeoutMs?: number }): Api;
  export type Api = {
    calendar(): Promise<Calendar>;
    image(date: string): Promise<string>;
    submit(s: Submission): Promise<{ id: string }>;
    login(pin: string): Promise<void>;
    adminDays(pin: string): Promise<{ today: string; days: AdminDay[] }>;
    saveDay(pin: string, d: DayInput): Promise<AdminDay>;
    setDayImage(pin: string, date: string, dataUrl: string | null): Promise<AdminDay>;
    adminImage(pin: string, date: string): Promise<string>;
    answers(pin: string): Promise<Answer[]>;
    answerPhoto(pin: string, fileId: string): Promise<string>;
    hideAnswer(pin: string, id: string, hidden: boolean): Promise<void>;
  };
  export const api: Api; // createApi({ url: () => resolveBackend(location.search, { dev: import.meta.env.DEV, baked: import.meta.env.VITE_BACKEND_URL ?? '' }) })
  ```
- Produces (мок): `npm run mock` → `http://127.0.0.1:8788/exec`.
  - Внутри — `loadBackend` из харнесса, PIN `1234`.
  - Пять вымышленных дней с 14 по 18.12 с текстами и эмодзи, у 15.12 и 16.12 включены задания.
  - «Сегодня» берётся из переменной `MOCK_TODAY` (по умолчанию `2026-12-16`).
  - Задержка ответа — из `MOCK_LATENCY_MS`.

**Решения:**
- POST идёт с `Content-Type: text/plain;charset=utf-8`, без cookie.
- Таймаут: чтение 15 с, запись 60 с.
- `resolveBackend`: параметр `?backend=` разрешён только в dev или на `127.0.0.1`/`localhost`, иначе берётся вшитый адрес.

- [ ] **Step 1: Тесты** — `createApi` поверх `fetchFn`, который вызывает харнесс (`loadBackend`):
  - `calendar()` возвращает 12 дней;
  - `saveDay` с неверным PIN бросает `ApiError` с `code === 'invalid_pin'`;
  - `fetchFn`, который отклоняется (rejects), → `code === 'network'`;
  - ответ HTTP 500 → `network`;
  - зависший `fetchFn` при `timeoutMs: 50` → `network`;
  - `resolveBackend('?backend=http://x/exec', {dev:false, baked:'B'}) === 'B'`, а при `dev:true` возвращается `'http://x/exec'`.
- [ ] **Step 2:** FAIL. **Step 3:** Реализовать. **Step 4:** PASS. Запустить `npm run mock` — в консоли адрес; `curl "http://127.0.0.1:8788/exec?action=calendar"` отдаёт 12 дней, из них 3 открыты.
- [ ] **Step 5:** Коммит `feat: клиент сервера и мок`.

### Task 7: Картинки — приёмка, второй заход, упаковка

**Files:**
- Create: `work/agent-exchange/requests/{bg-001,interior-001,showcase-001,mailbox-001}.json`, `tools/pack.py`, `tools/test_pack.py`, `public/assets/*.webp`, `src/scene/geometry.json`
- Modify: `CREDITS.md`

**Interfaces:**
- Consumes: задания Codex `house-001`, `snowman-001`, `shutters-001` — готовы 10.12, ждут «нравится» владельца.
  - `house-001` Codex пометил `blocked`: проёмы не точно `#FF00FF`. Маска по порогу `R>200, G<80, B>200` их находит (~197 тыс. px), так что картинка годится. Файл: `workspace/assets/terem-candidate.png`.
  - У нижнего левого проёма и витрины своя высота — берём найденные прямоугольники как есть.
- Produces — `src/scene/geometry.json`:
  ```json
  { "scene": {"w":1536,"h":1024},
    "house": {"x":0,"y":0,"w":0,"h":0},
    "windows": [{"date":"2026-12-14","x":0,"y":0,"w":0,"h":0,"wide":false}],
    "sign": {"x":0,"y":0,"w":0,"h":0}, "chimney": {"x":0,"y":0},
    "snowman": {"x":0,"y":0,"w":0,"h":0}, "mailbox": {"x":0,"y":0,"w":0,"h":0} }
  ```
  Все координаты — в единицах сцены 1536×1024.
- Produces — ассеты в `public/assets/`:
  - `bg.webp`, `house.webp` (проёмы прозрачные);
  - `interior.webp`, `interior-wide.webp`;
  - `shutter-{red,green}-{l,r}.webp`, `shutter-wide-{l,r}.webp`;
  - `snowman.webp`;
  - `mailbox.webp`, `mailbox-flag.webp` (флажок отдельно, поворачивается кодом), `letter.webp`;
  - `smoke.webp` — если клуб из градиента выглядит бедно.

**Решения:**
- Проёмы фасада вырезаются по маджента-маске: пиксель считается маской, если `R>200, G<80, B>200`. Края маски расширяются на 1 px.
- Окна — 12 связных областей маски. Они сортируются по рядам (y), затем по x и сопоставляются с `DAYS`. Самая широкая область — `wide` (29.12).
- Если областей не 12, `pack.py` падает с понятной ошибкой.
- Положение дома в сцене задают константы `HOUSE_X/Y/W` в `pack.py`, подобранные по `refs/keyart-terem.png`.

- [ ] **Step 1:** Посмотреть результаты `house-001`, `snowman-001`, `shutters-001`.
  - Проверить: прозрачность, 12 проёмов ровной сеткой, надписи на снеговике («‹актион›», «переподписка», «это навсегда»).
  - Неудачу перезаказать новым id (`house-002`…) с конкретной правкой.
  - Показать владельцу во вкладке сравнения и получить «нравится» на каждую.
- [ ] **Step 2:** Заказать по стилю `refs/keyart-terem.png`, PNG RGBA, без текста:
  - `bg-001` — небо, ели, огоньки, снег; дома, снеговика и ящика нет; 1536×1024, непрозрачный;
  - `interior-001` — уютный тёплый интерьер окна с пустым центром, обычный и широкий вариант;
  - `showcase-001` — длинные ставни витрины, левая и правая, зелёные;
  - `mailbox-001` — ящик без флажка, флажок отдельно, письмо.

  Те же проверки и «нравится».
- [ ] **Step 3: Тесты** `tools/test_pack.py` (`python -m pytest tools/test_pack.py`):
  - синтетический фасад 400×300 с 11 маджента-прямоугольниками по сетке 5/5/1 и широким под колонками 2–5 → `find_windows` возвращает 12 прямоугольников в порядке `DAYS`, у последнего `wide=True`;
  - 11 областей → исключение `ValueError('ожидалось 12 проёмов, найдено 11')`;
  - `key_out_magenta` делает маску прозрачной (alpha 0), остальное не трогает.
- [ ] **Step 4:** FAIL → реализовать `find_windows(img) -> list[Rect]`, `key_out_magenta(img) -> Image`, `trim(img)`, `to_webp(img, path, max_w, quality=88)`, `main()`. Каталоги заданий берутся из `APPROVED` в начале файла. → PASS.
- [ ] **Step 5:** `python tools/pack.py`. Он печатает размеры и суммарный вес: ожидается ≤ 3 МБ. `geometry.json` содержит 12 окон.
- [ ] **Step 6:** В `CREDITS.md` — какие задания вошли. Коммит `feat: ассеты сцены и геометрия`.

### Task 8: Сцена

**Files:**
- Create: `src/scene/scene.ts`, `src/styles/scene.css`, `src/scene/scene.test.ts`
- Modify: `index.html`, `src/main.ts`

**Interfaces:**
- Consumes: `geometry.json`, ассеты Task 7, `WEEKS`/`weekLabel` из Task 2.
- Produces:
  ```ts
  export type SceneHandle = { root: HTMLElement; layer: HTMLElement; fit(): void; destroy(): void };
  export function mountScene(host: HTMLElement): SceneHandle;
  export function fitScale(vw: number, vh: number, w = 1536, h = 1024): { k: number; x: number; y: number };
  ```
  `layer` — элемент 1536×1024 в координатах сцены, в него Task 9 и 12 кладут окна и ящик.

**Решения:**
- Сцена — `div` 1536×1024 px с `transform: translate(x,y) scale(k)`.
- Поля вокруг: на `body` градиент цвета неба сверху и снега снизу.
- Порядок слоёв: фон → дым → дом → (окна — Task 9) → снеговик → ящик → падающий снег → текст.
- Текст кодом:
  - заголовок «НОВОГОДНИЙ ДВИЖ» шрифтом Ruslan Display;
  - строка «в переподписке» шрифтом Marck Script;
  - на табличке `sign` — «‹ переподписка ›»;
  - у правого края каждого этажа ленточка `weekLabel(i)`.
- **Падающий снег** — два слоя с плиткой снежинок (CSS-градиенты), медленный бесконечный `translateY`, разная скорость слоёв.
- **Дым** — 4 клуба от точки `chimney`, каждый 6–8 с: подъём, рост, растворение (`transform`/`opacity`), со сдвигом по фазе.
- **Дыхание снеговика** — `scaleY` 1 → 1.015 за 3.6 с; опора у ног (`transform-origin: 50% 100%`).
- При `prefers-reduced-motion` снег и дым стоят.
- Ящик (`mailbox.webp` по `geometry.mailbox`) стоит уже здесь. Пока Task 12 не готова (`MAILBOX_READY = false` в `main.ts`), клик показывает облачко «Скоро здесь можно будет отправлять задания».

- [ ] **Step 1: Тест** `fitScale`:
  - `fitScale(1536, 1024)` → `{k:1, x:0, y:0}`;
  - `fitScale(1920, 1080)` → `k = 1080/1024`, `x = (1920 - 1536*k)/2`, `y = 0`;
  - `fitScale(375, 812)` → `k = 375/1536`, `x = 0`.
- [ ] **Step 2:** FAIL → реализовать → PASS.
- [ ] **Step 3: Проверка в браузере** (`npm run dev`, встроенный браузер):
  - сцена целиком видна на 1920×1080, 1366×768 и телефоне 375×812;
  - дым плывёт, снег падает, снеговик дышит;
  - текст чёткий и не перекрывает трубу и табличку.

  Скриншот показать владельцу.
- [ ] **Step 4: Замер.** В DevTools Performance 10 с простоя: нет долгих задач, кадры ровные, без layout и paint на каждом кадре (только compositing).
- [ ] **Step 5:** Коммит `feat: сцена терема`.

### Task 9: Окна и ставни

**Files:**
- Create: `src/scene/windows.ts`, `src/scene/windows.test.ts`, `src/scene/seen.ts`, `src/scene/seen.test.ts`
- Modify: `src/styles/scene.css`, `src/main.ts`

**Interfaces:**
- Consumes: `SceneHandle.layer`, `geometry.windows`, `Calendar`/`PublicDay`, `api.calendar()`, `api.image(date)`.
- Produces:
  ```ts
  export type WindowView = 'locked' | 'ready' | 'seen';
  export function windowView(day: PublicDay, seen: ReadonlySet<string>): WindowView;
  export function shutterColor(index: number): 'red' | 'green'; // index в DAYS; 29.12 — 'green'
  export type WindowsHandle = { update(cal: Calendar): void; open(date: string): void };
  export function mountWindows(layer: HTMLElement, deps: { loadImage(date: string): Promise<string>; seen: SeenStore; onOpened(day: OpenDay): void }): WindowsHandle;
  export type SeenStore = { has(date: string): boolean; add(date: string): void; all(): Set<string> };
  export function createSeenStore(storage: Storage, key = 'advent.seen.v1'): SeenStore;
  ```

**Решения:**
- Окно — `<button class="win win--{view}">` с элементами `win__inside` (интерьер и `win__pic`), `win__shutter--l`, `win__shutter--r`.
- Номер дня — на обеих ставнях: каждая половина видна только на своей ставне, поэтому при открытии число «разъезжается».
- Цвета ставен: ряд 1 — К З К З К, ряд 2 — З К З К З, ряд 3 — К + широкое З. Формула `shutterColor(i) = (row + col) % 2 ? 'green' : 'red'`, а 29.12 всегда зелёное.
- **`locked`:**
  - `disabled`, `aria-label="14 декабря — откроется позже"`;
  - на hover и клик не реагирует;
  - без свечения и курсора-руки.
- **`ready`:**
  - тёплый свет в щели мерцает (`opacity` 0.6↔1, 3 с);
  - на `:hover` — подёргивание ставен: keyframes 1.2 с по кругу — `rotateY` 0 → −7° → 0 → −4° → 0 за первые 35 %, дальше пауза; правая ставня зеркально; `perspective: 700px` у окна;
  - клик → `.win--opening`: ставни поворачиваются до ±110° за 0.9 с `cubic-bezier(.2,.8,.2,1)`, `win__pic` всплывает (scale 0 → 1.12 → 1) с искрами;
  - через 900 мс — `markSeen`, `onOpened(day)`.
- **`seen`:** ставни распахнуты, в окне картинка дня; клик → `onOpened(day)` сразу.
- Если `day.image` есть — `loadImage(date)`, затем `<img>`. Иначе эмодзи 64 px. Пока картинка грузится, показывается эмодзи (если есть) или искорка.
- На сенсорном экране (`matchMedia('(hover: none)')`) подёргивание срабатывает один раз при появлении окна, касание открывает.
- **Нет связи с сервером** (`main.ts`): `calendar()` падает → все окна `locked`, внизу строка «Календарь просыпается…», повтор через 5 с, затем раз в 30 с. Даты не берутся из `Date.now()`.
- **До первого дня:** если `cal.today < FIRST_DAY`, под заголовком строка «Первое окошко откроется в понедельник, 14 декабря».
- **Смена дня:** календарь перечитывается раз в 5 минут и при возвращении на вкладку (`visibilitychange`). Так новое окно оживает без перезагрузки.

- [ ] **Step 1: Тесты:**
  - `windowView` даёт `locked` для `LockedDay`, `ready` для `OpenDay` не из `seen`, `seen` для `OpenDay` из `seen`;
  - `shutterColor(0) === 'red'`, `shutterColor(1) === 'green'`, `shutterColor(5) === 'green'`, `shutterColor(6) === 'red'`, `shutterColor(11) === 'green'`;
  - `createSeenStore` на поддельном `Storage`: `add` → `has`, а битый JSON в хранилище → пустой набор без исключения;
  - jsdom: `mountWindows(...).update(cal)` для календаря, где открыто только 14.12, даёт ровно одну кнопку без `disabled` (`data-date="2026-12-14"`).
- [ ] **Step 2:** FAIL → реализовать → PASS.
- [ ] **Step 3: Проверка в браузере** с моком (`MOCK_TODAY=2026-12-16 npm run mock`, страница `?backend=http://127.0.0.1:8788/exec`):
  - 14–16 подёргиваются на наведение, 17+ стоят;
  - клик открывает ставни и показывает картинку;
  - после перезагрузки 14.12 уже распахнуто;
  - при остановленном моке — все закрыты и строка «Календарь просыпается…»;
  - при `MOCK_TODAY=2026-12-10` всё закрыто, под заголовком строка «Первое окошко откроется в понедельник, 14 декабря».

  Видео или скриншоты показать владельцу.
- [ ] **Step 4:** Коммит `feat: окна и ставни`.

### Task 10: Карточка дня

**Files:**
- Create: `src/shared/markup.ts`, `src/shared/markup.test.ts`, `src/scene/card.ts`
- Modify: `src/styles/scene.css`, `src/main.ts`

**Interfaces:**
- Consumes: `OpenDay`, `dayLabel`, `weekdayShort`.
- Produces:
  ```ts
  export function renderMarkup(text: string): string; // безопасный HTML
  export function openCard(day: OpenDay, deps: { imageUrl: string | null; onTask(date: string): void }): void;
  ```

**Решения:**
- `renderMarkup` сначала экранирует `& < > " '`. Потом:
  - пустая строка → новый `<p>`;
  - одиночный перевод строки → `<br>`;
  - `**…**` → `<strong>`;
  - `https?://…` → `<a target="_blank" rel="noopener">`.
- Карточка — `<dialog>` в виде праздничного свитка (кремовая бумага, резная рамка CSS). В ней:
  - «Среда, 16 декабря»;
  - название крупно;
  - картинка или эмодзи;
  - текст;
  - блок задания с кнопкой «📮 Отправить через почтовый ящик» → `onTask(date)`.
- Закрытие: крестик, Esc, клик по подложке. Появление — scale 0.96→1 и opacity, 250 мс.

- [ ] **Step 1: Тесты** `renderMarkup`:
  - `'<script>alert(1)</script>'` → нет `<script`, есть `&lt;script&gt;`;
  - `'a\n\nb'` → `'<p>a</p><p>b</p>'`;
  - `'**жирно**'` → `<strong>жирно</strong>`;
  - `'см. https://example.com/x?a=1&b=2'` → ссылка с `&amp;` в `href` и `rel="noopener"`;
  - `'javascript:alert(1)'` не превращается в ссылку.
- [ ] **Step 2:** FAIL → реализовать → PASS.
- [ ] **Step 3:** Проверка в браузере на моке: карточка 16.12 с заданием, длинный текст прокручивается внутри, Esc закрывает. Показать владельцу.
- [ ] **Step 4:** Коммит `feat: карточка дня`.

### Task 11: Админка — дни и предпросмотр

**Files:**
- Create: `src/admin/main.ts`, `src/admin/days.ts`, `src/admin/preview.ts`, `src/admin/preview.test.ts`, `src/shared/image.ts`, `src/shared/image.test.ts`, `src/styles/admin.css`
- Modify: `admin.html`

**Interfaces:**
- Consumes: `api.login/adminDays/saveDay/setDayImage/adminImage`, `mountScene`, `mountWindows`, `openCard`.
- Produces:
  ```ts
  export function previewCalendar(days: AdminDay[], today: string): Calendar; // как публичный, но для любого «сегодня»
  export function compressImage(file: Blob, o: { maxSide: number; type: 'image/webp' | 'image/jpeg'; quality: number; decode?: (b: Blob) => Promise<ImageBitmap> }): Promise<string>; // dataUrl
  export class ImageReadError extends Error {}
  ```

**Решения:**
- **Вход:** PIN хранится в `sessionStorage` (`advent.pin`). При `invalid_pin` ключ стирается и снова показывается форма входа.
- **Вкладка «Дни»** — 12 карточек со статусом:
  - «открыт»;
  - «закрыт до 17 декабря»;
  - «⚠ дата наступила, но не заполнен».

  Форма дня:
  - название;
  - эмодзи: палитра из 40 штук (🎄🎁🍪🍊🍰☕🎉✨⭐❄️⛄🦌🔔🕯️🧦🎅🤶🍫🍬🍭🥂🍾🎶🎤📞📸🏆💪😎🥳🤩😂🙌👏💌📮🧁🍕🍔🥟) и поле для своего;
  - картинка: выбор файла → `compressImage(file, {maxSide: 512, type:'image/webp', quality: 0.85})` → `setDayImage`; превью; «Убрать»;
  - текст с подсказкой по разметке;
  - галочка «Задание» и текст задания;
  - «Сохранить».

  Ошибка `title_required` показывается текстом: «Этот день уже открыт у всех. Без названия окошко закроется — впишите название.»
- **«Предпросмотр как в день…»** — выбор даты из `DAYS`. В модальном окне сцена (`mountScene` + `mountWindows`) по `previewCalendar(days, date)`, картинки идут через `adminImage`. Отметки «открыто» в предпросмотре не сохраняются: `createSeenStore(memoryStorage())`, где `memoryStorage()` — простой `Storage` в памяти (`src/admin/preview.ts`).
- `compressImage` при ошибке декодирования бросает `ImageReadError`.

- [ ] **Step 1: Тесты:**
  - `previewCalendar`:
    - при `today = '2026-12-17'` день 17.12 с названием открыт, 18.12 закрыт;
    - закрытый день содержит только `date` и `state`;
    - `taskOn:false` → `task:null`.
  - `compressImage`:
    - с `decode`, который отклоняется (rejects), → `ImageReadError`;
    - с поддельным `decode`, возвращающим объект 4000×3000, в jsdom-холст уходят размеры 512×384 (подменить `document.createElement('canvas')` и проверить `width`/`height`).
- [ ] **Step 2:** FAIL → реализовать → PASS.
- [ ] **Step 3:** Проверка в браузере на моке (PIN 1234):
  - войти;
  - поменять эмодзи 16.12 → на странице календаря после перезагрузки новый эмодзи;
  - загрузить картинку на 17.12 → в предпросмотре «как в день 17.12» она видна, а на публичной странице 17.12 закрыт и картинки нет (проверить ответ `calendar` во вкладке «Сеть»);
  - стереть название открытого 14.12 → сообщение `title_required`.
- [ ] **Step 4:** Коммит `feat(admin): дни и предпросмотр`.

### Task 12: Почтовый ящик

**Files:**
- Create: `src/scene/mailbox.ts`, `src/scene/mailbox.test.ts`
- Modify: `src/styles/scene.css`, `src/main.ts`, `src/scene/card.ts` (кнопка задания)

**Interfaces:**
- Consumes: `api.submit`, `compressImage`, `ImageReadError`, `geometry.mailbox`, `BRANCHES`.
- Produces:
  ```ts
  export function activeTasks(days: PublicDay[]): OpenDay[]; // открытые с заданием, новые первыми
  export type MailboxHandle = { update(cal: Calendar): void; openForm(date?: string): void };
  export function mountMailbox(layer: HTMLElement, deps: { submit(s: Submission): Promise<{ id: string }>; storage: Storage }): MailboxHandle;
  ```

**Решения:**
- **Маркер.** Если `activeTasks` не пуст: флажок ящика поднят (`rotate` −90° → 0), над ящиком подпрыгивает письмо (`translateY`, 1.6 с), бирка «Есть задание!».
- **Клик без заданий** — облачко «Сегодня заданий нет — загляни позже» на 3 с.
- **Форма** — `<dialog>` в стиле письма:
  - «К какому заданию» — `select` по `activeTasks`, по умолчанию первый;
  - имя и фамилия;
  - филиал — радио из `BRANCHES`;
  - группа;
  - текст;
  - «Добавить фото» (до 3, превью с крестиком).
- **Сжатие фото** — по выбору файла:
  - `full = compressImage(f, {maxSide:1600, type:'image/jpeg', quality:0.82})`;
  - `thumb = compressImage(f, {maxSide:320, type:'image/jpeg', quality:0.7})`;
  - при `ImageReadError` у этого фото надпись «Это фото не открылось — пришлите JPG или PNG», остальные фото остаются.
- Профиль (имя, филиал, группа) — в `localStorage` под ключом `advent.profile`.
- **«Отправить»** во время запроса неактивна и показывает «Отправляем…». Успех → письмо улетает в щель ящика (`translate` + `scale` + `opacity`, 0.8 с), надпись «Письмо отправлено!», форма закрывается.
- **Ошибки:**

  | Код | Сообщение |
  |---|---|
  | `network` | «Не получилось отправить — проверьте интернет и попробуйте ещё раз» (введённое сохраняется) |
  | `task_closed` | «Приём ответов на это задание закрыт» |
  | `too_large` | «Фото слишком большие — уберите одно» |

- [ ] **Step 1: Тесты:**
  - `activeTasks`: из дней [14 открыт с заданием, 15 открыт без задания, 16 открыт с заданием, 17 закрыт] → [16, 14];
  - jsdom, проверка формы:
    - при пустом имени «Отправить» не вызывает `submit` и показывает ошибку у поля;
    - двойной клик по «Отправить» при `submit`, который ещё не ответил, вызывает `submit` ровно один раз;
    - после успеха профиль лежит в `storage` под `advent.profile`.
- [ ] **Step 2:** FAIL → реализовать → PASS.
- [ ] **Step 3:** Проверка в браузере на моке:
  - маркер есть при 16.12 и нет при `MOCK_TODAY=2026-12-14` (если у 14.12 нет задания);
  - отправка с двумя фото доходит: в админке её видно после Task 13, до неё — `answers` через `curl`;
  - фото 4000×3000 сжимается;
  - `.heic` даёт понятную ошибку только у этого фото.

  Показать владельцу.
- [ ] **Step 4:** Коммит `feat: почтовый ящик`.

### Task 13: Админка — ответы

**Files:**
- Create: `src/admin/answers.ts`, `src/admin/answers.test.ts`
- Modify: `src/admin/main.ts`, `src/styles/admin.css`

**Interfaces:**
- Consumes: `api.answers/answerPhoto/hideAnswer`, `Answer`.
- Produces: `export function filterAnswers(list: Answer[], f: { date: string | 'all'; branch: Branch | 'all'; showHidden: boolean }): Answer[];`

**Решения:**
- Таблица: время (`16.12, 10:42`), задание (дата и название), имя, филиал, группа, текст, миниатюры.
- Клик по миниатюре → `answerPhoto` → фото на весь экран.
- «Скрыть» / «Вернуть».
- Все поля выводятся через `textContent`.
- Счётчик «Ответов: N» по текущему фильтру.

- [ ] **Step 1: Тесты:**
  - `filterAnswers` по дню, по филиалу и вместе; скрытые не видны без `showHidden`;
  - jsdom: имя `<img src=x onerror=alert(1)>` отображается текстом — в разметке строки нет элемента `img` с `onerror`.
- [ ] **Step 2:** FAIL → реализовать → PASS.
- [ ] **Step 3:** Проверка в браузере на моке: ответ из Task 12 виден, фото открывается, «Скрыть» убирает его из списка.
- [ ] **Step 4:** Коммит `feat(admin): ответы`.

### Task 14: Выпуск

**Files:**
- Create: `.github/workflows/pages.yml`, `apps-script/README.md`, `docs/deploy.md`, `tools/smoke-live.mjs`

**Interfaces:**
- Consumes: всё выше.
- Produces: живой сайт `https://konturproject.github.io/advent-perepodpiska/` (`admin.html` рядом) и одно развёртывание Apps Script.

- [ ] **Step 1:** `pages.yml` — копия из `sales-new-year`: `npm ci`, `tsc`, `vitest`, сборка с `VITE_BACKEND_URL: ${{ vars.BACKEND_URL }}`, deploy-pages.
- [ ] **Step 2:** `apps-script/README.md` — развёртывание за 10 минут:
  1. Новая Google Таблица.
  2. Расширения → Apps Script.
  3. Вставить `Code.gs` и `appsscript.json`.
  4. Свойства скрипта: `SPREADSHEET_ID`, `ADMIN_PIN`.
  5. Запустить `setup`, разрешить доступ (Таблица и Диск).
  6. Развернуть как веб-приложение: от своего имени, доступ у всех.
  7. Адрес `/exec` записать в `BACKEND_URL`.

  Новые версии — через «Управление развёртываниями → карандаш → Новая версия», никогда не «Новое развёртывание».
- [ ] **Step 3:** `tools/smoke-live.mjs <url>`:
  - `GET ?action=calendar` → 12 дней, закрытые без лишних полей;
  - `POST {action:'login', pin:'0'}` → `invalid_pin`.

  Выход 0, если всё сходится.
- [ ] **Step 4:** Полный прогон: `npm test && npm run build && python -m pytest tools/test_pack.py`. Всё зелёное.
- [ ] **Step 5 (владелец):** «да» на создание репозитория `KonturProject/advent-perepodpiska` (публичный) и первый пуш. Включить Pages из Actions.
- [ ] **Step 6 (владелец):** развернуть `Code.gs` по README через Chrome владельца, как в «Новогодней площади». PIN вписывает владелец. Затем `node tools/smoke-live.mjs <адрес /exec>` → зелёный. Адрес — в переменную `BACKEND_URL`, перезапустить сборку Pages.
- [ ] **Step 7:** Проверка живого сайта:
  - сцена грузится;
  - до 14.12 всё закрыто;
  - админка входит по PIN;
  - предпросмотр «как в день 14.12» показывает заполненный день.

  Координатор получает ссылку на админку и PIN от владельца.
- [ ] **Step 8:** `docs/deploy.md` — что выпущено, адреса без `/exec`, как откатить (`git revert` / прежняя версия развёртывания).

---

## Порядок и сроки

| Когда | Задачи |
|---|---|
| Чт–пт 10–11.12 | Task 1–6 (код без картинок), параллельно Task 7 (картинки и «нравится» владельца) |
| Сб 12.12 | Task 8–11 |
| Вс 13.12 | Task 14 — выпуск. Task 12–13 — если успеваем. Если нет, ящик показывает «Скоро здесь можно будет отправлять задания» (флаг `MAILBOX_READY` в `main.ts`) |
| Пн 14.12 и дальше | Task 12–13, если не вошли в выпуск: новая версия сервера, потом сайта, до первого дня с заданием |
