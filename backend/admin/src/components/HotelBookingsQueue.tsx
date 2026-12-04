/**
 * Hotel bookings screen (blueprint §8, §11, §19 hotel admin screen 4).
 * Mirrors BookingsQueue.tsx: date picker + three tabs Today /
 * Upcoming / Past. Hotel meaning of the tabs (a stay spans days, so
 * the tabs are stay-based, not single-date based):
 *   Today    — stays in house today (check-in <= today < check-out)
 *   Upcoming — check-in after today
 *   Past     — checked out (check-out <= today)
 * Picking a date shows stays in house on that date. Each row shows
 * check-in/check-out dates, nights, guest name, room type, rooms,
 * guests, total price, status and payment route.
 *
 * Actions: confirm, cancel (with a reason), mark no-show, mark
 * completed. There is no "New booking (by phone)" for hotels — the
 * blueprint §19 hotel screens list only the four actions above.
 *
 * Roles: super admin sees all hotels (picker, default All) and
 * hotel admin sees only their own — the panel calls
 * GET /hotel-bookings/hotel/me and the backend resolves "me" from
 * the JWT to that admin's hotel (see api.ts).
 */
import { useCallback, useEffect, useState } from 'react';
import type { ReactElement } from 'react';
import {
  ApiError,
  cancelHotelBooking,
  completeHotelBooking,
  confirmHotelBooking,
  listAllHotelBookings,
  listHotelBookings,
  listHotels,
  markHotelBookingNoShow,
} from '../api';
import type { Hotel, HotelBooking } from '../types';
import {
  addDaysIso,
  formatDateLong,
  formatNights,
  formatPrice,
  isStayingOnDate,
  sortHotelBookings,
  todayIsoDate,
} from '../format';
import { styles } from '../styles';

type View = 'today' | 'upcoming' | 'past' | 'date';

const VIEWS: { key: View; label: string }[] = [
  { key: 'today', label: 'Today' },
  { key: 'upcoming', label: 'Upcoming' },
  { key: 'past', label: 'Past' },
];

function displayName(booking: HotelBooking): string {
  return booking.customerName ?? booking.guestName ?? 'Guest (name not provided)';
}

function emptyMessage(view: View, pickedDate: string): string {
  if (view === 'today') return 'No guests in house today';
  if (view === 'date') return `No stays on ${formatDateLong(pickedDate)}`;
  if (view === 'upcoming') return 'No upcoming stays';
  return 'No past stays';
}

export default function HotelBookingsQueue({ isSuperAdmin }: { isSuperAdmin: boolean }): ReactElement {
  const [view, setView] = useState<View>('today');
  const [pickedDate, setPickedDate] = useState(todayIsoDate());
  const [items, setItems] = useState<HotelBooking[]>([]);
  const [hotels, setHotels] = useState<Hotel[]>([]);
  const [hotelScope, setHotelScope] = useState<string>('all');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [selected, setSelected] = useState<HotelBooking | null>(null);
  const [cancelling, setCancelling] = useState(false);
  const [reason, setReason] = useState('');
  const [acting, setActing] = useState(false);

  const today = todayIsoDate();

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    setSelected(null);
    setCancelling(false);
    setReason('');
    try {
      // Wide window so client-side filtering is right even if the
      // server ignores the from/to params (same convention as
      // BookingsQueue): 90 days back, 180 days forward.
      const range = { from: addDaysIso(today, -90), to: addDaysIso(today, 180) };
      const fetched = isSuperAdmin
        ? hotelScope === 'all'
          ? await listAllHotelBookings(range)
          : await listHotelBookings(hotelScope, range)
        : await listHotelBookings('me', range);
      // Filter client-side too, so the tab is right even if the server
      // ignores the date query params.
      const target = view === 'today' ? today : view === 'date' ? pickedDate : null;
      const filtered = fetched.filter((booking) => {
        if (target !== null) return isStayingOnDate(booking.checkIn, booking.checkOut, target);
        if (view === 'upcoming') return booking.checkIn > today;
        return booking.checkOut <= today;
      });
      setItems(sortHotelBookings(filtered));
    } catch (err) {
      setItems([]);
      setError(err instanceof ApiError ? err.message : 'Could not load hotel bookings');
    } finally {
      setLoading(false);
    }
  }, [isSuperAdmin, hotelScope, view, pickedDate, today]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    if (!isSuperAdmin) return;
    listHotels('approved')
      .then(setHotels)
      .catch(() => setHotels([]));
  }, [isSuperAdmin]);

  function pickView(next: View): void {
    setNotice('');
    setView(next);
    if (next === 'today') setPickedDate(today);
  }

  function pickDate(value: string): void {
    setNotice('');
    setPickedDate(value);
    setView('date');
  }

  async function runAction(action: () => Promise<unknown>, doneMessage: string): Promise<void> {
    setActing(true);
    setError('');
    try {
      await action();
      setNotice(doneMessage);
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Action failed');
    } finally {
      setActing(false);
    }
  }

  function onConfirm(booking: HotelBooking): void {
    if (!window.confirm(`Confirm the stay for ${displayName(booking)}?`)) return;
    void runAction(() => confirmHotelBooking(booking.id), `Confirmed the stay for ${displayName(booking)}.`);
  }

  function onNoShow(booking: HotelBooking): void {
    if (!window.confirm(`Mark the stay for ${displayName(booking)} as a no-show?`)) return;
    void runAction(() => markHotelBookingNoShow(booking.id), `Marked the stay for ${displayName(booking)} as a no-show.`);
  }

  function onComplete(booking: HotelBooking): void {
    if (!window.confirm(`Mark the stay for ${displayName(booking)} as completed?`)) return;
    void runAction(() => completeHotelBooking(booking.id), `Marked the stay for ${displayName(booking)} as completed.`);
  }

  function onCancel(booking: HotelBooking): void {
    const trimmed = reason.trim();
    if (!trimmed) {
      setError('A reason is required to cancel a booking.');
      return;
    }
    void runAction(
      () => cancelHotelBooking(booking.id, trimmed),
      `Cancelled the stay for ${displayName(booking)}.`,
    );
  }

  return (
    <section>
      <div style={styles.tabs} role="tablist" aria-label="Stay period">
        {VIEWS.map((tab) => (
          <button
            key={tab.key}
            type="button"
            role="tab"
            aria-selected={view === tab.key}
            style={view === tab.key ? styles.tabActive : styles.tab}
            onClick={() => pickView(tab.key)}
          >
            {tab.label}
          </button>
        ))}
        <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 14 }}>
          Date
          <input
            type="date"
            style={styles.input}
            value={pickedDate}
            onChange={(e) => pickDate(e.target.value)}
          />
        </label>
        <button type="button" style={styles.buttonSecondary} onClick={() => void load()} disabled={loading}>
          Refresh
        </button>
      </div>

      {isSuperAdmin ? (
        <div style={styles.tabs} aria-label="Hotel filter">
          <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 14 }}>
            Hotel
            <select
              style={styles.input}
              value={hotelScope}
              onChange={(e) => {
                setHotelScope(e.target.value);
                setNotice('');
              }}
            >
              <option value="all">All hotels</option>
              {hotels.map((hotel) => (
                <option key={hotel.id} value={hotel.id}>
                  {hotel.name}
                </option>
              ))}
            </select>
          </label>
        </div>
      ) : null}

      {notice ? <p style={styles.ok}>{notice}</p> : null}
      {error ? (
        <p style={styles.error}>
          {error}{' '}
          <button type="button" style={styles.buttonSecondary} onClick={() => void load()}>
            Retry
          </button>
        </p>
      ) : null}

      {loading ? (
        <p style={styles.muted}>Loading hotel bookings…</p>
      ) : items.length === 0 ? (
        <div style={styles.empty}>{emptyMessage(view, pickedDate)}</div>
      ) : (
        <ul style={{ listStyle: 'none', padding: 0, margin: 0 }}>
          {items.map((booking) => (
            <li key={booking.id} style={styles.card}>
              <h3 style={styles.cardTitle}>
                {displayName(booking)}
                <span style={styles.badge}>{booking.status}</span>
              </h3>
              <p style={styles.muted}>
                {formatDateLong(booking.checkIn)} → {formatDateLong(booking.checkOut)}
                {' · '}
                {formatNights(booking.checkIn, booking.checkOut)}
                {isSuperAdmin && booking.hotelName ? ` · ${booking.hotelName}` : ''}
              </p>
              <p style={styles.muted}>
                {booking.roomType ?? 'Room type not recorded'}
                {' · '}
                {booking.rooms} room{booking.rooms === 1 ? '' : 's'}
                {' · '}
                {booking.guests} guest{booking.guests === 1 ? '' : 's'}
                {' · '}
                {formatPrice(booking.totalPrice)}
              </p>
              <p style={styles.muted}>
                Payment route: {booking.paymentRoute ?? 'not recorded'}
              </p>
              <div style={styles.row}>
                <button
                  type="button"
                  style={styles.buttonSecondary}
                  onClick={() => {
                    setSelected(booking);
                    setCancelling(false);
                    setReason('');
                    setNotice('');
                  }}
                >
                  {selected?.id === booking.id ? 'Hide details' : 'View details'}
                </button>
                {booking.status === 'pending' ? (
                  <button type="button" style={acting ? styles.buttonDisabled : styles.buttonApprove} disabled={acting} onClick={() => onConfirm(booking)}>
                    Confirm
                  </button>
                ) : null}
                {booking.status === 'confirmed' ? (
                  <button type="button" style={acting ? styles.buttonDisabled : styles.buttonApprove} disabled={acting} onClick={() => onComplete(booking)}>
                    Mark completed
                  </button>
                ) : null}
                {booking.status === 'pending' || booking.status === 'confirmed' ? (
                  <button type="button" style={acting ? styles.buttonDisabled : styles.buttonSecondary} disabled={acting} onClick={() => onNoShow(booking)}>
                    Mark no-show
                  </button>
                ) : null}
              </div>
            </li>
          ))}
        </ul>
      )}

      {selected ? (
        <div style={styles.detail}>
          <h3 style={styles.detailTitle}>
            {displayName(selected)} · {formatDateLong(selected.checkIn)} → {formatDateLong(selected.checkOut)}
          </h3>
          <dl>
            <dt><strong>Status</strong></dt>
            <dd style={styles.muted}>{selected.status}</dd>
            {selected.hotelName ? (
              <>
                <dt><strong>Hotel</strong></dt>
                <dd style={styles.muted}>{selected.hotelName}</dd>
              </>
            ) : null}
            <dt><strong>Room type</strong></dt>
            <dd style={styles.muted}>{selected.roomType ?? 'Not recorded'}</dd>
            <dt><strong>Rooms</strong></dt>
            <dd style={styles.muted}>{selected.rooms}</dd>
            <dt><strong>Guests</strong></dt>
            <dd style={styles.muted}>{selected.guests}</dd>
            <dt><strong>Nights</strong></dt>
            <dd style={styles.muted}>{formatNights(selected.checkIn, selected.checkOut)}</dd>
            <dt><strong>Total price</strong></dt>
            <dd style={styles.muted}>{formatPrice(selected.totalPrice)}</dd>
            <dt><strong>Payment route</strong></dt>
            <dd style={styles.muted}>
              {selected.paymentRoute ?? 'Not recorded — §8 payment route is an open question (QR-direct assumed)'}
            </dd>
            {selected.cancellationReason ? (
              <>
                <dt><strong>Cancellation reason</strong></dt>
                <dd style={styles.muted}>{selected.cancellationReason}</dd>
              </>
            ) : null}
          </dl>

          <div style={styles.row}>
            {selected.status === 'pending' ? (
              <button type="button" style={acting ? styles.buttonDisabled : styles.buttonApprove} disabled={acting} onClick={() => onConfirm(selected)}>
                {acting ? 'Working…' : 'Confirm'}
              </button>
            ) : null}
            {selected.status === 'confirmed' ? (
              <button type="button" style={acting ? styles.buttonDisabled : styles.buttonApprove} disabled={acting} onClick={() => onComplete(selected)}>
                {acting ? 'Working…' : 'Mark completed'}
              </button>
            ) : null}
            {selected.status === 'pending' || selected.status === 'confirmed' ? (
              <>
                <button type="button" style={acting ? styles.buttonDisabled : styles.buttonSecondary} disabled={acting} onClick={() => onNoShow(selected)}>
                  Mark no-show
                </button>
                {!cancelling ? (
                  <button type="button" style={styles.buttonReject} disabled={acting} onClick={() => setCancelling(true)}>
                    Cancel booking
                  </button>
                ) : null}
              </>
            ) : null}
          </div>

          {cancelling ? (
            <div>
              <label style={styles.label} htmlFor="hotel-booking-cancel-reason">
                Reason for cancellation
              </label>
              <textarea
                id="hotel-booking-cancel-reason"
                style={styles.textarea}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="e.g. Guest asked to cancel — rebooked for next month"
              />
              <div style={styles.row}>
                <button type="button" style={acting ? styles.buttonDisabled : styles.buttonReject} disabled={acting} onClick={() => onCancel(selected)}>
                  {acting ? 'Working…' : 'Confirm cancellation'}
                </button>
                <button type="button" style={styles.buttonSecondary} disabled={acting} onClick={() => { setCancelling(false); setReason(''); }}>
                  Back
                </button>
              </div>
            </div>
          ) : null}
        </div>
      ) : null}
    </section>
  );
}
