/**
 * Commission + remittance view (super admin only; blueprint §7, §10, §19
 * items 6–7). Three tabs:
 *
 * - Commissions: every commission due — driver/guide, trip/booking ref,
 *   fee (the driver/guide's own fee, the commission base — never the food
 *   bill), commission rate, commission due, status due/received/waived.
 * - Remittances: amount, bank reference, status due/approved/received,
 *   with an approve action (super admin checks the bank reference against
 *   SPG's bank account first, §7). Read from the remittance embedded on
 *   each commission — there is no separate remittances endpoint in the
 *   Phase 2 contract (see api.ts).
 * - Bookings by driver & guide: who booked, for whom, restaurant,
 *   date/time, party size, status, bill amount (§3/§7 tracking).
 *
 * The commission rate is DISPLAYED as the API returns it, with a note
 * that the rate is set by super admin. The rate-setting UI lives with
 * the admin settings service in a later phase — this view never invents
 * or edits a rate. Read-only except remittance approve.
 */
import { useCallback, useEffect, useState } from 'react';
import type { ReactElement } from 'react';
import { ApiError, approveCommission, getCommissionSettings, listAllBookings, listCommissions } from '../api';
import type { Booking, Commission, CommissionSettings, Remittance } from '../types';
import { formatCommissionRate, formatDateLong, formatPrice } from '../format';
import { styles } from '../styles';

type Tab = 'commissions' | 'remittances' | 'bookings';

const TABS: { key: Tab; label: string }[] = [
  { key: 'commissions', label: 'Commissions' },
  { key: 'remittances', label: 'Remittances' },
  { key: 'bookings', label: 'Bookings by driver & guide' },
];

interface RemittanceRow {
  remittance: Remittance;
  commission: Commission;
}

function personLabel(personType: 'driver' | 'guide' | null | undefined, name: string | null | undefined): string {
  const who = name ?? 'Name not provided';
  if (personType === 'driver') return `Driver — ${who}`;
  if (personType === 'guide') return `Guide — ${who}`;
  return who;
}

function sumAmounts(values: (number | null)[]): number {
  return values.reduce<number>((total, value) => total + (value ?? 0), 0);
}

function bookedByDriver(booking: Booking): boolean {
  return booking.channel === 'with_driver' || Boolean(booking.bookedByDriverId);
}

function bookedByGuide(booking: Booking): boolean {
  return booking.channel === 'with_guide' || Boolean(booking.bookedByGuideId);
}

/** A guest booking made by a driver/guide for their guest (§3/§7). */
function isDriverGuideBooking(booking: Booking): boolean {
  return bookedByDriver(booking) || bookedByGuide(booking);
}

export default function CommissionView({ initialTab = 'commissions' }: { initialTab?: Tab }): ReactElement {
  const [tab, setTab] = useState<Tab>(initialTab);
  const [commissions, setCommissions] = useState<Commission[]>([]);
  const [settings, setSettings] = useState<CommissionSettings | null>(null);
  const [driverBookings, setDriverBookings] = useState<Booking[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [acting, setActing] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [fetchedCommissions, fetchedSettings, allBookings] = await Promise.all([
        listCommissions(),
        getCommissionSettings(),
        listAllBookings(),
      ]);
      setCommissions(fetchedCommissions);
      setSettings(fetchedSettings);
      setDriverBookings(allBookings.filter(isDriverGuideBooking));
    } catch (err) {
      setCommissions([]);
      setSettings(null);
      setDriverBookings([]);
      setError(err instanceof ApiError ? err.message : 'Could not load commissions');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  // Keep the tab in sync when the sidebar switches Commissions/Remittances.
  useEffect(() => {
    setTab(initialTab);
  }, [initialTab]);

  async function onApproveRemittance(row: RemittanceRow): Promise<void> {
    if (!window.confirm(`Approve this remittance (${formatPrice(row.remittance.amount)} from ${personLabel(row.remittance.personType, row.remittance.personName)})? Check the bank reference against SPG's bank account first.`)) return;
    setActing(true);
    setError('');
    try {
      await approveCommission(row.commission.id);
      setNotice(`Approved the remittance from ${row.remittance.personName ?? 'the driver/guide'}.`);
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Approve failed');
    } finally {
      setActing(false);
    }
  }

  const remittances: RemittanceRow[] = commissions
    .filter((commission) => commission.remittance !== null && commission.remittance !== undefined)
    .map((commission) => ({ remittance: commission.remittance as Remittance, commission }));

  const dueTotal = sumAmounts(commissions.filter((c) => c.status === 'due').map((c) => c.commissionDue));
  const receivedTotal = sumAmounts(commissions.filter((c) => c.status === 'received').map((c) => c.commissionDue));

  // Group driver/guide bookings by the person who booked.
  const bookingsByPerson = new Map<string, { label: string; bookings: Booking[] }>();
  for (const booking of driverBookings) {
    const isDriver = bookedByDriver(booking);
    const name = isDriver ? booking.driverName : booking.guideName;
    const key = `${isDriver ? 'driver' : 'guide'}:${booking.bookedByDriverId ?? booking.bookedByGuideId ?? name ?? 'unknown'}`;
    const label = personLabel(isDriver ? 'driver' : 'guide', name);
    const group = bookingsByPerson.get(key) ?? { label, bookings: [] };
    group.bookings.push(booking);
    bookingsByPerson.set(key, group);
  }
  const personGroups = [...bookingsByPerson.values()].sort((a, b) => a.label.localeCompare(b.label));

  return (
    <section>
      <div style={styles.tabs} role="tablist" aria-label="Commissions">
        {TABS.map((item) => (
          <button
            key={item.key}
            type="button"
            role="tab"
            aria-selected={tab === item.key}
            style={tab === item.key ? styles.tabActive : styles.tab}
            onClick={() => {
              setTab(item.key);
              setNotice('');
            }}
          >
            {item.label}
          </button>
        ))}
        <button type="button" style={styles.buttonSecondary} onClick={() => void load()} disabled={loading}>
          Refresh
        </button>
      </div>

      <div style={styles.card}>
        <h3 style={{ ...styles.cardTitle, margin: 0 }}>Commission rate (Model A)</h3>
        <p style={styles.muted}>
          {settings === null
            ? 'Rate not loaded yet.'
            : `Current rate: ${formatCommissionRate(settings.commissionRate)} of the driver/guide's own fee (not the food bill).`}
        </p>
        <p style={styles.muted}>
          The rate is set by super admin. Rate changes live with the admin settings service in a later phase —
          this view only shows the configured rate, it does not change it.
        </p>
        <p style={styles.muted}>
          Due now: {formatPrice(dueTotal)} · Received: {formatPrice(receivedTotal)}
        </p>
      </div>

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
        <p style={styles.muted}>Loading commissions…</p>
      ) : tab === 'commissions' ? (
        commissions.length === 0 ? (
          <div style={styles.empty}>No commissions yet. Commissions appear when a driver/guide trip is recorded.</div>
        ) : (
          <ul style={{ listStyle: 'none', padding: 0, margin: 0 }}>
            {commissions.map((commission) => (
              <li key={commission.id} style={styles.card}>
                <h3 style={styles.cardTitle}>
                  {personLabel(commission.personType, commission.personName)}
                  <span style={styles.badge}>{commission.status}</span>
                </h3>
                <p style={styles.muted}>
                  Trip: {commission.tripId ?? 'not recorded'}
                  {commission.bookingId ? ` · Booking: ${commission.bookingId}` : ''}
                </p>
                <p style={styles.muted}>
                  Fee: {formatPrice(commission.fee)}
                  {' · '}
                  Rate: {formatCommissionRate(commission.commissionRate)}
                  {' · '}
                  Commission due: {formatPrice(commission.commissionDue)}
                </p>
                <p style={styles.muted}>
                  The commission is a % of the driver/guide&apos;s own fee — never the food bill. The
                  driver/guide keeps the fee and remits the commission to SPG.
                </p>
              </li>
            ))}
          </ul>
        )
      ) : tab === 'remittances' ? (
        remittances.length === 0 ? (
          <div style={styles.empty}>
            No remittances yet. When a driver/guide remits commission to SPG and records the bank
            reference, it appears here for approval.
          </div>
        ) : (
          <ul style={{ listStyle: 'none', padding: 0, margin: 0 }}>
            {remittances.map((row) => (
              <li key={row.remittance.id} style={styles.card}>
                <h3 style={styles.cardTitle}>
                  {personLabel(row.remittance.personType, row.remittance.personName)}
                  <span style={styles.badge}>{row.remittance.status}</span>
                </h3>
                <p style={styles.muted}>
                  Commission: {formatPrice(row.commission.commissionDue)}
                  {' · '}
                  Amount remitted: {formatPrice(row.remittance.amount)}
                </p>
                <p style={styles.muted}>
                  Bank reference: {row.remittance.bankRef ?? 'not provided'}
                  {row.remittance.remittedAt ? ` · Remitted: ${row.remittance.remittedAt}` : ''}
                  {row.remittance.approvedAt ? ` · Approved: ${row.remittance.approvedAt}` : ''}
                </p>
                {row.remittance.status === 'due' ? (
                  <div style={styles.row}>
                    <button
                      type="button"
                      style={acting ? styles.buttonDisabled : styles.buttonApprove}
                      disabled={acting}
                      onClick={() => void onApproveRemittance(row)}
                    >
                      {acting ? 'Working…' : 'Approve remittance'}
                    </button>
                  </div>
                ) : null}
              </li>
            ))}
          </ul>
        )
      ) : personGroups.length === 0 ? (
        <div style={styles.empty}>
          No guest bookings by drivers/guides yet. When a driver/guide books a table for their guest,
          the booking appears here grouped by who booked it.
        </div>
      ) : (
        personGroups.map((group) => (
          <div key={group.label} style={styles.card}>
            <h3 style={styles.cardTitle}>{group.label}</h3>
            <ul style={styles.list}>
              {group.bookings.map((booking) => (
                <li key={booking.id} style={styles.listItem}>
                  <strong>{booking.guestName ?? booking.customerName ?? 'Guest (name not provided)'}</strong>
                  {' · '}
                  {booking.restaurantName ?? 'Restaurant not recorded'}
                  {' · '}
                  {formatDateLong(booking.date)} {booking.timeSlot}
                  {' · '}
                  Party of {booking.partySize}
                  {' · '}
                  {booking.status}
                  {' · '}
                  Bill: {booking.billAmount !== null && booking.billAmount !== undefined ? formatPrice(booking.billAmount) : 'not recorded'}
                </li>
              ))}
            </ul>
          </div>
        ))
      )}
    </section>
  );
}
