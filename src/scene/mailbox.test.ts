// @vitest-environment jsdom
import { describe, test, expect, beforeEach } from 'vitest';
import { activeTasks, mountMailbox } from './mailbox';
import { memoryStorage } from './seen';
import type { Calendar, OpenDay, PublicDay, Submission } from '../shared/types';

const open = (date: string, task: string | null = null): OpenDay => ({ date, state: 'open', title: `День ${date.slice(8)}`, emoji: '🎄', image: null, text: '', task });
const locked = (date: string): PublicDay => ({ date, state: 'locked' });
const cal = (days: PublicDay[]): Calendar => ({ today: '2026-12-17', now: '', days });

test('задания: только открытые дни с заданием, новые первыми', () => {
  const days = [open('2026-12-14', 'фото'), open('2026-12-15'), open('2026-12-16', 'ID звонка'), locked('2026-12-17')];
  expect(activeTasks(days).map((d) => d.date)).toEqual(['2026-12-16', '2026-12-14']);
});

describe('ящик на странице', () => {
  beforeEach(() => document.body.replaceChildren());

  function setup(days: PublicDay[], submit: (s: Submission) => Promise<{ id: string }> = async () => ({ id: '1' })) {
    const layer = document.createElement('div');
    const mailbox = document.createElement('button');
    document.body.append(layer, mailbox);
    const storage = memoryStorage();
    const sent: Submission[] = [];
    const h = mountMailbox({ layer, mailbox }, { submit: (s) => { sent.push(s); return submit(s); }, storage });
    h.update(cal(days));
    return { layer, mailbox, storage, sent, h };
  }

  function fill(form: HTMLFormElement, o: { name?: string; group?: string; text?: string; branch?: boolean } = {}) {
    form.querySelector<HTMLInputElement>('[name=name]')!.value = o.name ?? 'Анна Петрова';
    form.querySelector<HTMLInputElement>('[name=group]')!.value = o.group ?? '5';
    form.querySelector<HTMLTextAreaElement>('[name=text]')!.value = o.text ?? 'ID 12345';
    if (o.branch !== false) form.querySelector<HTMLInputElement>('[name=branch]')!.checked = true;
  }
  const submitForm = (form: HTMLFormElement) => form.dispatchEvent(new Event('submit', { cancelable: true }));
  const flush = () => new Promise((r) => setTimeout(r, 0));

  test('нет открытых заданий — нет маркера, клик показывает облачко', () => {
    const { mailbox, layer } = setup([open('2026-12-14'), locked('2026-12-15')]);
    expect(mailbox.classList.contains('mailbox--task')).toBe(false);
    mailbox.click();
    expect(document.querySelector('dialog.letter')?.hasAttribute('open') ?? false).toBe(false);
    expect(layer.textContent).toContain('Сегодня заданий нет');
  });

  test('есть задание — маркер и форма по клику', () => {
    const { mailbox } = setup([open('2026-12-14', 'фото ёлки')]);
    expect(mailbox.classList.contains('mailbox--task')).toBe(true);
    mailbox.click();
    expect(document.querySelector('dialog.letter')!.hasAttribute('open')).toBe(true);
  });

  test('пустое имя — не отправляем, ошибка у поля', async () => {
    const { h, sent } = setup([open('2026-12-14', 'фото')]);
    h.openForm();
    const form = document.querySelector<HTMLFormElement>('dialog.letter form')!;
    fill(form, { name: ' ' });
    submitForm(form);
    await flush();
    expect(sent).toHaveLength(0);
    expect(form.querySelector('[data-error-for=name]')!.textContent).toBe('Напишите имя и фамилию');
  });

  test('без ответа и без фото — не отправляем', async () => {
    const { h, sent } = setup([open('2026-12-14', 'фото')]);
    h.openForm();
    const form = document.querySelector<HTMLFormElement>('dialog.letter form')!;
    fill(form, { text: '' });
    submitForm(form);
    await flush();
    expect(sent).toHaveLength(0);
    expect(form.querySelector('[data-error-for=text]')!.textContent).toBe('Напишите ответ или добавьте фото');
  });

  test('двойная отправка, пока сервер думает, — одно письмо', async () => {
    let release!: (v: { id: string }) => void;
    const { h, sent } = setup([open('2026-12-14', 'фото')], () => new Promise((r) => { release = r; }));
    h.openForm('2026-12-14');
    const form = document.querySelector<HTMLFormElement>('dialog.letter form')!;
    fill(form);
    submitForm(form);
    await flush();
    submitForm(form);
    await flush();
    expect(sent).toHaveLength(1);
    expect(sent[0]).toEqual({ date: '2026-12-14', name: 'Анна Петрова', branch: 'Калуга', group: '5', text: 'ID 12345', photos: [] });
    release({ id: '1' });
    await flush();
  });

  test('после отправки профиль запоминается и подставляется в новое письмо', async () => {
    const { h, storage } = setup([open('2026-12-14', 'фото')]);
    h.openForm();
    const form = document.querySelector<HTMLFormElement>('dialog.letter form')!;
    fill(form);
    submitForm(form);
    await flush();
    await flush();
    expect(JSON.parse(storage.getItem('advent.profile')!)).toEqual({ name: 'Анна Петрова', branch: 'Калуга', group: '5' });
    expect(form.querySelector<HTMLTextAreaElement>('[name=text]')!.value).toBe('');
    expect(form.querySelector<HTMLInputElement>('[name=name]')!.value).toBe('Анна Петрова');
  });

  test('нет связи — письмо остаётся в форме и понятное сообщение', async () => {
    const { ApiError } = await import('../shared/api');
    const { h } = setup([open('2026-12-14', 'фото')], async () => { throw new ApiError('network'); });
    h.openForm();
    const form = document.querySelector<HTMLFormElement>('dialog.letter form')!;
    fill(form);
    submitForm(form);
    await flush();
    await flush();
    expect(form.querySelector('.letter__status')!.textContent).toBe('Не получилось отправить — проверьте интернет и попробуйте ещё раз');
    expect(form.querySelector<HTMLTextAreaElement>('[name=text]')!.value).toBe('ID 12345');
    expect(document.querySelector('dialog.letter')!.hasAttribute('open')).toBe(true);
  });
});
