import {
  MAX_NIGHTS,
  TAX_RATE,
  cancellationOutcome,
  computeStayPrice,
  datesBetween,
  formatCancellationPolicy,
  isValidDateString,
  parseCancellationPolicy,
} from './pricing';

describe('hotel pricing logic', () => {
  describe('TAX_RATE', () => {
    it('is 0 until Teji sets the GST rate — taxes are always a ₹0 line', () => {
      expect(TAX_RATE).toBe(0);
      const price = computeStayPrice([5000, 5000], 1);
      expect(price.taxes).toBe(0);
      expect(price.totalPrice).toBe(price.subtotal);
    });
  });

  describe('datesBetween', () => {
    it('lists every night in [checkIn, checkOut)', () => {
      expect(datesBetween('2027-02-01', '2027-02-04')).toEqual([
        '2027-02-01',
        '2027-02-02',
        '2027-02-03',
      ]);
    });

    it('rejects checkOut on or before checkIn', () => {
      expect(() => datesBetween('2027-02-04', '2027-02-04')).toThrow(
        'check-out must be after check-in',
      );
      expect(() => datesBetween('2027-02-04', '2027-02-01')).toThrow(
        'check-out must be after check-in',
      );
    });

    it('rejects bad dates and stays over the cap', () => {
      expect(() => datesBetween('2027-02-30', '2027-03-02')).toThrow('YYYY-MM-DD');
      expect(() => datesBetween('2027-01-01', '2027-05-01')).toThrow(
        `at most ${MAX_NIGHTS} nights`,
      );
    });
  });

  describe('computeStayPrice', () => {
    it('nights × rate, one rate per night', () => {
      const price = computeStayPrice([5000, 5000, 6000], 1);
      expect(price).toEqual({ nights: 3, subtotal: 16000, taxes: 0, totalPrice: 16000 });
    });

    it('multiplies the subtotal by the room count', () => {
      const price = computeStayPrice([5000, 5000], 2);
      expect(price.subtotal).toBe(20000);
      expect(price.totalPrice).toBe(20000);
    });

    it('uses per-date prices when the hotel set them', () => {
      // e.g. a weekend night at a higher rate than the base price.
      const price = computeStayPrice([4000, 7000], 1);
      expect(price.subtotal).toBe(11000);
    });

    it('rejects empty stays, zero rooms and negative rates', () => {
      expect(() => computeStayPrice([], 1)).toThrow('at least 1 night');
      expect(() => computeStayPrice([5000], 0)).toThrow('at least 1');
      expect(() => computeStayPrice([-100], 1)).toThrow('non-negative');
    });
  });

  describe('isValidDateString', () => {
    it('accepts real calendar dates only', () => {
      expect(isValidDateString('2027-02-28')).toBe(true);
      expect(isValidDateString('2027-02-30')).toBe(false);
      expect(isValidDateString('2027-2-8')).toBe(false);
      expect(isValidDateString('tomorrow')).toBe(false);
    });
  });

  describe('parseCancellationPolicy', () => {
    it('reads the nested cancellation object', () => {
      expect(
        parseCancellationPolicy({
          cancellation: { freeUntilDaysBefore: 2, partialRefundPercent: 50 },
          idRequired: true,
        }),
      ).toEqual({
        freeUntilDaysBefore: 2,
        partialRefundPercent: 50,
        noRefundAfterDaysBefore: undefined,
      });
    });

    it('reads top-level keys and ignores junk', () => {
      expect(parseCancellationPolicy({ freeUntilDaysBefore: 3 })).toEqual({
        freeUntilDaysBefore: 3,
        partialRefundPercent: undefined,
        noRefundAfterDaysBefore: undefined,
      });
      expect(parseCancellationPolicy(null)).toEqual({});
      expect(parseCancellationPolicy('free')).toEqual({});
      expect(parseCancellationPolicy({ freeUntilDaysBefore: 'soon' })).toEqual({});
    });
  });

  describe('cancellationOutcome', () => {
    const now = new Date('2027-02-01T12:00:00Z');

    it('free when cancelling outside the free window', () => {
      const result = cancellationOutcome({ freeUntilDaysBefore: 2 }, '2027-02-10', now);
      expect(result.outcome).toBe('free');
      expect(result.refundPercent).toBe(100);
    });

    it('partial inside the free window when a partial % is set', () => {
      const result = cancellationOutcome(
        { freeUntilDaysBefore: 2, partialRefundPercent: 50 },
        '2027-02-02',
        now,
      );
      expect(result.outcome).toBe('partial');
      expect(result.refundPercent).toBe(50);
    });

    it('no-refund when inside the no-refund window', () => {
      const result = cancellationOutcome(
        { freeUntilDaysBefore: 5, noRefundAfterDaysBefore: 1, partialRefundPercent: 50 },
        '2027-02-01',
        now,
      );
      expect(result.outcome).toBe('no-refund');
      expect(result.refundPercent).toBe(0);
    });

    it('no policy stored means free cancellation', () => {
      const result = cancellationOutcome({}, '2027-02-02', now);
      expect(result.outcome).toBe('free');
      expect(result.refundPercent).toBe(100);
    });
  });

  describe('formatCancellationPolicy (merge fix, Phase 5)', () => {
    it('formats a full policy into one readable line', () => {
      expect(
        formatCancellationPolicy({
          freeUntilDaysBefore: 7,
          partialRefundPercent: 50,
          noRefundAfterDaysBefore: 2,
        }),
      ).toBe(
        'Free cancellation up to 7 days before check-in. ' +
          'Partial refund 50% after that. ' +
          'No refund within 2 days of check-in.',
      );
    });

    it('uses the singular "day" for 1', () => {
      expect(formatCancellationPolicy({ freeUntilDaysBefore: 1 })).toBe(
        'Free cancellation up to 1 day before check-in.',
      );
    });

    it('returns null when the hotel stored no rule', () => {
      expect(formatCancellationPolicy({})).toBeNull();
    });
  });
});
