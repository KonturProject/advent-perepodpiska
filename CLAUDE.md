# Новогодний движ в переподписке

Адвент-календарь «Дом переподписки» для Калуги и Нижнего Новгорода: 12 окошек-ставен на будни 14–29.12.2026, карточка праздника дня, почтовый ящик для заданий, админка координатора.

## Где что
- Замысел: `docs/superpowers/specs/2026-12-10-advent-calendar-design.md`. План: `docs/superpowers/plans/2026-12-10-advent-calendar.md`.
- Сайт: `src/` (Vite + TS без фреймворка), `index.html`, `admin.html`. Сервер: `apps-script/Code.gs` (+ тесты на имитации Google в `apps-script/test`).
- Картинки: задания Codex в `work/agent-exchange/` (вне git), мост `tools/agent-bridge/bridge.py`, упаковка `tools/pack.py` → `public/assets`.

## Правила
- Интерфейс по-русски, идентификаторы по-английски.
- Окно доступно, если `date <= today` (МСК, по серверу) и у дня есть название. Сервер не отдаёт содержимое закрытых дней.
- На картинках нет текста: надписи рисует код. Каждая картинка Codex — только после «нравится» владельца.
- Анимации — только `transform`/`opacity`, один `requestAnimationFrame`, уважаем `prefers-reduced-motion`.
- В git нет текстов дней, ответов, PIN, имён, фото, адреса `/exec`.
- Пуш, создание репозитория, выкладка `Code.gs` — только после «да» владельца. PIN вводит человек.

## Команды
`npm run dev` · `npm test` · `npm run build` · `npm run mock` · `python -m pytest tools/test_pack.py` · `python tools/pack.py`
