import type { AdminDay, Answer, Calendar, DayInput, Submission } from './types';

export type ApiErrorCode = 'network' | 'invalid_pin' | 'bad_request' | 'locked' | 'not_found' | 'task_closed' | 'too_large' | 'title_required' | 'server_error';
const SERVER_CODES: readonly ApiErrorCode[] = ['invalid_pin', 'bad_request', 'locked', 'not_found', 'task_closed', 'too_large', 'title_required', 'server_error'];

/** Любой сбой доставки (нет сети, таймаут, не JSON, HTTP-ошибка) — `network`; `ok:false` от сервера — его код. */
export class ApiError extends Error {
  readonly code: ApiErrorCode;
  constructor(code: ApiErrorCode) {
    super(code);
    this.name = 'ApiError';
    this.code = code;
  }
}

const READ_TIMEOUT_MS = 15_000;
const WRITE_TIMEOUT_MS = 60_000;
const LOCAL_HOSTS = new Set(['127.0.0.1', 'localhost', '[::1]']);

/** Адрес `/exec`: вшитый при сборке; `?backend=` — только в разработке или на своём компьютере. */
export function resolveBackend(search: string, o: { dev: boolean; baked: string; hostname?: string }): string {
  const override = new URLSearchParams(search).get('backend');
  if (override && (o.dev || (o.hostname !== undefined && LOCAL_HOSTS.has(o.hostname)))) return override;
  return o.baked;
}

export type Api = {
  calendar(): Promise<Calendar>;
  image(date: string): Promise<string>;
  submit(s: Submission): Promise<{ id: string }>;
  login(pin: string): Promise<void>;
  adminDays(pin: string): Promise<{ today: string; days: AdminDay[] }>;
  saveDay(pin: string, d: DayInput): Promise<AdminDay>;
  /** Открыть день раньше срока для всех (`open: true`) или вернуть по расписанию. */
  setManualOpen(pin: string, date: string, open: boolean): Promise<AdminDay>;
  setDayImage(pin: string, date: string, dataUrl: string | null): Promise<AdminDay>;
  adminImage(pin: string, date: string): Promise<string>;
  answers(pin: string): Promise<Answer[]>;
  answerPhoto(pin: string, fileId: string): Promise<string>;
  hideAnswer(pin: string, id: string, hidden: boolean): Promise<void>;
};

type Reply = Record<string, unknown>;

export function createApi(o: { url: () => string; fetchFn?: typeof fetch; timeoutMs?: number; writeTimeoutMs?: number }): Api {
  const doFetch = o.fetchFn ?? ((input: RequestInfo | URL, init?: RequestInit) => fetch(input, init));
  const readMs = o.timeoutMs ?? READ_TIMEOUT_MS;
  const writeMs = o.writeTimeoutMs ?? o.timeoutMs ?? WRITE_TIMEOUT_MS;

  async function request(query: Record<string, string> | null, body: Reply | null): Promise<Reply> {
    const base = o.url();
    if (!base) throw new ApiError('network');
    const ctl = new AbortController();
    let timer: ReturnType<typeof setTimeout> | undefined;
    const timeout = new Promise<undefined>((resolve) => {
      timer = setTimeout(() => { ctl.abort(); resolve(undefined); }, body ? writeMs : readMs);
    });
    const url = query ? `${base}?${new URLSearchParams(query)}` : base;
    const init: RequestInit = body
      ? { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(body), credentials: 'omit', signal: ctl.signal }
      : { method: 'GET', credentials: 'omit', signal: ctl.signal };
    const attempt = (async () => {
      const res = await doFetch(url, init);
      return res.ok ? ((await res.json()) as unknown) : undefined;
    })().catch(() => undefined);
    let reply: unknown;
    try {
      reply = await Promise.race([attempt, timeout]);
    } finally {
      clearTimeout(timer);
    }
    if (typeof reply !== 'object' || reply === null || Array.isArray(reply)) throw new ApiError('network');
    const r = reply as Reply;
    if (r.ok !== true) {
      const code = SERVER_CODES.includes(r.error as ApiErrorCode) ? (r.error as ApiErrorCode) : 'server_error';
      throw new ApiError(code);
    }
    return r;
  }

  const get = (query: Record<string, string>) => request(query, null);
  const post = (action: string, body: Reply = {}) => request(null, { action, ...body });

  return {
    calendar: async () => (await get({ action: 'calendar' })) as unknown as Calendar,
    image: async (date) => (await get({ action: 'image', date })).dataUrl as string,
    submit: async (s) => ({ id: (await post('submit', s)).id as string }),
    login: async (pin) => { await post('login', { pin }); },
    adminDays: async (pin) => {
      const r = await post('adminDays', { pin });
      return { today: r.today as string, days: r.days as AdminDay[] };
    },
    saveDay: async (pin, d) => (await post('saveDay', { pin, ...d })).day as AdminDay,
    setManualOpen: async (pin, date, open) => (await post('setManualOpen', { pin, date, open })).day as AdminDay,
    setDayImage: async (pin, date, dataUrl) => (await post('setDayImage', { pin, date, dataUrl })).day as AdminDay,
    adminImage: async (pin, date) => (await post('adminImage', { pin, date })).dataUrl as string,
    answers: async (pin) => (await post('answers', { pin })).answers as Answer[],
    answerPhoto: async (pin, fileId) => (await post('answerPhoto', { pin, id: fileId })).dataUrl as string,
    hideAnswer: async (pin, id, hidden) => { await post('hideAnswer', { pin, id, hidden }); },
  };
}

export function backendUrl(): string {
  return resolveBackend(location.search, { dev: import.meta.env.DEV, baked: String(import.meta.env.VITE_BACKEND_URL ?? ''), hostname: location.hostname });
}

/** Клиент страницы: адрес читается при каждом запросе. */
export const api: Api = createApi({ url: backendUrl });
