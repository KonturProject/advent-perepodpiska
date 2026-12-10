// @vitest-environment jsdom
import { describe, test, expect, beforeEach } from 'vitest';
import { filterAnswers, mountAnswers, formatAt } from './answers';
import type { Answer } from '../shared/types';

const ans = (id: string, extra: Partial<Answer> = {}): Answer => ({
  id, at: '2026-12-16T10:42:00+03:00', date: '2026-12-16', name: 'Анна', branch: 'Калуга', group: '5', text: 'ответ', thumbs: [], photoIds: [], hidden: false, ...extra,
});

const list = [
  ans('a', { date: '2026-12-14', branch: 'Калуга' }),
  ans('b', { date: '2026-12-16', branch: 'Нижний Новгород' }),
  ans('c', { date: '2026-12-16', branch: 'Калуга' }),
  ans('d', { date: '2026-12-16', branch: 'Калуга', hidden: true }),
];

describe('фильтр ответов', () => {
  test('по дню', () => {
    expect(filterAnswers(list, { date: '2026-12-16', branch: 'all', showHidden: false }).map((a) => a.id)).toEqual(['b', 'c']);
  });
  test('по филиалу', () => {
    expect(filterAnswers(list, { date: 'all', branch: 'Калуга', showHidden: false }).map((a) => a.id)).toEqual(['a', 'c']);
  });
  test('день и филиал вместе', () => {
    expect(filterAnswers(list, { date: '2026-12-16', branch: 'Калуга', showHidden: false }).map((a) => a.id)).toEqual(['c']);
  });
  test('скрытые — только по галочке', () => {
    expect(filterAnswers(list, { date: '2026-12-16', branch: 'Калуга', showHidden: true }).map((a) => a.id)).toEqual(['c', 'd']);
  });
});

test('время ответа коротко: 16.12, 10:42', () => {
  expect(formatAt('2026-12-16T10:42:00+03:00')).toBe('16.12, 10:42');
});

describe('таблица ответов', () => {
  beforeEach(() => document.body.replaceChildren());

  function setup(answers: Answer[]) {
    const host = document.createElement('div');
    document.body.appendChild(host);
    const hidden: [string, boolean][] = [];
    const h = mountAnswers(host, {
      pin: () => '0000',
      authLost: () => {},
      titleOf: (date) => (date === '2026-12-16' ? 'Среда звонков' : ''),
      api: {
        answers: async () => answers,
        answerPhoto: async () => 'data:image/jpeg;base64,AAAA',
        hideAnswer: async (_pin, id, value) => { hidden.push([id, value]); },
      },
    });
    return { host, h, hidden };
  }

  test('HTML в имени и тексте показывается как текст', async () => {
    const { host, h } = setup([ans('x', { name: '<img src=x onerror=alert(1)>', text: '<b>жирно</b>', group: '<script>1</script>' })]);
    await h.reload();
    expect(host.querySelector('img[onerror]')).toBeNull();
    expect(host.querySelector('script')).toBeNull();
    expect(host.querySelector('b')).toBeNull();
    expect(host.textContent).toContain('<img src=x onerror=alert(1)>');
  });

  test('миниатюра — только data:image, чужой адрес не подставляется', async () => {
    const { host, h } = setup([ans('x', { thumbs: ['data:image/jpeg;base64,AAAA', 'https://evil.example/x.png'], photoIds: ['p1', 'p2'] })]);
    await h.reload();
    const srcs = [...host.querySelectorAll<HTMLImageElement>('.answer__thumb img')].map((i) => i.getAttribute('src'));
    expect(srcs).toEqual(['data:image/jpeg;base64,AAAA']);
  });

  test('счётчик и «Скрыть» убирает ответ из списка', async () => {
    const { host, h, hidden } = setup([ans('x'), ans('y', { name: 'Борис' })]);
    await h.reload();
    expect(host.querySelector('.answers__count')!.textContent).toBe('Ответов: 2');
    const hideBtn = host.querySelector<HTMLButtonElement>('[data-id="x"] .answer__hide')!;
    hideBtn.click();
    await new Promise((r) => setTimeout(r, 0));
    expect(hidden).toEqual([['x', true]]);
    expect(host.querySelector('[data-id="x"]')).toBeNull();
    expect(host.querySelector('.answers__count')!.textContent).toBe('Ответов: 1');
  });

  test('название задания рядом с датой', async () => {
    const { host, h } = setup([ans('x')]);
    await h.reload();
    expect(host.querySelector('[data-id="x"] .answer__task')!.textContent).toBe('16 декабря · Среда звонков');
  });
});
