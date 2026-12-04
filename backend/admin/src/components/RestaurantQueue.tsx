/**
 * Restaurant approval queue (super admin).
 * Tabs: Pending / Approved / Rejected — all three read the same endpoint
 * with a different ?status= value. Approved + Rejected are read-only.
 * Pending items open a detail view with Approve / Reject (reason required).
 */
import { useCallback, useEffect, useState } from 'react';
import type { ReactElement } from 'react';
import {
  ApiError,
  approveRestaurant,
  listRestaurants,
  rejectRestaurant,
} from '../api';
import type { Restaurant, RestaurantStatus } from '../types';
import { formatHoursSummary, formatPriceForTwo, formatRating } from '../format';
import { styles } from '../styles';

const TABS: { key: RestaurantStatus; label: string }[] = [
  { key: 'pending', label: 'Pending' },
  { key: 'approved', label: 'Approved' },
  { key: 'rejected', label: 'Rejected' },
];

export default function RestaurantQueue(): ReactElement {
  const [status, setStatus] = useState<RestaurantStatus>('pending');
  const [items, setItems] = useState<Restaurant[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [selected, setSelected] = useState<Restaurant | null>(null);
  const [rejecting, setRejecting] = useState(false);
  const [reason, setReason] = useState('');
  const [acting, setActing] = useState(false);

  const load = useCallback(async (nextStatus: RestaurantStatus) => {
    setLoading(true);
    setError('');
    setSelected(null);
    setRejecting(false);
    setReason('');
    try {
      setItems(await listRestaurants(nextStatus));
    } catch (err) {
      setItems([]);
      setError(err instanceof ApiError ? err.message : 'Could not load restaurants');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load(status);
  }, [status, load]);

  function pickTab(next: RestaurantStatus): void {
    setNotice('');
    setStatus(next);
  }

  async function onApprove(item: Restaurant): Promise<void> {
    if (!window.confirm(`Approve "${item.name}"? It will become visible to customers.`)) return;
    setActing(true);
    setError('');
    try {
      await approveRestaurant(item.id);
      setNotice(`Approved "${item.name}".`);
      await load(status);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Approve failed');
    } finally {
      setActing(false);
    }
  }

  async function onReject(item: Restaurant): Promise<void> {
    const trimmed = reason.trim();
    if (!trimmed) {
      setError('A reason is required to reject a listing.');
      return;
    }
    setActing(true);
    setError('');
    try {
      await rejectRestaurant(item.id, trimmed);
      setNotice(`Rejected "${item.name}".`);
      await load(status);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Reject failed');
    } finally {
      setActing(false);
    }
  }

  return (
    <section>
      <div style={styles.tabs} role="tablist" aria-label="Restaurant status">
        {TABS.map((tab) => (
          <button
            key={tab.key}
            type="button"
            role="tab"
            aria-selected={status === tab.key}
            style={status === tab.key ? styles.tabActive : styles.tab}
            onClick={() => pickTab(tab.key)}
          >
            {tab.label}
          </button>
        ))}
        <button type="button" style={styles.buttonSecondary} onClick={() => void load(status)} disabled={loading}>
          Refresh
        </button>
      </div>

      {notice ? <p style={styles.ok}>{notice}</p> : null}
      {error ? (
        <p style={styles.error}>
          {error}{' '}
          <button type="button" style={styles.buttonSecondary} onClick={() => void load(status)}>
            Retry
          </button>
        </p>
      ) : null}

      {loading ? (
        <p style={styles.muted}>Loading restaurants…</p>
      ) : items.length === 0 ? (
        <div style={styles.empty}>
          {status === 'pending'
            ? 'No restaurants waiting for approval. New listings will appear here.'
            : `No ${status} restaurants.`}
        </div>
      ) : (
        <ul style={{ listStyle: 'none', padding: 0, margin: 0 }}>
          {items.map((item) => (
            <li key={item.id} style={styles.card}>
              <h3 style={styles.cardTitle}>
                {item.name}
                <span style={styles.badge}>{item.status}</span>
              </h3>
              <p style={styles.muted}>{item.address}</p>
              <p style={styles.muted}>
                {item.cuisine} · {formatPriceForTwo(item.priceForTwo)} · {formatRating(item.rating)}
              </p>
              <button type="button" style={styles.buttonSecondary} onClick={() => { setSelected(item); setRejecting(false); setReason(''); setNotice(''); }}>
                {selected?.id === item.id ? 'Hide details' : 'View details'}
              </button>
            </li>
          ))}
        </ul>
      )}

      {selected ? (
        <div style={styles.detail}>
          <h3 style={styles.detailTitle}>{selected.name}</h3>
          <dl>
            <dt><strong>Address</strong></dt>
            <dd style={styles.muted}>{selected.address}</dd>
            <dt><strong>Cuisine</strong></dt>
            <dd style={styles.muted}>{selected.cuisine}</dd>
            <dt><strong>Price</strong></dt>
            <dd style={styles.muted}>{formatPriceForTwo(selected.priceForTwo)}</dd>
            <dt><strong>Rating</strong></dt>
            <dd style={styles.muted}>{formatRating(selected.rating)}</dd>
            <dt><strong>Hours</strong></dt>
            <dd style={styles.muted}>{formatHoursSummary(selected.operatingHours)}</dd>
            <dt><strong>Status</strong></dt>
            <dd style={styles.muted}>{selected.status}</dd>
          </dl>

          {status === 'pending' ? (
            <>
              <div style={styles.row}>
                <button type="button" style={acting ? styles.buttonDisabled : styles.buttonApprove} disabled={acting} onClick={() => void onApprove(selected)}>
                  {acting ? 'Working…' : 'Approve'}
                </button>
                {!rejecting ? (
                  <button type="button" style={styles.buttonReject} disabled={acting} onClick={() => setRejecting(true)}>
                    Reject
                  </button>
                ) : null}
              </div>
              {rejecting ? (
                <div>
                  <label style={styles.label} htmlFor="reject-reason">
                    Reason for rejection (sent to the restaurant)
                  </label>
                  <textarea
                    id="reject-reason"
                    style={styles.textarea}
                    value={reason}
                    onChange={(e) => setReason(e.target.value)}
                    placeholder="e.g. FSSAI licence number missing"
                  />
                  <div style={styles.row}>
                    <button type="button" style={acting ? styles.buttonDisabled : styles.buttonReject} disabled={acting} onClick={() => void onReject(selected)}>
                      {acting ? 'Working…' : 'Confirm rejection'}
                    </button>
                    <button type="button" style={styles.buttonSecondary} disabled={acting} onClick={() => { setRejecting(false); setReason(''); }}>
                      Cancel
                    </button>
                  </div>
                </div>
              ) : null}
            </>
          ) : (
            <p style={styles.muted}>This list is read-only — {status} listings cannot be changed from here.</p>
          )}
        </div>
      ) : null}
    </section>
  );
}
