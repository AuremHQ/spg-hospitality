/**
 * Handicrafts approval queue (super admin only; blueprint §4, §11,
 * §19). Stores are listed for approval (pending / approved /
 * rejected); opening a store shows its items and its partner
 * discounts (flat % / flat amount, with redemptions count).
 *
 * Endpoints are the ASSUMED Lane 2 contract in api.ts (not in the
 * Phase 5 base — verify at merge). Owner contact is hidden — the
 * panel never shows a full owner phone/email.
 */
import { useCallback, useEffect, useState } from 'react';
import type { ReactElement } from 'react';
import {
  ApiError,
  approveHandicraftStore,
  listHandicraftItems,
  listHandicraftStores,
  listPartnerDiscounts,
  rejectHandicraftStore,
} from '../api';
import type { HandicraftItem, HandicraftStore, HandicraftStoreStatus, PartnerDiscount } from '../types';
import { formatPrice, isRenderablePhotoUrl, sortHandicraftStores } from '../format';
import { styles } from '../styles';

const STATUSES: { key: HandicraftStoreStatus; label: string }[] = [
  { key: 'pending', label: 'Pending approval' },
  { key: 'approved', label: 'Approved' },
  { key: 'rejected', label: 'Rejected' },
];

export default function HandicraftsQueue(): ReactElement {
  const [status, setStatus] = useState<HandicraftStoreStatus>('pending');
  const [stores, setStores] = useState<HandicraftStore[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [acting, setActing] = useState(false);
  const [openStoreId, setOpenStoreId] = useState<string | null>(null);
  const [items, setItems] = useState<HandicraftItem[]>([]);
  const [discounts, setDiscounts] = useState<PartnerDiscount[]>([]);
  const [detailLoading, setDetailLoading] = useState(false);
  const [rejectReason, setRejectReason] = useState<Record<string, string>>({});

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      setStores(sortHandicraftStores(await listHandicraftStores(status)));
    } catch (err) {
      setStores([]);
      setError(err instanceof ApiError ? err.message : 'Could not load handicraft stores');
    } finally {
      setLoading(false);
    }
  }, [status]);

  useEffect(() => {
    void load();
  }, [load]);

  async function onOpenStore(store: HandicraftStore): Promise<void> {
    if (openStoreId === store.id) {
      setOpenStoreId(null);
      return;
    }
    setOpenStoreId(store.id);
    setDetailLoading(true);
    setError('');
    try {
      const [fetchedItems, fetchedDiscounts] = await Promise.all([
        listHandicraftItems(store.id),
        listPartnerDiscounts(store.id),
      ]);
      setItems(fetchedItems);
      setDiscounts(fetchedDiscounts);
    } catch (err) {
      setItems([]);
      setDiscounts([]);
      setError(err instanceof ApiError ? err.message : 'Could not load this store’s items and discounts');
    } finally {
      setDetailLoading(false);
    }
  }

  async function onApprove(store: HandicraftStore): Promise<void> {
    if (!window.confirm(`Approve the handicraft store "${store.name}"? It becomes visible to customers.`)) return;
    setActing(true);
    setError('');
    try {
      await approveHandicraftStore(store.id);
      setNotice(`Approved "${store.name}".`);
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Approve failed');
    } finally {
      setActing(false);
    }
  }

  async function onReject(store: HandicraftStore): Promise<void> {
    const reason = (rejectReason[store.id] ?? '').trim();
    if (!reason) {
      setError('A reason is required to reject — the store owner sees it.');
      return;
    }
    if (!window.confirm(`Reject the handicraft store "${store.name}"? Reason: ${reason}`)) return;
    setActing(true);
    setError('');
    try {
      await rejectHandicraftStore(store.id, reason);
      setNotice(`Rejected "${store.name}".`);
      setRejectReason((current) => ({ ...current, [store.id]: '' }));
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Reject failed');
    } finally {
      setActing(false);
    }
  }

  return (
    <section>
      <div style={styles.tabs} role="tablist" aria-label="Handicraft stores">
        {STATUSES.map((item) => (
          <button
            key={item.key}
            type="button"
            role="tab"
            aria-selected={status === item.key}
            style={status === item.key ? styles.tabActive : styles.tab}
            onClick={() => {
              setStatus(item.key);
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

      <p style={styles.muted}>
        Handicraft stores (§4) are approved by super admin before they appear to customers. Open a
        store to see its items and partner discounts.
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
        <p style={styles.muted}>Loading handicraft stores…</p>
      ) : stores.length === 0 ? (
        <div style={styles.empty}>No handicraft stores {status} right now.</div>
      ) : (
        <ul style={{ listStyle: 'none', padding: 0, margin: 0 }}>
          {stores.map((store) => (
            <li key={store.id} style={styles.card}>
              <h3 style={styles.cardTitle}>
                {store.name}
                <span style={styles.badge}>{store.status}</span>
              </h3>
              <p style={styles.muted}>{store.address}</p>
              {store.photos?.length ? (
                <p style={styles.muted}>
                  Photos: {store.photos.filter((photo) => isRenderablePhotoUrl(photo)).length} of{' '}
                  {store.photos.length} listed
                </p>
              ) : null}
              {store.rejectionReason ? <p style={styles.muted}>Rejection reason: {store.rejectionReason}</p> : null}
              <div style={styles.row}>
                <button
                  type="button"
                  style={styles.buttonSecondary}
                  onClick={() => void onOpenStore(store)}
                  disabled={detailLoading && openStoreId === store.id}
                >
                  {openStoreId === store.id ? 'Hide items & discounts' : 'Show items & discounts'}
                </button>
              </div>
              {openStoreId === store.id ? (
                <div style={styles.detail}>
                  {detailLoading ? (
                    <p style={styles.muted}>Loading items and discounts…</p>
                  ) : (
                    <div>
                      <h3 style={styles.detailTitle}>Items</h3>
                      {items.length === 0 ? (
                        <p style={styles.muted}>No items listed for this store yet.</p>
                      ) : (
                        <ul style={styles.list}>
                          {items.map((item) => (
                            <li key={item.id} style={styles.listItem}>
                              <strong>{item.name}</strong>
                              {' · '}
                              {formatPrice(item.price)}
                              {item.description ? ` · ${item.description}` : ''}
                              {item.stock !== null && item.stock !== undefined ? ` · Stock: ${item.stock}` : ''}
                              {item.available === false ? ' · Not available' : ''}
                            </li>
                          ))}
                        </ul>
                      )}
                      <h3 style={styles.detailTitle}>Partner discounts</h3>
                      {discounts.length === 0 ? (
                        <p style={styles.muted}>No partner discounts for this store yet.</p>
                      ) : (
                        <ul style={styles.list}>
                          {discounts.map((discount) => (
                            <li key={discount.id} style={styles.listItem}>
                              <strong>
                                {discount.type === 'flat_pct'
                                  ? `${discount.value}% off`
                                  : `${formatPrice(discount.value)} off`}
                              </strong>
                              {discount.terms ? ` · ${discount.terms}` : ''}
                              {discount.validFrom && discount.validTo
                                ? ` · ${discount.validFrom} to ${discount.validTo}`
                                : ''}
                              {discount.redemptions !== null && discount.redemptions !== undefined
                                ? ` · Redeemed ${discount.redemptions} time${discount.redemptions === 1 ? '' : 's'}`
                                : ''}
                              {discount.status ? ` · ${discount.status}` : ''}
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  )}
                </div>
              ) : null}
              {store.status === 'pending' ? (
                <div>
                  <div style={styles.row}>
                    <button
                      type="button"
                      style={acting ? styles.buttonDisabled : styles.buttonApprove}
                      disabled={acting}
                      onClick={() => void onApprove(store)}
                    >
                      {acting ? 'Working…' : 'Approve store'}
                    </button>
                  </div>
                  <label style={styles.label}>
                    Rejection reason (required to reject)
                    <input
                      style={styles.input}
                      value={rejectReason[store.id] ?? ''}
                      onChange={(e) =>
                        setRejectReason((current) => ({ ...current, [store.id]: e.target.value }))
                      }
                      placeholder="e.g. Address could not be verified"
                    />
                  </label>
                  <div style={styles.row}>
                    <button
                      type="button"
                      style={acting ? styles.buttonDisabled : styles.buttonReject}
                      disabled={acting}
                      onClick={() => void onReject(store)}
                    >
                      {acting ? 'Working…' : 'Reject with reason'}
                    </button>
                  </div>
                </div>
              ) : null}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
