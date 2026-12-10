/** Какие окна этот браузер уже открывал. Хранилище может быть битым или не писать (приватный режим) — тогда помним в памяти. */
export type SeenStore = { has(date: string): boolean; add(date: string): void; all(): Set<string> };

const DATE = /^\d{4}-\d{2}-\d{2}$/;

export function createSeenStore(storage: Storage, key = 'advent.seen.v1'): SeenStore {
  const seen = new Set<string>();
  try {
    const raw = JSON.parse(storage.getItem(key) ?? '[]');
    if (Array.isArray(raw)) for (const d of raw) if (typeof d === 'string' && DATE.test(d)) seen.add(d);
  } catch {
    // битая запись — начинаем с чистого листа
  }
  return {
    has: (date) => seen.has(date),
    add: (date) => {
      seen.add(date);
      try {
        storage.setItem(key, JSON.stringify([...seen]));
      } catch {
        // не пишет — помним до перезагрузки
      }
    },
    all: () => new Set(seen),
  };
}

/** Простое хранилище в памяти: для предпросмотра админки, где отметки не сохраняются. */
export function memoryStorage(): Storage {
  const data = new Map<string, string>();
  return {
    get length() { return data.size; },
    clear: () => data.clear(),
    getItem: (k) => data.get(k) ?? null,
    key: (i) => [...data.keys()][i] ?? null,
    removeItem: (k) => { data.delete(k); },
    setItem: (k, v) => { data.set(k, String(v)); },
  };
}
