// @vitest-environment jsdom
import { test, expect } from 'vitest';
import { mountScene } from './scene';

test('фон полей задан полным адресом: в собранном CSS относительный путь считается от файла стилей', () => {
  const scene = mountScene(document.body);
  const bg = scene.root.style.getPropertyValue('--bg');
  expect(bg).toMatch(/^url\("https?:\/\/[^"]+\/assets\/bg\.webp"\)$/);
  expect(bg).not.toContain('/assets/assets/');
  scene.destroy();
});
