import type { AdminDay, Calendar, PublicDay } from '../shared/types';
import { dayLabel, isAvailable } from '../shared/days';
import { mountScene, showBubble } from '../scene/scene';
import { mountWindows } from '../scene/windows';
import { createSeenStore, memoryStorage } from '../scene/seen';
import { openCard } from '../scene/card';
import geometry from '../scene/geometry.json';

/** Календарь, каким его увидят сотрудники в день `today`: те же правила, что у сервера (publicDay_ в Code.gs). */
export function previewCalendar(days: AdminDay[], today: string): Calendar {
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

/** Модальное окно со сценой «как в день …». Отметки «открыто» живут только в нём. */
export function openPreview(days: AdminDay[], date: string, loadImage: (date: string) => Promise<string>): void {
  const overlay = document.createElement('div');
  overlay.className = 'preview';
  const host = document.createElement('div');
  host.className = 'preview__host';
  overlay.appendChild(host);
  const bar = document.createElement('div');
  bar.className = 'preview__bar';
  const label = document.createElement('span');
  label.textContent = `Предпросмотр: так календарь выглядит ${dayLabel(date)}`;
  const close = document.createElement('button');
  close.type = 'button';
  close.className = 'btn';
  close.textContent = '× Закрыть предпросмотр';
  bar.append(label, close);
  overlay.appendChild(bar);
  document.body.appendChild(overlay);
  document.body.classList.add('previewing');

  const scene = mountScene(host);
  const images = new Map<string, Promise<string>>();
  const cached = (d: string) => {
    let p = images.get(d);
    if (!p) {
      p = loadImage(d).catch((err) => {
        images.delete(d);
        throw err;
      });
      images.set(d, p);
    }
    return p;
  };
  const windows = mountWindows(scene, {
    loadImage: cached,
    seen: createSeenStore(memoryStorage()),
    onOpened: async (day) => {
      const imageUrl = day.image ? await cached(day.date).catch(() => null) : null;
      openCard(day, {
        imageUrl,
        onTask: () => {
          const m = geometry.mailbox;
          showBubble(scene.layer, m.x + m.w / 2, m.y - 10, 'Здесь сотрудник отправит ответ на задание');
        },
      });
    },
  });
  windows.update(previewCalendar(days, date));

  const onKey = (e: KeyboardEvent) => {
    if (e.key === 'Escape' && !document.querySelector('dialog.card')) shut();
  };
  function shut() {
    document.querySelectorAll('dialog.card').forEach((d) => d.remove());
    scene.destroy();
    overlay.remove();
    document.body.classList.remove('previewing');
    document.removeEventListener('keydown', onKey);
  }
  close.addEventListener('click', shut);
  document.addEventListener('keydown', onKey);
  close.focus();
}
