/**
 * Hotel approval queue (super admin) — Phase 5, blueprint §8, §10, §19.
 * Mirrors RestaurantQueue.tsx exactly: tabs Pending / Approved /
 * Rejected — all three read the same endpoint with a different
 * ?status= value. Approved + Rejected are read-only. Pending items
 * open a detail view with Approve / Reject (reason required).
 * Rows show the first photo, name, address, star rating and
 * amenities; the detail adds check-in/check-out times and policies.
 */
import { useCallback, useEffect, useState } from 'react';
import type { ReactElement } from 'react';
import {
  ApiError,
  approveHotel,
  listHotels,
  rejectHotel,
} from '../api';
import type { Hotel, HotelStatus } from '../types';
import {
  formatAmenities,
  formatCheckInOutTime,
  formatPolicies,
  formatStarRating,
  isRenderablePhotoUrl,
} from '../format';
import { styles } from '../styles';

const TABS: { key: HotelStatus; label: string }[] = [
  { key: 'pending', label: 'Pending' },
  { key: 'approved', label: 'Approved' },
  { key: 'rejected', label: 'Rejected' },
];

export default function HotelsQueue(): ReactElement {
  const [status, setStatus] = useState<HotelStatus>('pending');
  const [items, setItems] = useState<Hotel[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [selected, setSelected] = useState<Hotel | null>(null);
  const [rejecting, setRejecting] = useState(false);
  const [reason, setReason] = useState('');
  const [acting, setActing] = useState(false);

  const load = useCallback(async (nextStatus: HotelStatus) => {
    setLoading(true);
    setError('');
    setSelected(null);
    setRejecting(false);
    setReason('');
    try {
      setItems(await listHotels(nextStatus));
    } catch (err) {
      setItems([]);
      setError(err instanceof ApiError ? err.message : 'Could not load hotels');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load(status);
  }, [status, load]);

  function pickTab(next: HotelStatus): void {
    setNotice('');
    setStatus(next);
  }

  async function onApprove(item: Hotel): Promise<void> {
    if (!window.confirm(`Approve "${item.name}"? It will become visible to customers.`)) return;
    setActing(true);
    setError('');
    try {
      await approveHotel(item.id);
      setNotice(`Approved "${item.name}".`);
      await load(status);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Approve failed');
    } finally {
      setActing(false);
    }
  }

  async function onReject(item: Hotel): Promise<void> {
    const trimmed = reason.trim();
    if (!trimmed) {
      setError('A reason is required to reject a listing.');
      return;
    }
    setActing(true);
    setError('');
    try {
      await rejectHotel(item.id, trimmed);
      setNotice(`Rejected "${item.name}".`);
      await load(status);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Reject failed');
    } finally {
      setActing(false);
    }
  }

  function firstPhoto(item: Hotel): string | null {
    const photo = item.photos?.[0];
    return isRenderablePhotoUrl(photo) ? photo : null;
  }

  return (
    <section>
      <div style={styles.tabs} role="tablist" aria-label="Hotel status">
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
        <p style={styles.muted}>Loading hotels…</p>
      ) : items.length === 0 ? (
        <div style={styles.empty}>
          {status === 'pending'
            ? 'No hotels waiting for approval. New listings will appear here.'
            : `No ${status} hotels.`}
        </div>
      ) : (
        <ul style={{ listStyle: 'none', padding: 0, margin: 0 }}>
          {items.map((item) => {
            const photo = firstPhoto(item);
            return (
              <li key={item.id} style={styles.card}>
                {photo ? (
                  <img src={photo} alt="" style={{ width: '100%', maxWidth: 320, borderRadius: 8, display: 'block', marginBottom: 8 }} />
                ) : null}
                <h3 style={styles.cardTitle}>
                  {item.name}
                  <span style={styles.badge}>{item.status}</span>
                </h3>
                <p style={styles.muted}>{item.address}</p>
                <p style={styles.muted}>{formatStarRating(item.starRating)}</p>
                <p style={styles.muted}>{formatAmenities(item.amenities)}</p>
                <button type="button" style={styles.buttonSecondary} onClick={() => { setSelected(item); setRejecting(false); setReason(''); setNotice(''); }}>
                  {selected?.id === item.id ? 'Hide details' : 'View details'}
                </button>
              </li>
            );
          })}
        </ul>
      )}

      {selected ? (
        <div style={styles.detail}>
          <h3 style={styles.detailTitle}>{selected.name}</h3>
          {firstPhoto(selected) ? (
            <img src={firstPhoto(selected) as string} alt="" style={{ width: '100%', maxWidth: 480, borderRadius: 8, display: 'block', marginBottom: 8 }} />
          ) : null}
          <dl>
            <dt><strong>Address</strong></dt>
            <dd style={styles.muted}>{selected.address}</dd>
            <dt><strong>Star rating</strong></dt>
            <dd style={styles.muted}>{formatStarRating(selected.starRating)}</dd>
            <dt><strong>Amenities</strong></dt>
            <dd style={styles.muted}>{formatAmenities(selected.amenities)}</dd>
            <dt><strong>Check-in</strong></dt>
            <dd style={styles.muted}>{formatCheckInOutTime(selected.checkInTime, 'Check-in')}</dd>
            <dt><strong>Check-out</strong></dt>
            <dd style={styles.muted}>{formatCheckInOutTime(selected.checkOutTime, 'Check-out')}</dd>
            <dt><strong>Policies</strong></dt>
            <dd style={styles.muted}>{formatPolicies(selected.policies)}</dd>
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
                  <label style={styles.label} htmlFor="hotel-reject-reason">
                    Reason for rejection (sent to the hotel)
                  </label>
                  <textarea
                    id="hotel-reject-reason"
                    style={styles.textarea}
                    value={reason}
                    onChange={(e) => setReason(e.target.value)}
                    placeholder="e.g. Fire safety certificate missing"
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
