import { bookedPricesUnchanged } from './price-freeze';

describe('bookedPricesUnchanged', () => {
  it('passes when every booked_price is untouched', () => {
    const before = [
      { id: 'b-1', bookedPrice: 2500 },
      { id: 'b-2', bookedPrice: undefined },
    ];
    expect(bookedPricesUnchanged(before, [...before])).toEqual({
      unchanged: true,
      changedIds: [],
    });
  });

  it('flags a booking whose booked_price moved', () => {
    expect(
      bookedPricesUnchanged(
        [{ id: 'b-1', bookedPrice: 2500 }],
        [{ id: 'b-1', bookedPrice: 3000 }],
      ),
    ).toEqual({ unchanged: false, changedIds: ['b-1'] });
  });

  it('ignores bookings created after the snapshot', () => {
    expect(
      bookedPricesUnchanged(
        [{ id: 'b-1', bookedPrice: 2500 }],
        [
          { id: 'b-1', bookedPrice: 2500 },
          { id: 'b-2', bookedPrice: 1000 },
        ],
      ),
    ).toEqual({ unchanged: true, changedIds: [] });
  });
});
