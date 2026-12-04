/**
 * Walk-in queue screen (blueprint §4, §10, §11, §19 item 3).
 *
 * - Restaurant admin: the live waitlist for their own restaurant.
 * - Super admin: the live queue across every approved restaurant,
 *   with a restaurant filter.
 * - Call next (lowest waitlist number first), mark seated, mark left.
 * - Waitlist numbers and estimated waits are shown on every row.
 * - Table-ready countdown: once a party is called, they have
 *   `countdownMinutes` to arrive — default 10 minutes, the worker
 *   config value when Lane 2 exposes it (blueprint §20.1
 *   waitlist_release releases the table when the countdown hits zero).
 *   The default is a display fallback, not a policy decision.
 *
 * Role scoping: a restaurant admin passes the literal id "me" and the
 * backend resolves it from the JWT — the panel never asks for another
 * restaurant's queue (see api.ts). The queue refreshes every 30
 * seconds (the waitlist_release job runs every 30 s, §20.1) and on
 * demand with Refresh.
 */
import { useCallback, useEffect, useState } from 'react';
import type { ReactElement } from 'react';
import {
  ApiError,
  callNextWalkin,
  listAllWalkins,
  listRestaurants,
  listWalkins,
  markWalkinLeft,
  markWalkinSeated,
} from '../api';
import type { Restaurant, Walkin, WalkinStatus } from '../types';
import {
  formatDateTime,
  formatEstimatedWait,
  isActiveWalkin,
  sortWalkins,
  tableReadyCountdownText,
  walkinStatusLabel,
} from '../format';
import { styles } from '../styles';

/** Table-ready countdown in minutes — default 10 (worker config
 * value when Lane 2 exposes it; see header). */
const DEFAULT_TABLE_READY_MINUTES = 10;

/** Live refresh cadence — matches the §20.1 waitlist_release job. */
const REFRESH_MS = 30000;

type QueueFilter = 'active' | 'all' | WalkinStatus;

const QUEUE_FILTERS: { key: QueueFilter; label: string }[] = [
  { key: 'active', label: 'On the queue now' },
  { key: 'all', label: 'All today' },
  { key: 'waiting', label: 'Waiting' },
  { key: 'called', label: 'Called' },
  { key: 'ready', label: 'Table ready' },
  { key: 'seated', label: 'Seated' },
  { key: 'left', label: 'Left' },
  { key: 'expired', label: 'Expired' },
];

export default function WalkinQueue({ isSuperAdmin }: { isSuperAdmin: boolean }): ReactElement {
  const [items, setItems] = useState<Walkin[]>([]);
  const [restaurants, setRestaurants] = useState<Restaurant[]>([]);
  const [restaurantScope, setRestaurantScope] = useState<string>('all');
  const [filter, setFilter] = useState<QueueFilter>('active');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [acting, setActing] = useState(false);
  const [lastUpdated, setLastUpdated] = useState<string>('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const fetched = isSuperAdmin
        ? restaurantScope === 'all'
          ? await listAllWalkins()
          : await listWalkins(restaurantScope)
        : await listWalkins('me');
      setItems(sortWalkins(fetched));
      setLastUpdated(new Date().toLocaleTimeString('en-IN', { hour12: false }));
    } catch (err) {
      setItems([]);
      setError(err instanceof ApiError ? err.message : 'Could not load the walk-in queue');
    } finally {
      setLoading(false);
    }
  }, [isSuperAdmin, restaurantScope]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    const timer = setInterval(() => void load(), REFRESH_MS);
    return () => clearInterval(timer);
  }, [load]);

  useEffect(() => {
    if (!isSuperAdmin) return;
    listRestaurants('approved')
      .then(setRestaurants)
      .catch(() => setRestaurants([]));
  }, [isSuperAdmin]);

  const visible = items.filter((walkin) => {
    if (filter === 'active') return isActiveWalkin(walkin);
    if (filter === 'all') return true;
    return walkin.status === filter;
  });
  const activeCount = items.filter(isActiveWalkin).length;
  const nextWaiting = items.find((walkin) => walkin.status === 'waiting');

  async function runAction(action: () => Promise<Walkin>, doneMessage: string): Promise<void> {
    setActing(true);
    setError('');
    try {
      const updated = await action();
      setNotice(doneMessage);
      await load();
      void updated;
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Action failed');
    } finally {
      setActing(false);
    }
  }

  function onCallNext(): void {
    if (isSuperAdmin && restaurantScope === 'all') {
      setError('Pick one restaurant before calling the next party — the queue is per restaurant.');
      return;
    }
    if (!nextWaiting) {
      setError('Nobody is waiting — there is no next party to call.');
      return;
    }
    void runAction(
      () => callNextWalkin(nextWaiting.restaurantId, nextWaiting.id),
      `Called party #${nextWaiting.waitlistNumber} (${nextWaiting.partySize} people). They have ${DEFAULT_TABLE_READY_MINUTES} minutes to arrive.`,
    );
  }

  return (
    <section>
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

      <div style={styles.tabs} role="tablist" aria-label="Queue filter">
        <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 14 }}>
          Show
          <select
            style={styles.input}
            value={filter}
            onChange={(e) => setFilter(e.target.value as QueueFilter)}
          >
            {QUEUE_FILTERS.map((option) => (
              <option key={option.key} value={option.key}>
                {option.label}
              </option>
            ))}
          </select>
        </label>
        <button
          type="button"
          style={acting || !nextWaiting ? styles.buttonDisabled : styles.buttonApprove}
          disabled={acting || !nextWaiting}
          onClick={onCallNext}
        >
          Call next party
        </button>
        <button type="button" style={styles.buttonSecondary} onClick={() => void load()} disabled={loading}>
          Refresh
        </button>
      </div>

      <p style={styles.muted}>
        {activeCount} {activeCount === 1 ? 'party' : 'parties'} on the queue now. A called party has{' '}
        {DEFAULT_TABLE_READY_MINUTES} minutes to arrive (table-ready countdown); if they do not,
        the worker releases the table and calls the next party. The queue refreshes every 30
        seconds{lastUpdated ? ` — last updated ${lastUpdated}` : ''}.
      </p>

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
        <p style={styles.muted}>Loading walk-in queue…</p>
      ) : visible.length === 0 ? (
        <div style={styles.empty}>
          {filter === 'active'
            ? 'Nobody is waiting right now.'
            : 'No walk-ins match this filter.'}
        </div>
      ) : (
        <ul style={{ listStyle: 'none', padding: 0, margin: 0 }}>
          {visible.map((walkin) => {
            const countdown = tableReadyCountdownText(walkin, DEFAULT_TABLE_READY_MINUTES);
            const canAct = walkin.status === 'waiting' || walkin.status === 'called' || walkin.status === 'ready';
            return (
              <li key={walkin.id} style={styles.card}>
                <h3 style={styles.cardTitle}>
                  Party #{walkin.waitlistNumber} — {walkin.partySize} {walkin.partySize === 1 ? 'person' : 'people'}
                  <span style={styles.badge}>{walkinStatusLabel(walkin.status)}</span>
                </h3>
                <p style={styles.muted}>
                  {walkin.customerName ?? 'Walk-in customer'}
                  {isSuperAdmin && walkin.restaurantName ? ` · ${walkin.restaurantName}` : ''}
                  {` · Joined ${formatDateTime(walkin.joinedAt)}`}
                </p>
                <p style={styles.muted}>
                  Estimated wait: {formatEstimatedWait(walkin.estimatedWaitMinutes)}
                  {walkin.calledAt ? ` · Called ${formatDateTime(walkin.calledAt)}` : ''}
                  {walkin.seatedAt ? ` · Seated ${formatDateTime(walkin.seatedAt)}` : ''}
                </p>
                {countdown ? <p style={styles.muted}>{countdown}</p> : null}
                {canAct ? (
                  <div style={styles.row}>
                    <button
                      type="button"
                      style={acting ? styles.buttonDisabled : styles.buttonApprove}
                      disabled={acting}
                      onClick={() =>
                        void runAction(
                          () => markWalkinSeated(walkin.restaurantId, walkin.id),
                          `Party #${walkin.waitlistNumber} is seated.`,
                        )
                      }
                    >
                      Mark seated
                    </button>
                    <button
                      type="button"
                      style={acting ? styles.buttonDisabled : styles.buttonReject}
                      disabled={acting}
                      onClick={() =>
                        void runAction(
                          () => markWalkinLeft(walkin.restaurantId, walkin.id),
                          `Party #${walkin.waitlistNumber} marked as left.`,
                        )
                      }
                    >
                      Mark left
                    </button>
                  </div>
                ) : null}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
