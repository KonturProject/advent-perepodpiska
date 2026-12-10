// @vitest-environment jsdom
import { test, expect, beforeEach } from 'vitest';
import { mountDemoBar } from './demo-bar';
import * as demo from '../shared/demo';

beforeEach(() => {
  document.body.replaceChildren();
  history.replaceState(null, '', '/?demo=2026-12-23');
});

test('плашка демо: выбранный день, ссылка на демо-админку с тем же днём', () => {
  mountDemoBar(demo);
  const bar = document.querySelector('.demo-bar')!;
  expect(bar.textContent).toContain('Демо');
  const select = bar.querySelector('select')!;
  expect(select.options).toHaveLength(12);
  expect(select.value).toBe('2026-12-23');
  expect(bar.querySelector<HTMLAnchorElement>('a')!.getAttribute('href')).toBe('admin.html?demo=2026-12-23');
});

test('в демо-админке ссылка ведёт обратно в календарь', () => {
  mountDemoBar(demo, { page: 'admin' });
  expect(document.querySelector<HTMLAnchorElement>('.demo-bar a')!.getAttribute('href')).toBe('./?demo=2026-12-23');
});
