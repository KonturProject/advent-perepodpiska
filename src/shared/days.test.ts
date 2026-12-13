import { describe, test, expect } from 'vitest';
import { DAYS, WEEKS, FIRST_DAY, weekdayShort, dayLabel, weekLabel, isAvailable } from './days';

describe('дни календаря', () => {
  test('12 будних дней с 14 по 29 декабря, недели в том же порядке', () => {
    expect(DAYS).toEqual([
      '2026-12-14', '2026-12-15', '2026-12-16', '2026-12-17', '2026-12-18',
      '2026-12-21', '2026-12-22', '2026-12-23', '2026-12-24', '2026-12-25',
      '2026-12-28', '2026-12-29',
    ]);
    expect(WEEKS.flat()).toEqual([...DAYS]);
    expect(WEEKS.map((w) => w.length)).toEqual([5, 5, 2]);
    expect(FIRST_DAY).toBe('2026-12-14');
  });

  test('подписи дней и недель', () => {
    expect(weekdayShort('2026-12-14')).toBe('пн');
    expect(weekdayShort('2026-12-18')).toBe('пт');
    expect(weekdayShort('2026-12-29')).toBe('вт');
    expect(dayLabel('2026-12-29')).toBe('29 декабря');
    expect(dayLabel('2026-12-14')).toBe('14 декабря');
    expect(weekLabel(0)).toBe('14–18 декабря');
    expect(weekLabel(1)).toBe('21–25 декабря');
    expect(weekLabel(2)).toBe('28–29 декабря');
  });
});

describe('доступность окна', () => {
  test('сегодняшний заполненный день открыт', () => {
    expect(isAvailable('2026-12-16', '2026-12-16', true)).toBe(true);
  });
  test('завтрашний день закрыт', () => {
    expect(isAvailable('2026-12-17', '2026-12-16', true)).toBe(false);
  });
  test('незаполненный прошедший день закрыт', () => {
    expect(isAvailable('2026-12-14', '2026-12-16', false)).toBe(false);
  });
  test('после конца календаря открыты все заполненные', () => {
    expect(isAvailable('2026-12-29', '2027-01-10', true)).toBe(true);
  });
});

describe('ручное открытие', () => {
  test('координатор открыл будущий день вручную — он доступен', () => {
    expect(isAvailable('2026-12-17', '2026-12-16', true, true)).toBe(true);
  });
  test('без названия не открывается даже вручную', () => {
    expect(isAvailable('2026-12-17', '2026-12-16', false, true)).toBe(false);
  });
});
