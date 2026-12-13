/** Демо-режим (`?demo`, `?demo=2026-12-23`): тот же сайт без сервера, на выдуманных праздниках.
 *  Правила те же, что у Code.gs; правки и ответы живут только в этом браузере (localStorage `advent.demo.v1`). */
import { ApiError, type Api } from './api';
import { publicCalendar } from './calendar';
import { DAYS, isAvailable } from './days';
import type { AdminDay, Answer, DayInput, Submission } from './types';

export const DEMO_DEFAULT_TODAY = '2026-12-18';
const KEY = 'advent.demo.v1';

const day = (date: string, title: string, emoji: string, text: string, taskText = ''): DayInput => ({ date, title, emoji, text, taskOn: Boolean(taskText), taskText });

/** Выдуманные праздники — только для показа. Настоящие вписывает координатор в админке. */
export const DEMO_DAYS: DayInput[] = [
  day('2026-12-14', 'Мандариновый понедельник', '🍊', 'Неделя начинается с запаха Нового года!\n\nКаждый, кто сегодня закроет **переподписку**, получает мандарин от руководителя.'),
  day('2026-12-15', 'Вторник тёплых слов', '💌', 'Сегодня говорим спасибо коллегам.\nПодписываем открытки всей группой.', 'Пришлите фото открытки, которую подписала ваша группа'),
  day('2026-12-16', 'Среда рекордных звонков', '📞', 'Ставим рекорд направления! Лучшие звонки дня разберём на планёрке.', 'Пришлите ID самого крутого звонка дня'),
  day('2026-12-17', 'Четверг в свитерах', '🧦', 'Приходим в самых новогодних свитерах — с оленями, снежинками и ёлками.', 'Фото группы в свитерах'),
  day('2026-12-18', 'Вкусная пятница', '🍪', 'Несём печенье, пироги и мандарины.\n\nСамый вкусный стол недели получает **приз от направления**.'),
  day('2026-12-21', 'Понедельник-ёлка', '🎄', 'Наряжаем рабочие места: гирлянды, снежинки, ёлочки на мониторах.', 'Фото украшенного рабочего места'),
  day('2026-12-22', 'Вторник новогодних песен', '🎶', 'Весь день — новогодний плейлист. Предлагайте свои любимые песни руководителю.'),
  day('2026-12-23', 'Среда благодарностей', '🙌', 'Год был насыщенным. Самое время сказать спасибо тем, кто помогал.', 'Напишите, кому из коллег вы благодарны и за что'),
  day('2026-12-24', 'Четверг сюрпризов', '🎁', 'Тайный Санта: обмениваемся подарками внутри групп.'),
  day('2026-12-25', 'Пятница наград', '🏆', 'Подводим итоги года и вручаем шуточные награды.\n\nНоминации объявим на общем созвоне.'),
  day('2026-12-28', 'Понедельник желаний', '⭐', 'Загадываем желания на следующий год — для себя и для команды.', 'Напишите своё желание команде на 2027 год'),
  day('2026-12-29', 'Праздничная витрина', '🥂', 'Последний рабочий день года!\n\nОбщий созвон, поздравления и много хорошего настроения. С наступающим!'),
];

export function isDemo(search: string): boolean {
  return new URLSearchParams(search).has('demo');
}

export function demoToday(search: string): string {
  const v = new URLSearchParams(search).get('demo') ?? '';
  return DAYS.includes(v) ? v : DEMO_DEFAULT_TODAY;
}

type Stored = { days: (DayInput & { image: string | null; imageData: string | null; updatedAt: string; manualOpen?: boolean })[]; answers: Answer[] };

function fresh(): Stored {
  return { days: DEMO_DAYS.map((d) => ({ ...d, image: null, imageData: null, updatedAt: '' })), answers: [] };
}

export function resetDemo(storage: Storage): void {
  try {
    storage.removeItem(KEY);
  } catch {
    // нечего сбрасывать
  }
}

export function createDemoApi(o: { today: string; storage: Storage; delayMs?: number }): Api {
  const delay = o.delayMs ?? 250;
  /** Полные фото этой вкладки; в хранилище кладём только миниатюры (лимит localStorage). */
  const fullPhotos = new Map<string, string>();

  function load(): Stored {
    try {
      const raw = JSON.parse(o.storage.getItem(KEY) ?? 'null');
      if (raw && Array.isArray(raw.days) && raw.days.length === DAYS.length && Array.isArray(raw.answers)) return raw;
    } catch {
      // битое — начинаем заново
    }
    return fresh();
  }
  function save(s: Stored) {
    try {
      o.storage.setItem(KEY, JSON.stringify(s));
    } catch {
      // переполнено — демо продолжит работать до перезагрузки
    }
  }
  let state = load();
  const wait = <T>(v: T, ms = delay): Promise<T> => (ms ? new Promise((r) => setTimeout(() => r(v), ms)) : Promise.resolve(v));
  const fail = (code: ConstructorParameters<typeof ApiError>[0]) => Promise.reject(new ApiError(code));
  const admin = (d: Stored['days'][number]): AdminDay => ({
    date: d.date, title: d.title, emoji: d.emoji, text: d.text, taskOn: d.taskOn, taskText: d.taskText,
    image: d.image, updatedAt: d.updatedAt, manualOpen: Boolean(d.manualOpen),
    open: isAvailable(d.date, o.today, Boolean(d.title), Boolean(d.manualOpen)),
  });
  const find = (date: string) => state.days.find((d) => d.date === date);
  const pinOk = (pin: string) => typeof pin === 'string' && pin.trim().length > 0;
  const nowIso = () => `${o.today}T${new Date().toTimeString().slice(0, 8)}+03:00`;

  return {
    async calendar() {
      state = load();
      return wait(publicCalendar(state.days.map(admin), o.today));
    },
    async image(date) {
      const d = find(date);
      if (!d || !admin(d).open) return fail('locked');
      if (!d.imageData) return fail('not_found');
      return wait(d.imageData);
    },
    async submit(s: Submission) {
      const d = find(s.date);
      if (!d || !admin(d).open || !d.taskOn || !d.taskText) return fail('task_closed');
      if (s.name.trim().length < 2 || !s.group.trim()) return fail('bad_request');
      const id = `demo-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
      const photoIds = s.photos.map((_, i) => `${id}-${i + 1}`);
      s.photos.forEach((p, i) => fullPhotos.set(photoIds[i], p.full));
      state = load();
      state.answers.push({
        id, at: nowIso(), date: s.date, name: s.name.trim(), branch: s.branch, group: s.group.trim(), text: s.text.trim(),
        thumbs: s.photos.map((p) => p.thumb), photoIds, hidden: false,
      });
      save(state);
      return wait({ id }, delay * 3); // «Отправляем…» успевают увидеть
    },
    async login(pin) {
      return pinOk(pin) ? wait(undefined) : fail('invalid_pin');
    },
    async adminDays(pin) {
      if (!pinOk(pin)) return fail('invalid_pin');
      state = load();
      return wait({ today: o.today, days: state.days.map(admin) });
    },
    async saveDay(pin, input) {
      if (!pinOk(pin)) return fail('invalid_pin');
      const d = find(input.date);
      if (!d) return fail('bad_request');
      if (!input.title.trim() && admin(d).open) return fail('title_required');
      Object.assign(d, { title: input.title.trim(), emoji: input.emoji, text: input.text, taskOn: input.taskOn, taskText: input.taskText.trim(), updatedAt: nowIso() });
      save(state);
      return wait(admin(d));
    },
    async setManualOpen(pin, date, open) {
      if (!pinOk(pin)) return fail('invalid_pin');
      const d = find(date);
      if (!d) return fail('bad_request');
      if (open && !d.title) return fail('title_required');
      d.manualOpen = open;
      d.updatedAt = nowIso();
      save(state);
      return wait(admin(d));
    },
    async setDayImage(pin, date, dataUrl) {
      if (!pinOk(pin)) return fail('invalid_pin');
      const d = find(date);
      if (!d) return fail('bad_request');
      d.imageData = dataUrl;
      d.image = dataUrl ? String(Date.now()) : null;
      d.updatedAt = nowIso();
      save(state);
      return wait(admin(d));
    },
    async adminImage(pin, date) {
      if (!pinOk(pin)) return fail('invalid_pin');
      const d = find(date);
      return d?.imageData ? wait(d.imageData) : fail('not_found');
    },
    async answers(pin) {
      if (!pinOk(pin)) return fail('invalid_pin');
      state = load();
      return wait([...state.answers].reverse());
    },
    async answerPhoto(pin, fileId) {
      if (!pinOk(pin)) return fail('invalid_pin');
      const known = fullPhotos.get(fileId);
      if (known) return wait(known);
      for (const a of load().answers) {
        const i = a.photoIds.indexOf(fileId);
        if (i >= 0) return wait(a.thumbs[i]);
      }
      return fail('not_found');
    },
    async hideAnswer(pin, id, hidden) {
      if (!pinOk(pin)) return fail('invalid_pin');
      state = load();
      const a = state.answers.find((x) => x.id === id);
      if (!a) return fail('not_found');
      a.hidden = hidden;
      save(state);
      return wait(undefined);
    },
  };
}
