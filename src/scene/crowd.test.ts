// @vitest-environment jsdom
import { test, expect } from 'vitest';
import { LANES, planWalkers, mountCrowd } from './crowd';
import geometry from './geometry.json';

const figures = (n: number) => Array.from({ length: n }, (_, i) => ({ src: `rg-${String(i + 1).padStart(2, '0')}.webp`, w: 60 + (i % 3) * 8, h: 118 }));
const lowestWindowBottom = Math.max(...geometry.windows.map((w) => w.y + w.h));
const m = geometry.mailbox;

test('десять фигурок раскладываются по трём дорожкам на снегу', () => {
  const walkers = planWalkers(figures(10));
  expect(walkers).toHaveLength(10);
  expect(new Set(walkers.map((w) => w.lane)).size).toBe(3);
});

test('фигурки ходят в пределах своей дорожки и не залезают на окна', () => {
  for (const w of planWalkers(figures(10))) {
    const lane = LANES[w.lane];
    expect(w.x0).toBeGreaterThanOrEqual(lane.x0);
    expect(w.x1 + w.w).toBeLessThanOrEqual(lane.x1 + 0.01);
    expect(w.x1).toBeGreaterThan(w.x0);
    expect(w.bottom - w.h).toBeGreaterThan(lowestWindowBottom);
  }
});

test('кто стоит выше низа ящика, к ящику не подходит — его всегда видно и можно нажать', () => {
  for (const w of planWalkers(figures(10))) {
    if (w.bottom - w.h < m.y + m.h) expect(w.x1 + w.w).toBeLessThanOrEqual(m.x);
  }
});

test('ближняя дорожка — крупнее и поверх дальней', () => {
  const walkers = planWalkers(figures(10));
  const back = walkers.find((w) => w.lane === 0)!;
  const front = walkers.find((w) => w.lane === 2)!;
  expect(front.h).toBeGreaterThan(back.h);
  expect(front.z).toBeGreaterThan(back.z);
});

test('у всех свой шаг: фигурки не прыгают хором', () => {
  const walkers = planWalkers(figures(10));
  expect(new Set(walkers.map((w) => w.delay)).size).toBe(10);
  expect(new Set(walkers.map((w) => w.hopMs)).size).toBeGreaterThan(3);
});

test('на сцене — картинки без подписей, щелчки проходят сквозь фигурки', () => {
  const host = document.createElement('div');
  mountCrowd(host, figures(3), (n) => `/assets/${n}`);
  const imgs = host.querySelectorAll('img');
  expect(imgs).toHaveLength(3);
  expect([...imgs].every((i) => i.alt === '')).toBe(true);
  expect(host.querySelector('.crowd')!.getAttribute('aria-hidden')).toBe('true');
  expect(imgs[0].getAttribute('src')).toBe('/assets/rg-01.webp');
});

test('нет фигурок — нет и слоя', () => {
  const host = document.createElement('div');
  mountCrowd(host, [], (n) => n);
  expect(host.children).toHaveLength(0);
});
