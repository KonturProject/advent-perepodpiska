// @vitest-environment jsdom
import { test, expect, beforeEach } from 'vitest';
import { openCard } from './card';
import type { OpenDay } from '../shared/types';

const day = (extra: Partial<OpenDay> = {}): OpenDay => ({
  date: '2026-12-16', state: 'open', title: 'Вкусная среда', emoji: '🍪', image: null, text: 'Приносим **печенье**', task: null, ...extra,
});

beforeEach(() => document.body.replaceChildren());

test('дата, название, эмодзи и текст на карточке', () => {
  openCard(day(), { imageUrl: null, onTask: () => {} });
  const card = document.querySelector('dialog.card')!;
  expect(card.querySelector('.card__date')!.textContent).toBe('Среда, 16 декабря');
  expect(card.querySelector('.card__title')!.textContent).toBe('Вкусная среда');
  expect(card.querySelector('.card__pic')!.textContent).toBe('🍪');
  expect(card.querySelector('.card__text strong')!.textContent).toBe('печенье');
});

test('название с HTML показывается как текст', () => {
  openCard(day({ title: '<img src=x onerror=alert(1)>' }), { imageUrl: null, onTask: () => {} });
  expect(document.querySelector('.card__title img')).toBeNull();
  expect(document.querySelector('.card__title')!.textContent).toBe('<img src=x onerror=alert(1)>');
});

test('загруженная картинка вместо эмодзи', () => {
  openCard(day({ image: '1' }), { imageUrl: 'data:image/webp;base64,AAAA', onTask: () => {} });
  const img = document.querySelector<HTMLImageElement>('.card__pic img')!;
  expect(img.src).toBe('data:image/webp;base64,AAAA');
});

test('без задания нет блока задания', () => {
  openCard(day(), { imageUrl: null, onTask: () => {} });
  expect(document.querySelector('.card__task')).toBeNull();
});

test('кнопка задания зовёт почтовый ящик и закрывает карточку', () => {
  const calls: string[] = [];
  openCard(day({ task: 'Пришлите фото ёлки' }), { imageUrl: null, onTask: (d) => calls.push(d) });
  expect(document.querySelector('.card__task')!.textContent).toContain('Пришлите фото ёлки');
  document.querySelector<HTMLButtonElement>('.card__task button')!.click();
  expect(calls).toEqual(['2026-12-16']);
  expect(document.querySelector('dialog.card')).toBeNull();
});

test('вторая карточка заменяет первую', () => {
  openCard(day(), { imageUrl: null, onTask: () => {} });
  openCard(day({ date: '2026-12-15', title: 'Другой' }), { imageUrl: null, onTask: () => {} });
  expect(document.querySelectorAll('dialog.card')).toHaveLength(1);
  expect(document.querySelector('.card__title')!.textContent).toBe('Другой');
});

test('крестик закрывает', () => {
  openCard(day(), { imageUrl: null, onTask: () => {} });
  document.querySelector<HTMLButtonElement>('.card__close')!.click();
  expect(document.querySelector('dialog.card')).toBeNull();
});
