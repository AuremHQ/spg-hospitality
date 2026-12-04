/**
 * Bookings screen (blueprint §19 item 2, §4, §3).
 * Date picker + three tabs Today / Upcoming / Past. Each row shows time,
 * customer name, party size, a GROUP or FIT badge, status, and (for GROUP)
 * the group contact, group size, and deposit status. A filter switches
 * between GROUP and FIT. The booking channel (§3) is shown on every row.
 *
 * Actions: confirm, cancel (with a reason), mark no-show, mark completed,
 * call the customer (through the SPG number pool — display only, no
 * dialling logic), open a booking for full details, and "New booking
 * (by phone)" — created with source=call, linked to a call_id (§19).
 *
 * Roles: super admin sees all restaurants (picker, default All) and
 * restaurant admin sees only their own — the panel calls
 * GET /bookings/restaurant/me and the backend resolves "me" from the
 * JWT to that admin's restaurant (see api.ts).
 */
import { useCallback, useEffect, useState } from 'react';
import type { ReactElement } from 'react';
import {
  ApiError,
  cancelBooking,
  completeBooking,
  confirmBooking,
  createBooking,
  listAllBookings,
  listBookings,
  listRestaurants,
  markBookingNoShow,
} from '../api';
import type { Booking, BookingChannel, BookingType, CreateBookingInput, Restaurant } from '../types';
import { addDaysIso, formatDateLong, formatPrice, todayIsoDate } from '../format';
import { styles } from '../styles';

type View = 'today' | 'upcoming' | 'past' | 'date';
type TypeFilter = 'all' | 'GROUP' | 'FIT';

const VIEWS: { key: View; label: string }[] = [
  { key: 'today', label: 'Today' },
  { key: 'upcoming', label: 'Upcoming' },
  { key: 'past', label: 'Past' },
];

const CHANNEL_LABELS: Record<BookingChannel, string> = {
  direct: 'Direct',
  with_driver: 'With driver',
  with_guide: 'With guide',
  company: 'Company',
};

function displayName(booking: Booking): string {
  return booking.customerName ?? booking.guestName ?? 'Guest (name not provided)';
}

function channelLabel(booking: Booking): string {
  if (!booking.channel) return 'Channel not recorded';
  const label = CHANNEL_LABELS[booking.channel];
  const person =
    booking.channel === 'with_driver'
      ? booking.driverName
      : booking.channel === 'with_guide'
        ? booking.guideName
        : booking.channel === 'company'
          ? booking.companyName
          : null;
  if (booking.channel === 'direct') return label;
  return person ? `${label} — ${person}` : `${label} — name not provided`;
}

function emptyMessage(view: View, pickedDate: string): string {
  if (view === 'today') return 'No bookings today';
  if (view === 'date') return `No bookings on ${formatDateLong(pickedDate)}`;
  if (view === 'upcoming') return 'No upcoming bookings';
  return 'No past bookings';
}

export default function BookingsQueue({ isSuperAdmin }: { isSuperAdmin: boolean }): ReactElement {
  const [view, setView] = useState<View>('today');
  const [pickedDate, setPickedDate] = useState(todayIsoDate());
  const [typeFilter, setTypeFilter] = useState<TypeFilter>('all');
  const [items, setItems] = useState<Booking[]>([]);
  const [restaurants, setRestaurants] = useState<Restaurant[]>([]);
  const [restaurantScope, setRestaurantScope] = useState<string>('all');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [selected, setSelected] = useState<Booking | null>(null);
  const [cancelling, setCancelling] = useState(false);
  const [reason, setReason] = useState('');
  const [calling, setCalling] = useState(false);
  const [creating, setCreating] = useState(false);
  const [acting, setActing] = useState(false);

  // New-booking (by phone) form state.
  const [formRestaurantId, setFormRestaurantId] = useState('');
  const [formGuestName, setFormGuestName] = useState('');
  const [formGuestPhone, setFormGuestPhone] = useState('');
  const [formDate, setFormDate] = useState(todayIsoDate());
  const [formTimeSlot, setFormTimeSlot] = useState('');
  const [formPartySize, setFormPartySize] = useState('2');
  const [formChannel, setFormChannel] = useState<BookingChannel>('direct');
  const [formBookingType, setFormBookingType] = useState<BookingType>('FIT');
  const [formChannelPersonName, setFormChannelPersonName] = useState('');
  const [formGroupContact, setFormGroupContact] = useState('');
  const [formGroupSize, setFormGroupSize] = useState('');
  const [formDepositAmount, setFormDepositAmount] = useState('');
  const [formSpecialRequests, setFormSpecialRequests] = useState('');
  const [formCallId, setFormCallId] = useState('');

  const today = todayIsoDate();

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    setSelected(null);
    setCancelling(false);
    setCalling(false);
    setReason('');
    try {
      const range =
        view === 'today'
          ? { date: today }
          : view === 'date'
            ? { date: pickedDate }
            : view === 'upcoming'
              ? { from: addDaysIso(today, 1), to: addDaysIso(today, 90) }
              : { from: addDaysIso(today, -90), to: addDaysIso(today, -1) };
      const fetched = isSuperAdmin
        ? restaurantScope === 'all'
          ? await listAllBookings(range)
          : await listBookings(restaurantScope, range)
        : await listBookings('me', range);
      // Filter client-side too, so the tab is right even if the server
      // ignores the date query params.
      const target = view === 'today' ? today : view === 'date' ? pickedDate : null;
      const filtered = fetched.filter((booking) => {
        if (target !== null) return booking.date === target;
        if (view === 'upcoming') return booking.date > today;
        return booking.date < today;
      });
      filtered.sort((a, b) => `${a.date} ${a.timeSlot}`.localeCompare(`${b.date} ${b.timeSlot}`));
      setItems(filtered);
    } catch (err) {
      setItems([]);
      setError(err instanceof ApiError ? err.message : 'Could not load bookings');
    } finally {
      setLoading(false);
    }
  }, [isSuperAdmin, restaurantScope, view, pickedDate, today]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    if (!isSuperAdmin) return;
    listRestaurants('approved')
      .then(setRestaurants)
      .catch(() => setRestaurants([]));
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

  const visible = items.filter(
    (booking) => typeFilter === 'all' || booking.bookingType === typeFilter,
  );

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

  function onConfirm(booking: Booking): void {
    if (!window.confirm(`Confirm the booking for ${displayName(booking)}?`)) return;
    void runAction(() => confirmBooking(booking.id), `Confirmed the booking for ${displayName(booking)}.`);
  }

  function onNoShow(booking: Booking): void {
    if (!window.confirm(`Mark the booking for ${displayName(booking)} as a no-show?`)) return;
    void runAction(() => markBookingNoShow(booking.id), `Marked the booking for ${displayName(booking)} as a no-show.`);
  }

  function onComplete(booking: Booking): void {
    if (!window.confirm(`Mark the booking for ${displayName(booking)} as completed?`)) return;
    void runAction(() => completeBooking(booking.id), `Marked the booking for ${displayName(booking)} as completed.`);
  }

  function onCancel(booking: Booking): void {
    const trimmed = reason.trim();
    if (!trimmed) {
      setError('A reason is required to cancel a booking.');
      return;
    }
    void runAction(
      () => cancelBooking(booking.id, trimmed),
      `Cancelled the booking for ${displayName(booking)}.`,
    );
  }

  function resetForm(): void {
    setFormGuestName('');
    setFormGuestPhone('');
    setFormDate(today);
    setFormTimeSlot('');
    setFormPartySize('2');
    setFormChannel('direct');
    setFormBookingType('FIT');
    setFormChannelPersonName('');
    setFormGroupContact('');
    setFormGroupSize('');
    setFormDepositAmount('');
    setFormSpecialRequests('');
    setFormCallId('');
  }

  function onCreate(): void {
    const partySize = Number(formPartySize);
    if (!formGuestName.trim() || !formDate || !formTimeSlot || !Number.isInteger(partySize) || partySize < 1) {
      setError('Guest name, date, time slot and a party size of at least 1 are required.');
      return;
    }
    if (formBookingType === 'GROUP' && !formGroupContact.trim()) {
      setError('A group booking needs one group contact person.');
      return;
    }
    const restaurantId = isSuperAdmin
      ? formRestaurantId || (restaurantScope === 'all' ? '' : restaurantScope)
      : 'me';
    if (!restaurantId) {
      setError('Pick the restaurant this phone booking is for.');
      return;
    }
    const input: CreateBookingInput = {
      restaurantId,
      guestName: formGuestName.trim(),
      guestPhone: formGuestPhone.trim() || undefined,
      date: formDate,
      timeSlot: formTimeSlot,
      partySize,
      channel: formChannel,
      bookingType: formBookingType,
      channelPersonName: formChannelPersonName.trim() || undefined,
      groupContactPerson: formGroupContact.trim() || undefined,
      groupSize: formGroupSize ? Number(formGroupSize) : undefined,
      depositAmount: formDepositAmount ? Number(formDepositAmount) : undefined,
      specialRequests: formSpecialRequests.trim() || undefined,
      callId: formCallId.trim() || undefined,
      source: 'call',
    };
    setActing(true);
    setError('');
    createBooking(input)
      .then(() => {
        setNotice(`Phone booking created for ${input.guestName} (source=call).`);
        setCreating(false);
        resetForm();
        return load();
      })
      .catch((err: unknown) => {
        setError(err instanceof ApiError ? err.message : 'Could not create the booking');
      })
      .finally(() => setActing(false));
  }

  return (
    <section>
      <div style={styles.tabs} role="tablist" aria-label="Booking period">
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
        <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 14 }}>
          Type
          <select
            style={styles.input}
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value as TypeFilter)}
          >
            <option value="all">GROUP + FIT</option>
            <option value="GROUP">GROUP only</option>
            <option value="FIT">FIT only</option>
          </select>
        </label>
        <button type="button" style={styles.buttonSecondary} onClick={() => void load()} disabled={loading}>
          Refresh
        </button>
        <button
          type="button"
          style={styles.button}
          onClick={() => {
            setCreating(!creating);
            setNotice('');
            if (!creating && isSuperAdmin && restaurantScope !== 'all') setFormRestaurantId(restaurantScope);
          }}
        >
          New booking (by phone)
        </button>
      </div>

      {isSuperAdmin ? (
        <div style={styles.tabs} aria-label="Restaurant filter">
          <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 14 }}>
            Restaurant
            <select
              style={styles.input}
              value={restaurantScope}
              onChange={(e) => {
                setRestaurantScope(e.target.value);
                setNotice('');
              }}
            >
              <option value="all">All restaurants</option>
              {restaurants.map((restaurant) => (
                <option key={restaurant.id} value={restaurant.id}>
                  {restaurant.name}
                </option>
              ))}
            </select>
          </label>
        </div>
      ) : null}

      {creating ? (
        <div style={styles.detail}>
          <h3 style={styles.detailTitle}>New booking (by phone)</h3>
          <p style={styles.muted}>
            Created with source=call. If this booking was taken on a recorded call, link its call ID below —
            the customer gets the same confirmation (push + WhatsApp) as an app booking.
          </p>
          {isSuperAdmin ? (
            <label style={styles.label}>
              Restaurant
              <select
                style={styles.input}
                value={formRestaurantId}
                onChange={(e) => setFormRestaurantId(e.target.value)}
              >
                <option value="">Pick a restaurant…</option>
                {restaurants.map((restaurant) => (
                  <option key={restaurant.id} value={restaurant.id}>
                    {restaurant.name}
                  </option>
                ))}
              </select>
            </label>
          ) : null}
          <label style={styles.label}>
            Guest name
            <input style={styles.input} value={formGuestName} onChange={(e) => setFormGuestName(e.target.value)} placeholder="Guest name" />
          </label>
          <label style={styles.label}>
            Guest phone
            <input style={styles.input} value={formGuestPhone} onChange={(e) => setFormGuestPhone(e.target.value)} placeholder="Guest phone (for confirmation)" />
          </label>
          <label style={styles.label}>
            Date
            <input type="date" style={styles.input} value={formDate} onChange={(e) => setFormDate(e.target.value)} />
          </label>
          <label style={styles.label}>
            Time slot
            <input style={styles.input} value={formTimeSlot} onChange={(e) => setFormTimeSlot(e.target.value)} placeholder="e.g. 19:30" />
          </label>
          <label style={styles.label}>
            Party size
            <input
              type="number"
              min={1}
              style={styles.input}
              value={formPartySize}
              onChange={(e) => setFormPartySize(e.target.value)}
            />
          </label>
          <label style={styles.label}>
            Channel — how is the guest coming?
            <select style={styles.input} value={formChannel} onChange={(e) => setFormChannel(e.target.value as BookingChannel)}>
              <option value="direct">Direct guest</option>
              <option value="with_driver">Guest with driver</option>
              <option value="with_guide">Guest with guide</option>
              <option value="company">Company books for its guest</option>
            </select>
          </label>
          {formChannel !== 'direct' ? (
            <label style={styles.label}>
              {formChannel === 'company' ? 'Company name' : formChannel === 'with_driver' ? 'Driver name' : 'Guide name'}
              <input
                style={styles.input}
                value={formChannelPersonName}
                onChange={(e) => setFormChannelPersonName(e.target.value)}
                placeholder={formChannel === 'company' ? 'Company name' : formChannel === 'with_driver' ? 'Driver name' : 'Guide name'}
              />
            </label>
          ) : null}
          <label style={styles.label}>
            Booking type
            <select style={styles.input} value={formBookingType} onChange={(e) => setFormBookingType(e.target.value as BookingType)}>
              <option value="FIT">FIT — free independent traveller</option>
              <option value="GROUP">GROUP — group booking</option>
            </select>
          </label>
          {formBookingType === 'GROUP' ? (
            <>
              <label style={styles.label}>
                Group contact person
                <input style={styles.input} value={formGroupContact} onChange={(e) => setFormGroupContact(e.target.value)} placeholder="One contact person for the whole group" />
              </label>
              <label style={styles.label}>
                Group size
                <input
                  type="number"
                  min={1}
                  style={styles.input}
                  value={formGroupSize}
                  onChange={(e) => setFormGroupSize(e.target.value)}
                  placeholder="Total group size"
                />
              </label>
              <label style={styles.label}>
                Deposit amount (₹)
                <input
                  type="number"
                  min={0}
                  style={styles.input}
                  value={formDepositAmount}
                  onChange={(e) => setFormDepositAmount(e.target.value)}
                  placeholder="Advance deposit, if any"
                />
              </label>
            </>
          ) : null}
          <label style={styles.label}>
            Special requests
            <input style={styles.input} value={formSpecialRequests} onChange={(e) => setFormSpecialRequests(e.target.value)} placeholder="Birthday, window seat, wheelchair access…" />
          </label>
          <label style={styles.label}>
            Call ID (optional — links this booking to the recorded call)
            <input style={styles.input} value={formCallId} onChange={(e) => setFormCallId(e.target.value)} placeholder="call_id from the call log" />
          </label>
          <div style={styles.row}>
            <button type="button" style={acting ? styles.buttonDisabled : styles.button} disabled={acting} onClick={onCreate}>
              {acting ? 'Working…' : 'Create booking'}
            </button>
            <button
              type="button"
              style={styles.buttonSecondary}
              disabled={acting}
              onClick={() => {
                setCreating(false);
                resetForm();
              }}
            >
              Cancel
            </button>
          </div>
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
        <p style={styles.muted}>Loading bookings…</p>
      ) : visible.length === 0 ? (
        <div style={styles.empty}>
          {typeFilter === 'all' ? emptyMessage(view, pickedDate) : `No ${typeFilter} bookings ${view === 'today' ? 'today' : view === 'date' ? `on ${formatDateLong(pickedDate)}` : view === 'upcoming' ? 'upcoming' : 'in the past'}.`}
        </div>
      ) : (
        <ul style={{ listStyle: 'none', padding: 0, margin: 0 }}>
          {visible.map((booking) => (
            <li key={booking.id} style={styles.card}>
              <h3 style={styles.cardTitle}>
                {booking.timeSlot} · {displayName(booking)}
                <span style={styles.badge}>{booking.bookingType ?? 'Type not recorded'}</span>
                <span style={styles.badge}>{booking.status}</span>
              </h3>
              <p style={styles.muted}>
                {formatDateLong(booking.date)}
                {isSuperAdmin && booking.restaurantName ? ` · ${booking.restaurantName}` : ''}
                {' · '}
                Party of {booking.partySize}
              </p>
              <p style={styles.muted}>{channelLabel(booking)}</p>
              {booking.bookingType === 'GROUP' ? (
                <p style={styles.muted}>
                  Group contact: {booking.groupContactPerson ?? 'not provided'}
                  {' · '}
                  Group size: {booking.groupSize ?? 'not provided'}
                  {' · '}
                  Deposit: {booking.depositAmount !== null && booking.depositAmount !== undefined ? formatPrice(booking.depositAmount) : 'none recorded'}
                  {` (${booking.depositStatus ?? 'status not recorded'})`}
                </p>
              ) : null}
              <div style={styles.row}>
                <button
                  type="button"
                  style={styles.buttonSecondary}
                  onClick={() => {
                    setSelected(booking);
                    setCancelling(false);
                    setCalling(false);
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
            {displayName(selected)} · {formatDateLong(selected.date)} {selected.timeSlot}
          </h3>
          <dl>
            <dt><strong>Status</strong></dt>
            <dd style={styles.muted}>{selected.status}</dd>
            <dt><strong>Channel</strong></dt>
            <dd style={styles.muted}>{channelLabel(selected)}</dd>
            <dt><strong>Type</strong></dt>
            <dd style={styles.muted}>{selected.bookingType ?? 'Not recorded'}</dd>
            <dt><strong>Party size</strong></dt>
            <dd style={styles.muted}>{selected.partySize}</dd>
            {selected.restaurantName ? (
              <>
                <dt><strong>Restaurant</strong></dt>
                <dd style={styles.muted}>{selected.restaurantName}</dd>
              </>
            ) : null}
            {selected.customerPhone ?? selected.guestPhone ? (
              <>
                <dt><strong>Guest phone</strong></dt>
                <dd style={styles.muted}>{selected.customerPhone ?? selected.guestPhone}</dd>
              </>
            ) : null}
            {selected.areaPreference ? (
              <>
                <dt><strong>Table area preference</strong></dt>
                <dd style={styles.muted}>{selected.areaPreference}</dd>
              </>
            ) : null}
            {selected.specialRequests ? (
              <>
                <dt><strong>Special requests</strong></dt>
                <dd style={styles.muted}>{selected.specialRequests}</dd>
              </>
            ) : null}
            {selected.bookingType === 'GROUP' ? (
              <>
                <dt><strong>Group contact</strong></dt>
                <dd style={styles.muted}>{selected.groupContactPerson ?? 'Not provided'}</dd>
                <dt><strong>Group size</strong></dt>
                <dd style={styles.muted}>{selected.groupSize ?? 'Not provided'}</dd>
                <dt><strong>Group rate / package</strong></dt>
                <dd style={styles.muted}>{selected.groupRate ?? 'Not set'}</dd>
                <dt><strong>Deposit</strong></dt>
                <dd style={styles.muted}>
                  {selected.depositAmount !== null && selected.depositAmount !== undefined
                    ? `${formatPrice(selected.depositAmount)} (${selected.depositStatus ?? 'status not recorded'})`
                    : 'No deposit recorded'}
                </dd>
                {selected.approvalNeeded ? (
                  <>
                    <dt><strong>Approval</strong></dt>
                    <dd style={styles.muted}>Needs restaurant approval before confirmation</dd>
                  </>
                ) : null}
              </>
            ) : null}
            <dt><strong>Source</strong></dt>
            <dd style={styles.muted}>
              {selected.source ?? 'Not recorded'}
              {selected.callId ? ` · call ${selected.callId}` : ''}
            </dd>
            {selected.bookedPrice !== null && selected.bookedPrice !== undefined ? (
              <>
                <dt><strong>Price at booking</strong></dt>
                <dd style={styles.muted}>{formatPrice(selected.bookedPrice)}</dd>
              </>
            ) : null}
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
            <button
              type="button"
              style={styles.buttonSecondary}
              onClick={() => {
                setCalling(!calling);
                setNotice('');
              }}
            >
              Call customer
            </button>
          </div>

          {calling ? (
            <div style={{ marginTop: 16 }}>
              <h4 style={{ margin: '0 0 8px' }}>Call the customer — SPG number pool</h4>
              <p style={styles.muted}>
                {selected.customerPhone ?? selected.guestPhone
                  ? `Guest phone: ${selected.customerPhone ?? selected.guestPhone}.`
                  : 'No guest phone on this booking.'}{' '}
                Calls go through the SPG pool (one pooled number per restaurant, booking calls
                separate from support calls) and are recorded. This panel only shows the
                number — dialling happens from the phone system, not from here.
              </p>
            </div>
          ) : null}

          {cancelling ? (
            <div>
              <label style={styles.label} htmlFor="booking-cancel-reason">
                Reason for cancellation
              </label>
              <textarea
                id="booking-cancel-reason"
                style={styles.textarea}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="e.g. Guest asked to cancel — rebooked for next week"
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
