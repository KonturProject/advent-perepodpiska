import '@fontsource/ruslan-display';
import '@fontsource/marck-script';
import '@fontsource-variable/nunito';
import './styles/scene.css';
import { mountScene, showBubble } from './scene/scene';
import { mountWindows } from './scene/windows';
import { openCard } from './scene/card';
import { createSeenStore, memoryStorage } from './scene/seen';
import geometry from './scene/geometry.json';
import { api } from './shared/api';
import { DAYS, FIRST_DAY } from './shared/days';
import type { Calendar, OpenDay } from './shared/types';

/** Пока форма ящика не готова (Task 12), ящик только обещает. */
const MAILBOX_READY = false;
const REFRESH_MS = 5 * 60_000;
const RETRY_FIRST_MS = 5_000;
const RETRY_MS = 30_000;

function localStore(): Storage {
  try {
    return window.localStorage;
  } catch {
    return memoryStorage();
  }
}

const app = document.getElementById('app') as HTMLElement;
const scene = mountScene(app);
const seen = createSeenStore(localStore());
let calendar: Calendar | null = null;

/** Картинки дня: один запрос на версию картинки. */
const images = new Map<string, Promise<string>>();
function loadImage(date: string): Promise<string> {
  const day = calendar?.days.find((d) => d.date === date);
  const key = `${date}:${day && day.state === 'open' ? day.image : ''}`;
  let p = images.get(key);
  if (!p) {
    p = api.image(date).catch((err) => {
      images.delete(key);
      throw err;
    });
    images.set(key, p);
  }
  return p;
}

function openMailbox(_date?: string) {
  if (!MAILBOX_READY) {
    const m = geometry.mailbox;
    showBubble(scene.layer, m.x + m.w / 2, m.y - 10, 'Скоро здесь можно будет отправлять задания');
  }
}

async function openDay(day: OpenDay) {
  const imageUrl = day.image ? await loadImage(day.date).catch(() => null) : null;
  openCard(day, { imageUrl, onTask: openMailbox });
}

const windows = mountWindows(scene, { loadImage, seen, onOpened: openDay });
windows.update({ today: '', now: '', days: DAYS.map((date) => ({ date, state: 'locked' })) });

function setNotice(text: string) {
  if (text) scene.notice.textContent = text;
  scene.notice.classList.toggle('notice--on', Boolean(text));
}

let timer: ReturnType<typeof setTimeout> | undefined;
let failures = 0;
function schedule(ms: number) {
  clearTimeout(timer);
  timer = setTimeout(refresh, ms);
}

/** Календарь решает сервер: при сбое окна остаются закрытыми, часы компьютера ничего не открывают. */
async function refresh() {
  try {
    calendar = await api.calendar();
    failures = 0;
    windows.update(calendar);
    setNotice(calendar.today < FIRST_DAY ? 'Первое окошко откроется в понедельник, 14 декабря' : '');
    schedule(REFRESH_MS);
  } catch {
    failures++;
    if (!calendar) setNotice('Календарь просыпается…');
    schedule(failures === 1 ? RETRY_FIRST_MS : RETRY_MS);
  }
}

document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') refresh();
});
refresh();

scene.mailbox.addEventListener('click', () => openMailbox());
