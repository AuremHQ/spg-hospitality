import {
  dateStringTransformer,
  isOpenNow,
  isValidDateString,
  isValidTimeSlot,
  sameDay,
  toDateString,
} from './date.util';

describe('date.util — Open now (cross-midnight)', () => {
  const at = (hhmm: string): Date => {
    const [h, m] = hhmm.split(':').map(Number);
    const d = new Date();
    d.setHours(h, m, 0, 0);
    return d;
  };

  it('Dramz 13:00–01:00 is open at 01:00 and closed at 02:00', () => {
    const ranges = [{ openTime: '13:00', closeTime: '01:00', isClosed: false }];
    // 01:00 IST: use a fixed UTC date where IST is 01:00 -> 19:30 UTC previous day.
    const oneAmIst = new Date('2026-12-04T19:30:00Z');
    const twoAmIst = new Date('2026-12-04T20:30:00Z');
    expect(isOpenNow(ranges, oneAmIst)).toBe(true);
    expect(isOpenNow(ranges, twoAmIst)).toBe(false);
  });

  it('a normal 11:00–23:00 range is closed at 01:00', () => {
    const ranges = [{ openTime: '11:00', closeTime: '23:00', isClosed: false }];
    expect(isOpenNow(ranges, new Date('2026-12-04T19:30:00Z'))).toBe(false);
  });

  it('a closed day is never open', () => {
    const ranges = [{ openTime: null, closeTime: null, isClosed: true }];
    expect(isOpenNow(ranges, at('12:00'))).toBe(false);
  });

  it('validates time slots and dates', () => {
    expect(isValidTimeSlot('19:30')).toBe(true);
    expect(isValidTimeSlot('24:00')).toBe(false);
    expect(isValidTimeSlot('7:30')).toBe(false);
    expect(isValidDateString('2026-12-05')).toBe(true);
    expect(isValidDateString('2026-13-05')).toBe(false);
    expect(isValidDateString('05/12/2026')).toBe(false);
  });
});

describe('date.util — Postgres date columns return Date objects (Item 3)', () => {
  it('toDateString passes strings through and formats Dates', () => {
    expect(toDateString('2026-12-10')).toBe('2026-12-10');
    expect(toDateString(new Date('2026-12-10T00:00:00.000Z'))).toBe('2026-12-10');
    expect(toDateString(null)).toBeNull();
    expect(toDateString(undefined)).toBeUndefined();
  });

  it('sameDay matches a Date row against a request date string', () => {
    expect(sameDay(new Date('2026-12-10T00:00:00.000Z'), '2026-12-10')).toBe(true);
    expect(sameDay(new Date('2026-12-10T00:00:00.000Z'), '2026-12-11')).toBe(false);
    expect(sameDay('2026-12-10', '2026-12-10')).toBe(true);
  });

  it('dateStringTransformer normalises both directions', () => {
    expect(dateStringTransformer.from(new Date('2026-12-10T00:00:00.000Z'))).toBe('2026-12-10');
    expect(dateStringTransformer.from('2026-12-10')).toBe('2026-12-10');
    expect(dateStringTransformer.to('2026-12-10')).toBe('2026-12-10');
    expect(dateStringTransformer.to(new Date('2026-12-10T00:00:00.000Z'))).toBe('2026-12-10');
  });
});
