import type { OperatingHoursRow } from '../../discovery/logic/types';
import {
  LARGE_GROUP_THRESHOLD,
  computeBookedPrice,
  freeTableCount,
  generateSlotsForDay,
  isLargeGroup,
  isPastDate,
  isSlotWithinHours,
  isValidDateString,
  isValidTimeSlot,
  pickTable,
  todayIST,
  validateChannel,
  type TableSummary,
} from './availability';

function hours(open: string, close: string, days: number[]): OperatingHoursRow[] {
  return days.map((day_of_week) => ({
    restaurant_id: 'r-1',
    day_of_week,
    open_time: open,
    close_time: close,
    is_closed: false,
  }));
}

function table(
  id: string,
  seats: number,
  area = 'indoor',
  extra: Partial<TableSummary> = {},
): TableSummary {
  return { id, seats, area, walkinHold: false, status: 'free', ...extra };
}

describe('date / time-slot validation', () => {
  it('accepts a real calendar date, rejects bad shapes and impossible dates', () => {
    expect(isValidDateString('2026-12-05')).toBe(true);
    expect(isValidDateString('2026-2-5')).toBe(false);
    expect(isValidDateString('2026-13-01')).toBe(false);
    expect(isValidDateString('2026-02-30')).toBe(false);
    expect(isValidDateString('tomorrow')).toBe(false);
  });

  it('today in IST is a valid date string', () => {
    expect(isValidDateString(todayIST())).toBe(true);
  });

  it('a past date is past, today and tomorrow are not', () => {
    expect(isPastDate('2026-12-04', '2026-12-05')).toBe(true);
    expect(isPastDate('2026-12-05', '2026-12-05')).toBe(false);
    expect(isPastDate('2026-12-06', '2026-12-05')).toBe(false);
  });

  it('accepts HH:MM 24-hour slots, rejects the rest', () => {
    expect(isValidTimeSlot('19:00')).toBe(true);
    expect(isValidTimeSlot('00:30')).toBe(true);
    expect(isValidTimeSlot('23:59')).toBe(true);
    expect(isValidTimeSlot('24:00')).toBe(false);
    expect(isValidTimeSlot('7:00')).toBe(false);
    expect(isValidTimeSlot('19:00-20:00')).toBe(false);
    expect(isValidTimeSlot('7pm')).toBe(false);
  });
});

describe('generateSlotsForDay', () => {
  it('generates hourly slots inside opening hours, never at closing time', () => {
    const slots = generateSlotsForDay(hours('12:00', '23:00', [5]), 5);
    expect(slots[0]).toBe('12:00');
    expect(slots[slots.length - 1]).toBe('22:00');
    expect(slots).toHaveLength(11);
    expect(slots).not.toContain('23:00');
  });

  it('handles cross-midnight hours: evening part from today, early part from yesterday', () => {
    // Dramz-style 13:00–01:00 every day.
    const rows = hours('13:00', '01:00', [0, 1, 2, 3, 4, 5, 6]);
    const friday = generateSlotsForDay(rows, 5);
    expect(friday).toContain('13:00');
    expect(friday).toContain('23:00');
    expect(friday).toContain('00:00');
    expect(friday).not.toContain('01:00');
    expect(friday).toHaveLength(12);
  });

  it('returns no slots on a closed day', () => {
    const rows: OperatingHoursRow[] = [
      {
        restaurant_id: 'r-1',
        day_of_week: 5,
        open_time: '12:00',
        close_time: '23:00',
        is_closed: true,
      },
    ];
    expect(generateSlotsForDay(rows, 5)).toEqual([]);
  });

  it('isSlotWithinHours agrees with the generated slots', () => {
    const rows = hours('12:00', '23:00', [5]);
    expect(isSlotWithinHours(rows, 5, '19:00')).toBe(true);
    expect(isSlotWithinHours(rows, 5, '23:00')).toBe(false);
    expect(isSlotWithinHours(rows, 5, '11:00')).toBe(false);
  });
});

describe('pickTable', () => {
  const tables = [
    table('t-8', 8, 'rooftop'),
    table('t-2', 2),
    table('t-4', 4),
    table('t-6', 6, 'indoor', { walkinHold: true }),
    table('t-held', 4, 'indoor', { status: 'held' }),
  ];

  it('picks the smallest table that fits — a party of 2 never takes the 8-seater', () => {
    expect(pickTable(tables, new Set(), 2)?.id).toBe('t-2');
    expect(pickTable(tables, new Set(), 3)?.id).toBe('t-4');
  });

  it('skips walk-in-held and held tables even when they fit', () => {
    // t-6 (6 seats) is walk-in-held and t-held (4 seats) is held; a party of
    // 6 takes the free 8-seater, and with that booked nothing is left.
    expect(pickTable(tables, new Set(), 6)?.id).toBe('t-8');
    expect(pickTable(tables, new Set(['t-8']), 6)).toBeNull();
  });

  it('skips tables already booked for the slot', () => {
    expect(pickTable(tables, new Set(['t-2', 't-4']), 2)?.id).toBe('t-8');
  });

  it('honours an area preference as a hard filter', () => {
    expect(pickTable(tables, new Set(), 2, 'rooftop')?.id).toBe('t-8');
    expect(pickTable(tables, new Set(), 2, 'bar')).toBeNull();
  });

  it('returns null when nothing fits', () => {
    expect(pickTable(tables, new Set(), 9)).toBeNull();
  });
});

describe('freeTableCount', () => {
  it('counts total minus booked minus held', () => {
    const tables = [table('a', 2), table('b', 4, 'indoor', { walkinHold: true }), table('c', 4)];
    expect(freeTableCount(tables, new Set(['a']))).toBe(1);
    expect(freeTableCount(tables, new Set())).toBe(2);
  });
});

describe('validateChannel', () => {
  it('direct needs nothing', () => {
    expect(validateChannel('direct', {})).toBeNull();
  });

  it('with_driver needs driverId + guest name/phone', () => {
    expect(validateChannel('with_driver', {})).toMatch(/Guest name/);
    expect(validateChannel('with_driver', { driverId: 'd-1' })).toMatch(/Guest name/);
    expect(validateChannel('with_driver', { guestName: 'Asha', guestPhone: '9811000000' })).toMatch(
      /driverId/,
    );
    expect(
      validateChannel('with_driver', {
        driverId: 'd-1',
        guestName: 'Asha',
        guestPhone: '9811000000',
      }),
    ).toBeNull();
  });

  it('with_guide needs guideId + guest name/phone', () => {
    expect(validateChannel('with_guide', { guideId: 'g-1' })).toMatch(/Guest name/);
    expect(
      validateChannel('with_guide', {
        guideId: 'g-1',
        guestName: 'Asha',
        guestPhone: '9811000000',
      }),
    ).toBeNull();
  });

  it('company needs companyId + guest name/phone', () => {
    expect(validateChannel('company', { guestName: 'Asha', guestPhone: '9811000000' })).toMatch(
      /companyId/,
    );
    expect(
      validateChannel('company', { companyId: 'c-1', guestName: 'Asha', guestPhone: '9811000000' }),
    ).toBeNull();
  });
});

describe('computeBookedPrice', () => {
  it('GROUP snapshots the group rate, FIT snapshots price_for_two', () => {
    expect(computeBookedPrice('GROUP', 15000, 2000)).toBe(15000);
    expect(computeBookedPrice('FIT', undefined, 2000)).toBe(2000);
  });

  it('never invents a price — null when unknown', () => {
    expect(computeBookedPrice('GROUP', undefined, 2000)).toBeNull();
    expect(computeBookedPrice('FIT', undefined, null)).toBeNull();
    expect(computeBookedPrice('FIT', undefined, undefined)).toBeNull();
  });
});

describe('large-group warning', () => {
  it('warns at the threshold, not below it', () => {
    expect(LARGE_GROUP_THRESHOLD).toBe(8);
    expect(isLargeGroup(7)).toBe(false);
    expect(isLargeGroup(8)).toBe(true);
    expect(isLargeGroup(20)).toBe(true);
  });
});
