import { test, expect } from 'vitest';
import { createSeenStore } from './seen';

function memoryStorage(initial: Record<string, string> = {}, opts: { failWrites?: boolean } = {}): Storage {
  const data = new Map(Object.entries(initial));
  return {
    get length() { return data.size; },
    clear: () => data.clear(),
    getItem: (k) => data.get(k) ?? null,
    key: (i) => [...data.keys()][i] ?? null,
    removeItem: (k) => { data.delete(k); },
    setItem: (k, v) => {
      if (opts.failWrites) throw new DOMException('QuotaExceededError');
      data.set(k, String(v));
    },
  };
}

test('открытое окно запоминается и переживает перезагрузку', () => {
  const storage = memoryStorage();
  createSeenStore(storage).add('2026-12-14');
  const again = createSeenStore(storage);
  expect(again.has('2026-12-14')).toBe(true);
  expect(again.has('2026-12-15')).toBe(false);
  expect([...again.all()]).toEqual(['2026-12-14']);
});

test('битая запись в хранилище — пустой набор без исключения', () => {
  const store = createSeenStore(memoryStorage({ 'advent.seen.v1': '{не json' }));
  expect(store.all().size).toBe(0);
});

test('чужие значения в записи игнорируются', () => {
  const store = createSeenStore(memoryStorage({ 'advent.seen.v1': '["2026-12-14", 5, null, "<b>"]' }));
  expect([...store.all()]).toEqual(['2026-12-14']);
});

test('хранилище не пишет (приватный режим) — помним хотя бы до перезагрузки', () => {
  const store = createSeenStore(memoryStorage({}, { failWrites: true }));
  expect(() => store.add('2026-12-16')).not.toThrow();
  expect(store.has('2026-12-16')).toBe(true);
});
