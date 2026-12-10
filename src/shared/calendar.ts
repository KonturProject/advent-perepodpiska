import type { AdminDay, Calendar, PublicDay } from './types';
import { isAvailable } from './days';

/** Календарь, каким его видят сотрудники в день `today`: те же правила, что у сервера (publicDay_ в Code.gs). */
export function publicCalendar(days: AdminDay[], today: string): Calendar {
  return {
    today,
    now: '',
    days: days.map((d): PublicDay => {
      if (!isAvailable(d.date, today, Boolean(d.title))) return { date: d.date, state: 'locked' };
      return {
        date: d.date, state: 'open', title: d.title, emoji: d.emoji, image: d.image, text: d.text,
        task: d.taskOn && d.taskText ? d.taskText : null,
      };
    }),
  };
}
