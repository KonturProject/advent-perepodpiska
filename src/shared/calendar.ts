import type { AdminDay, Calendar, PublicDay } from './types';
import { FIRST_DAY, isAvailable } from './days';

/** Календарь, каким его видят сотрудники в день `today`: те же правила, что у сервера (publicDay_ в Code.gs). */
export function publicCalendar(days: AdminDay[], today: string): Calendar {
  return {
    today,
    now: '',
    days: days.map((d): PublicDay => {
      if (!isAvailable(d.date, today, Boolean(d.title), d.manualOpen)) return { date: d.date, state: 'locked' };
      return {
        date: d.date, state: 'open', title: d.title, emoji: d.emoji, image: d.image, text: d.text,
        task: d.taskOn && d.taskText ? d.taskText : null,
      };
    }),
  };
}

/** Подсказка над домом до старта; пропадает, если координатор открыл окошко раньше. */
export function startNotice(cal: Calendar): string {
  const anyOpen = cal.days.some((d) => d.state === 'open');
  return cal.today < FIRST_DAY && !anyOpen ? 'Первое окошко откроется в понедельник, 14 декабря' : '';
}
