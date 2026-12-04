import { getISTDayAndMinutes, isOpenAt, isOpenNow, toMinutes } from './open-now';
import type { OperatingHoursRow } from './types';

function rows(
  open: string,
  close: string,
  days: number[] = [0, 1, 2, 3, 4, 5, 6],
): OperatingHoursRow[] {
  return days.map((day_of_week) => ({
    day_of_week,
    open_time: open,
    close_time: close,
    is_closed: false,
  }));
}

describe('toMinutes', () => {
  it('converts HH:MM to minutes since midnight', () => {
    expect(toMinutes('00:00')).toBe(0);
    expect(toMinutes('13:00')).toBe(780);
    expect(toMinutes('23:59')).toBe(1439);
  });
});

describe('isOpenNow — normal ranges (Moets 11:00–23:00)', () => {
  const moets = rows('11:00', '23:00');
  it('is open mid-day', () => {
    expect(isOpenNow(moets, 5, toMinutes('20:30'))).toBe(true);
  });
  it('is open at the closing minute itself', () => {
    expect(isOpenNow(moets, 5, toMinutes('23:00'))).toBe(true);
  });
  it('is closed one minute after closing', () => {
    expect(isOpenNow(moets, 5, toMinutes('23:01'))).toBe(false);
  });
  it('is closed before opening', () => {
    expect(isOpenNow(moets, 5, toMinutes('10:59'))).toBe(false);
  });
  it('respects is_closed rows', () => {
    const closed = rows('11:00', '23:00').map((r) =>
      r.day_of_week === 5 ? { ...r, is_closed: true } : r,
    );
    expect(isOpenNow(closed, 5, toMinutes('20:30'))).toBe(false);
  });
});

describe('isOpenNow — cross-midnight ranges (Dramz 13:00–01:00)', () => {
  const dramz = rows('13:00', '01:00');
  it('is open in the evening part', () => {
    expect(isOpenNow(dramz, 5, toMinutes('20:30'))).toBe(true);
  });
  it('is open at 01:00 the next morning (closing minute counts)', () => {
    expect(isOpenNow(dramz, 6, toMinutes('01:00'))).toBe(true);
  });
  it('is closed at 01:01 the next morning', () => {
    expect(isOpenNow(dramz, 6, toMinutes('01:01'))).toBe(false);
  });
  it('is closed at 00:30 when the previous day had no cross-midnight row', () => {
    const fridayOnly = rows('13:00', '01:00', [5]);
    expect(isOpenNow(fridayOnly, 5, toMinutes('00:30'))).toBe(false);
  });
});

describe('getISTDayAndMinutes / isOpenAt', () => {
  it('2026-12-04T15:00:00Z is Friday 20:30 IST — Moets open, Dramz open', () => {
    const at = new Date('2026-12-04T15:00:00Z');
    const { dayOfWeek, minutes } = getISTDayAndMinutes(at);
    expect(dayOfWeek).toBe(5);
    expect(minutes).toBe(20 * 60 + 30);
    expect(isOpenAt(rows('11:00', '23:00'), at)).toBe(true);
    expect(isOpenAt(rows('13:00', '01:00'), at)).toBe(true);
  });
  it('2026-12-04T19:30:00Z is Saturday 01:00 IST — Dramz open, Moets closed', () => {
    const at = new Date('2026-12-04T19:30:00Z');
    const { dayOfWeek, minutes } = getISTDayAndMinutes(at);
    expect(dayOfWeek).toBe(6);
    expect(minutes).toBe(60);
    expect(isOpenAt(rows('13:00', '01:00'), at)).toBe(true);
    expect(isOpenAt(rows('11:00', '23:00'), at)).toBe(false);
  });
});
