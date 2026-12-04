/**
 * Reports (blueprint §10, §14 item 11): payments per restaurant per
 * day, average bill, method split, disputed payments. Read-only
 * tables with date filters.
 *
 * There is no server reports endpoint in the Phase 5 base, so the
 * report is aggregated client-side from the VERIFIED payment
 * endpoints (see getPaymentsReport in api.ts). Super admin sees every
 * restaurant; a restaurant admin sees only their own restaurant
 * ('me'). The date range is capped at 31 days — one payment-list
 * call per day is already heavy.
 */
import { useCallback, useEffect, useState } from 'react';
import type { ReactElement } from 'react';
import { ApiError, getPaymentsReport, listRestaurants } from '../api';
import type { ReportRow, Restaurant } from '../types';
import { addDaysIso, formatAverageBill, formatMethodSplit, formatPrice, todayIsoDate } from '../format';
import { styles } from '../styles';

const MAX_RANGE_DAYS = 31;

export default function ReportsView({ isSuperAdmin }: { isSuperAdmin: boolean }): ReactElement {
  const [from, setFrom] = useState(() => addDaysIso(todayIsoDate(), -6));
  const [to, setTo] = useState(() => todayIsoDate());
  const [restaurantId, setRestaurantId] = useState('');
  const [restaurants, setRestaurants] = useState<Restaurant[]>([]);
  const [rows, setRows] = useState<ReportRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!isSuperAdmin) return;
    let cancelled = false;
    listRestaurants('approved')
      .then((fetched) => {
        if (!cancelled) setRestaurants(fetched);
      })
      .catch(() => {
        if (!cancelled) setRestaurants([]);
      });
    return () => {
      cancelled = true;
    };
  }, [isSuperAdmin]);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const scope = isSuperAdmin ? restaurantId || undefined : 'me';
      setRows(await getPaymentsReport(from, to, scope));
    } catch (err) {
      setRows([]);
      setError(err instanceof ApiError ? err.message : 'Could not load the report');
    } finally {
      setLoading(false);
    }
  }, [from, to, restaurantId, isSuperAdmin]);

  useEffect(() => {
    void load();
  }, [load]);

  const rangeDays = Math.round(
    (new Date(`${to}T00:00:00Z`).getTime() - new Date(`${from}T00:00:00Z`).getTime()) / 86400000,
  ) + 1;
  const rangeTooLong = Number.isFinite(rangeDays) && rangeDays > MAX_RANGE_DAYS;

  const totals = rows.reduce(
    (sum, row) => ({
      recorded: sum.recorded + row.recordedTotal,
      confirmed: sum.confirmed + row.confirmedTotal,
      payments: sum.payments + row.paymentCount,
      disputed: sum.disputed + row.disputedCount,
    }),
    { recorded: 0, confirmed: 0, payments: 0, disputed: 0 },
  );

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
          {isSuperAdmin ? (
            <label style={{ ...styles.label, margin: 0 }}>
              Restaurant
              <select
                style={styles.input}
                value={restaurantId}
                onChange={(e) => setRestaurantId(e.target.value)}
              >
                <option value="">All restaurants</option>
                {restaurants.map((restaurant) => (
                  <option key={restaurant.id} value={restaurant.id}>
                    {restaurant.name}
                  </option>
                ))}
              </select>
            </label>
          ) : null}
          <button
            type="button"
            style={loading || rangeTooLong ? styles.buttonDisabled : styles.button}
            disabled={loading || rangeTooLong}
            onClick={() => void load()}
          >
            {loading ? 'Loading…' : 'Run report'}
          </button>
        </div>
        {rangeTooLong ? (
          <p style={styles.error}>
            The range is {rangeDays} days — keep it to {MAX_RANGE_DAYS} days or fewer.
          </p>
        ) : null}
        <p style={styles.muted}>
          Read-only. Payments per restaurant per day, from the recorded payment lists — average
          bill is the mean of CONFIRMED payments only.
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
        <p style={styles.muted}>Loading report…</p>
      ) : rows.length === 0 ? (
        <div style={styles.empty}>No payments recorded in this range.</div>
      ) : (
        <div>
          <div style={styles.card}>
            <h3 style={{ ...styles.cardTitle, margin: 0 }}>Range totals</h3>
            <p style={styles.muted}>
              Recorded: {formatPrice(totals.recorded)}
              {' · '}
              Confirmed: {formatPrice(totals.confirmed)}
              {' · '}
              Payments: {totals.payments}
              {' · '}
              Disputed: {totals.disputed}
            </p>
          </div>
          <ul style={{ listStyle: 'none', padding: 0, margin: 0 }}>
            {rows.map((row) => (
              <li key={`${row.date}|${row.restaurantId}`} style={styles.card}>
                <h3 style={styles.cardTitle}>
                  {row.restaurantName}
                  <span style={styles.badge}>{row.date}</span>
                </h3>
                <p style={styles.muted}>
                  Recorded: {formatPrice(row.recordedTotal)}
                  {' · '}
                  Confirmed: {formatPrice(row.confirmedTotal)}
                  {' · '}
                  Payments: {row.paymentCount}
                  {' · '}
                  Average bill: {formatAverageBill(row.averageBill)}
                </p>
                <p style={styles.muted}>Method split: {formatMethodSplit(row.methodSplit)}</p>
                {row.disputedCount > 0 ? (
                  <p style={styles.error}>
                    Disputed: {row.disputedCount} payment{row.disputedCount === 1 ? '' : 's'} (
                    {formatPrice(row.disputedTotal)}) — see the Disputes screen.
                  </p>
                ) : (
                  <p style={styles.muted}>Disputed: none</p>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
