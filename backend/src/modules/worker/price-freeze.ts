/**
 * Price-at-booking-wins guard (blueprint §20.1 price_change_check).
 *
 * A booking stores its own price snapshot (`booked_price`) at creation
 * time. A later menu price change must never rewrite an existing booking.
 * This pure check compares a before/after snapshot of the bookings for a
 * restaurant and reports any booking whose booked_price moved.
 */

export interface BookedPriceSnapshot {
  id: string;
  bookedPrice?: number;
}

/** True when every booking kept exactly its booked_price. */
export function bookedPricesUnchanged(
  before: BookedPriceSnapshot[],
  after: BookedPriceSnapshot[],
): { unchanged: boolean; changedIds: string[] } {
  const beforeById = new Map(before.map((b) => [b.id, b.bookedPrice]));
  const changedIds: string[] = [];
  for (const row of after) {
    if (!beforeById.has(row.id)) continue; // new booking after the save — not a change
    if (beforeById.get(row.id) !== row.bookedPrice) changedIds.push(row.id);
  }
  return { unchanged: changedIds.length === 0, changedIds };
}
