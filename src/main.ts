import '@fontsource/ruslan-display';
import '@fontsource/marck-script';
import '@fontsource-variable/nunito';
import './styles/scene.css';
import { mountScene } from './scene/scene';
import { mountWindows } from './scene/windows';
import { openCard } from './scene/card';
import { mountMailbox } from './scene/mailbox';
import { createSeenStore, memoryStorage } from './scene/seen';
import { api as liveApi, type Api } from './shared/api';
import { DAYS, FIRST_DAY } from './shared/days';
import type { Calendar, OpenDay } from './shared/types';

const REFRESH_MS = 5 * 60_000;
const RETRY_FIRST_MS = 5_000;
const RETRY_MS = 30_000;
/** `?demo` — показ без сервера на выдуманных праздниках (src/shared/demo.ts). */
const DEMO = new URLSearchParams(location.search).has('demo');

function localStore(): Storage {
  try {
    return window.localStorage;
  } catch {
    return memoryStorage();
  }
}

async function start() {
  const app = document.getElementById('app') as HTMLElement;
  const scene = mountScene(app);
  let api: Api = liveApi;
  if (DEMO) {
    const demo = await import('./shared/demo');
    api = demo.createDemoApi({ today: demo.demoToday(location.search), storage: localStore() });
    (await import('./scene/demo-bar')).mountDemoBar(demo);
  }
  // В демо окна закрываются снова после перезагрузки, а имя в письме не запоминается.
  const seen = createSeenStore(DEMO ? memoryStorage() : localStore());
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

  async function openDay(day: OpenDay) {
    const imageUrl = day.image ? await loadImage(day.date).catch(() => null) : null;
    openCard(day, { imageUrl, onTask: (date) => mailbox.openForm(date) });
  }

  const windows = mountWindows(scene, { loadImage, seen, onOpened: openDay });
  const mailbox = mountMailbox(scene, { submit: (s) => api.submit(s), storage: DEMO ? memoryStorage() : localStore() });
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
      mailbox.update(calendar);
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
}

start();
