import { test, expect } from 'vitest';
import { fitScale } from './fit';

test('сцена 1:1 в окне своего размера', () => {
  expect(fitScale(1536, 1024)).toEqual({ k: 1, x: 0, y: 0 });
});

test('широкий экран: упираемся в высоту, по бокам поля поровну', () => {
  const r = fitScale(1920, 1080);
  expect(r.k).toBeCloseTo(1080 / 1024, 6);
  expect(r.x).toBeCloseTo((1920 - 1536 * (1080 / 1024)) / 2, 6);
  expect(r.y).toBe(0);
});

test('телефон: упираемся в ширину, сцена по центру по вертикали', () => {
  const r = fitScale(375, 812);
  expect(r.k).toBeCloseTo(375 / 1536, 6);
  expect(r.x).toBe(0);
  expect(r.y).toBeCloseTo((812 - 1024 * (375 / 1536)) / 2, 6);
});
