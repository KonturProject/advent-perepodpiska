import { test, expect } from 'vitest';
import { renderMarkup } from './markup';

test('HTML координатора экранируется, а не выполняется', () => {
  const html = renderMarkup('<script>alert(1)</script>');
  expect(html).not.toContain('<script');
  expect(html).toContain('&lt;script&gt;');
});

test('кавычки экранируются', () => {
  expect(renderMarkup(`"a" 'b'`)).toBe('<p>&quot;a&quot; &#39;b&#39;</p>');
});

test('пустая строка делит абзацы', () => {
  expect(renderMarkup('a\n\nb')).toBe('<p>a</p><p>b</p>');
});

test('одиночный перевод строки — перенос внутри абзаца', () => {
  expect(renderMarkup('a\nb')).toBe('<p>a<br>b</p>');
});

test('переводы строк Windows тоже понимаются', () => {
  expect(renderMarkup('a\r\n\r\nb')).toBe('<p>a</p><p>b</p>');
});

test('**жирный**', () => {
  expect(renderMarkup('**жирно**')).toBe('<p><strong>жирно</strong></p>');
});

test('ссылка открывается в новой вкладке, & в адресе экранирован', () => {
  const html = renderMarkup('см. https://example.com/x?a=1&b=2');
  expect(html).toBe('<p>см. <a href="https://example.com/x?a=1&amp;b=2" target="_blank" rel="noopener">https://example.com/x?a=1&amp;b=2</a></p>');
});

test('javascript: не становится ссылкой', () => {
  expect(renderMarkup('javascript:alert(1)')).not.toContain('<a');
});

test('кавычка не выводит из атрибута href', () => {
  const html = renderMarkup('https://e.com/"onmouseover="x');
  expect(html).not.toMatch(/href="[^"]*"onmouseover/);
});

test('точка в конце предложения не уходит в ссылку', () => {
  expect(renderMarkup('Сайт: https://e.com.')).toContain('<a href="https://e.com" ');
});

test('пустой текст — пусто', () => {
  expect(renderMarkup('  \n ')).toBe('');
});
