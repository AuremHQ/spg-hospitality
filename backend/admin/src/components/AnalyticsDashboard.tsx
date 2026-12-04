/**
 * Analytics dashboard (blueprint §14 item 13): bookings, revenue,
 * occupancy, call volumes, notification delivery rates.
 *
 * - Super admin: the whole platform. Restaurant admin: only their
 *   own restaurant (the 'me' resolution the backend provides).
 * - The dashboard tries the ASSUMED Lane 2 endpoint
 *   GET /admin/analytics (see api.ts); when it is not live yet it
 *   falls back to client-side aggregation from the verified bookings
 *   / payments / calls / hotel endpoints. Notification delivery rates
 *   come only from the server endpoint — the fallback shows "not
 *   reported yet", never invented numbers. Occupancy is room-nights
 *   booked / available across the approved hotels (super admin only).
 */
import { useCallback, useEffect, useState } from 'react';
import type { ReactElement } from 'react';
import { ApiError, getAnalytics } from '../api';
import type { AnalyticsSummary } from '../types';
import { addDaysIso, formatDeliveryRate, formatPrice, todayIsoDate } from '../format';
import { styles } from '../styles';

export default function AnalyticsDashboard({ isSuperAdmin }: { isSuperAdmin: boolean }): ReactElement {
  const [from, setFrom] = useState(() => addDaysIso(todayIsoDate(), -6));
  const [to, setTo] = useState(() => todayIsoDate());
  const [summary, setSummary] = useState<AnalyticsSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      setSummary(await getAnalytics(isSuperAdmin ? 'all' : 'me', from, to));
    } catch (err) {
      setSummary(null);
      setError(err instanceof ApiError ? err.message : 'Could not load analytics');
    } finally {
      setLoading(false);
    }
  }, [from, to, isSuperAdmin]);

  useEffect(() => {
    void load();
  }, [load]);

  function figure(label: string, value: string): ReactElement {
    return (
      <div style={styles.card}>
        <h3 style={{ ...styles.cardTitle, margin: 0 }}>{label}</h3>
        <p style={{ ...styles.muted, fontSize: 20 }}>{value}</p>
      </div>
    );
  }

  return (
    <section>
      <div style={styles.card}>
        <div style={styles.row}>
          <label style={{ ...styles.label, margin: 0 }}>
            From
            <input
              style={styles.input}
              type="date"
              value={from}
              onChange={(e) => setFrom(e.target.value)}
            />
          </label>
          <label style={{ ...styles.label, margin: 0 }}>
            To
            <input
              style={styles.input}
              type="date"
              value={to}
              onChange={(e) => setTo(e.target.value)}
            />
          </label>
          <button
            type="button"
            style={loading ? styles.buttonDisabled : styles.button}
            disabled={loading}
            onClick={() => void load()}
          >
            {loading ? 'Loading…' : 'Show analytics'}
          </button>
        </div>
        <p style={styles.muted}>
          {isSuperAdmin
            ? 'Platform view — every restaurant and hotel.'
            : 'Your restaurant only — the backend resolves your restaurant from your sign-in.'}
        </p>
      </div>

      {error ? (
        <p style={styles.error}>
          {error}{' '}
          <button type="button" style={styles.buttonSecondary} onClick={() => void load()}>
            Retry
          </button>
        </p>
      ) : null}

      {loading ? (
        <p style={styles.muted}>Loading analytics…</p>
      ) : summary === null ? (
        <div style={styles.empty}>Analytics could not be loaded.</div>
      ) : (
        <div>
          {figure('Bookings', summary.bookings?.toString() ?? 'Not reported')}
          {summary.bookingsConfirmed !== null && summary.bookingsConfirmed !== undefined
            ? figure('Confirmed bookings', summary.bookingsConfirmed.toString())
            : null}
          {summary.bookingsCancelled !== null && summary.bookingsCancelled !== undefined
            ? figure('Cancelled bookings', summary.bookingsCancelled.toString())
            : null}
          {figure('Revenue recorded', formatPrice(summary.revenueRecorded))}
          {figure('Revenue confirmed', formatPrice(summary.revenueConfirmed))}
          {figure(
            'Occupancy',
            summary.occupancyPct === null || summary.occupancyPct === undefined
              ? 'Not reported'
              : `${summary.occupancyPct}%` +
                  (summary.roomNightsBooked !== null && summary.roomNightsBooked !== undefined
                    ? ` (${summary.roomNightsBooked} of ${summary.roomNightsAvailable ?? '?'} room-nights)`
                    : ''),
          )}
          {figure('Calls', summary.callsTotal?.toString() ?? 'Not reported')}
          {summary.callsConnected !== null && summary.callsConnected !== undefined
            ? figure('Calls connected', summary.callsConnected.toString())
            : null}
          {summary.callsMissed !== null && summary.callsMissed !== undefined
            ? figure('Calls missed', summary.callsMissed.toString())
            : null}

          <h3 style={styles.cardTitle}>Notification delivery rates</h3>
          {summary.notifications === null || summary.notifications === undefined ? (
            <div style={styles.empty}>
              Delivery rates not reported yet — they come from the analytics endpoint once Lane 2
              exposes it. Nothing is shown here until then.
            </div>
          ) : summary.notifications.length === 0 ? (
            <div style={styles.empty}>No notifications sent in this range.</div>
          ) : (
            <ul style={{ listStyle: 'none', padding: 0, margin: 0 }}>
              {summary.notifications.map((channel) => (
                <li key={channel.channel} style={styles.card}>
                  <p style={styles.muted}>{formatDeliveryRate(channel)}</p>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </section>
  );
}
