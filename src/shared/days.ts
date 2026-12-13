/** Будние дни календаря 2026 года, по неделям. Копия списка живёт в apps-script/Code.gs (сверяется тестом). */
export const WEEKS: readonly (readonly string[])[] = [
  ['2026-12-14', '2026-12-15', '2026-12-16', '2026-12-17', '2026-12-18'],
  ['2026-12-21', '2026-12-22', '2026-12-23', '2026-12-24', '2026-12-25'],
  ['2026-12-28', '2026-12-29'],
];

export const DAYS: readonly string[] = WEEKS.flat();
export const FIRST_DAY = DAYS[0];

const WEEKDAYS = ['вс', 'пн', 'вт', 'ср', 'чт', 'пт', 'сб'];
const WEEKDAYS_FULL = ['Воскресенье', 'Понедельник', 'Вторник', 'Среда', 'Четверг', 'Пятница', 'Суббота'];

function weekdayIndex(date: string): number {
  const [y, m, d] = date.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
}

export function weekdayShort(date: string): string {
  return WEEKDAYS[weekdayIndex(date)];
}

export function weekdayFull(date: string): string {
  return WEEKDAYS_FULL[weekdayIndex(date)];
}

/** «14 декабря»: все дни календаря в декабре. */
export function dayLabel(date: string): string {
  return `${Number(date.slice(8, 10))} декабря`;
}

export function dayNumber(date: string): string {
  return String(Number(date.slice(8, 10)));
}

export function weekLabel(i: 0 | 1 | 2): string {
  const week = WEEKS[i];
  return `${dayNumber(week[0])}–${dayNumber(week[week.length - 1])} декабря`;
}

/** Окно доступно, когда координатор вписал название и день наступил по Москве (решает сервер) или открыт вручную. */
export function isAvailable(date: string, today: string, filled: boolean, manualOpen = false): boolean {
  return filled && (date <= today || manualOpen);
}
