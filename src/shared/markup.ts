/** Простая разметка текста дня → безопасный HTML.
 *  Пустая строка — новый абзац, перевод строки — <br>, **жирный**, ссылки http(s) кликабельны.
 *  Всё, что ввёл координатор, сначала экранируется: свой HTML в текст не пройдёт. */

const ESCAPES: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };

export function escapeHtml(text: string): string {
  return text.replace(/[&<>"']/g, (c) => ESCAPES[c]);
}

/** Адрес идёт до пробела, `<` или экранированной кавычки; знаки препинания в конце — не часть адреса. */
const URL = /https?:\/\/(?:(?!&quot;|&#39;|&lt;|&gt;)[^\s<])+/g;
const TRAILING = /[.,!?:;)]+$/;

function linkify(escaped: string): string {
  return escaped.replace(URL, (match) => {
    const tail = match.match(TRAILING)?.[0] ?? '';
    const url = tail ? match.slice(0, -tail.length) : match;
    return `<a href="${url}" target="_blank" rel="noopener">${url}</a>${tail}`;
  });
}

function inline(line: string): string {
  return linkify(escapeHtml(line).replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>'));
}

export function renderMarkup(text: string): string {
  return text
    .replace(/\r\n?/g, '\n')
    .split(/\n[ \t]*\n/)
    .map((block) => block.trim())
    .filter(Boolean)
    .map((block) => `<p>${block.split('\n').map(inline).join('<br>')}</p>`)
    .join('');
}
