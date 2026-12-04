/**
 * Menu approval queue (super admin).
 * Shows menus waiting for approval (GET /admin/menus?status=pending).
 * Detail shows type/category/name/price and, for fixed-price sets, the
 * dishes; a-la-carte rows are single items. Same Approve / Reject flow
 * as restaurants (reject needs a reason).
 */
import { useCallback, useEffect, useState } from 'react';
import type { ReactElement } from 'react';
import { ApiError, approveMenu, listMenus, rejectMenu } from '../api';
import type { Menu } from '../types';
import { formatPrice } from '../format';
import { styles } from '../styles';

export default function MenuQueue(): ReactElement {
  const [items, setItems] = useState<Menu[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [selected, setSelected] = useState<Menu | null>(null);
  const [rejecting, setRejecting] = useState(false);
  const [reason, setReason] = useState('');
  const [acting, setActing] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    setSelected(null);
    setRejecting(false);
    setReason('');
    try {
      setItems(await listMenus('pending'));
    } catch (err) {
      setItems([]);
      setError(err instanceof ApiError ? err.message : 'Could not load menus');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  function menuLabel(item: Menu): string {
    return item.type === 'fixed_price' ? 'Fixed-price set' : 'A-la-carte item';
  }

  async function onApprove(item: Menu): Promise<void> {
    if (!window.confirm(`Approve "${item.name}"?`)) return;
    setActing(true);
    setError('');
    try {
      await approveMenu(item.id);
      setNotice(`Approved "${item.name}".`);
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Approve failed');
    } finally {
      setActing(false);
    }
  }

  async function onReject(item: Menu): Promise<void> {
    const trimmed = reason.trim();
    if (!trimmed) {
      setError('A reason is required to reject a menu.');
      return;
    }
    setActing(true);
    setError('');
    try {
      await rejectMenu(item.id, trimmed);
      setNotice(`Rejected "${item.name}".`);
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Reject failed');
    } finally {
      setActing(false);
    }
  }

  return (
    <section>
      <div style={styles.tabs}>
        <button type="button" style={styles.buttonSecondary} onClick={() => void load()} disabled={loading}>
          Refresh
        </button>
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
        <p style={styles.muted}>Loading menus…</p>
      ) : items.length === 0 ? (
        <div style={styles.empty}>No menus waiting for approval. New or changed menus will appear here.</div>
      ) : (
        <ul style={{ listStyle: 'none', padding: 0, margin: 0 }}>
          {items.map((item) => (
            <li key={item.id} style={styles.card}>
              <h3 style={styles.cardTitle}>
                {item.name}
                <span style={styles.badge}>{menuLabel(item)}</span>
                <span style={styles.badge}>{item.status}</span>
              </h3>
              <p style={styles.muted}>
                {item.category}
                {item.restaurantName ? ` · ${item.restaurantName}` : ''}
                {' · '}
                {formatPrice(item.price)}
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
            <dt><strong>Type</strong></dt>
            <dd style={styles.muted}>{menuLabel(selected)}</dd>
            <dt><strong>Category</strong></dt>
            <dd style={styles.muted}>{selected.category}</dd>
            {selected.restaurantName ? (
              <>
                <dt><strong>Restaurant</strong></dt>
                <dd style={styles.muted}>{selected.restaurantName}</dd>
              </>
            ) : null}
            <dt><strong>Price</strong></dt>
            <dd style={styles.muted}>{formatPrice(selected.price)}</dd>
            {selected.timings ? (
              <>
                <dt><strong>Timings</strong></dt>
                <dd style={styles.muted}>{selected.timings}</dd>
              </>
            ) : null}
            {selected.description ? (
              <>
                <dt><strong>Description</strong></dt>
                <dd style={styles.muted}>{selected.description}</dd>
              </>
            ) : null}
            {selected.veg !== undefined && selected.veg !== null ? (
              <>
                <dt><strong>Veg</strong></dt>
                <dd style={styles.muted}>{selected.veg ? 'Vegetarian' : 'Non-vegetarian'}</dd>
              </>
            ) : null}
            <dt><strong>Status</strong></dt>
            <dd style={styles.muted}>{selected.status}</dd>
          </dl>

          {selected.dishes && selected.dishes.length > 0 ? (
            <>
              <h4 style={{ margin: '16px 0 8px' }}>Dishes in this set</h4>
              <ul style={styles.list}>
                {[...selected.dishes]
                  .sort((a, b) => a.dishOrder - b.dishOrder)
                  .map((dish) => (
                    <li key={`${dish.dishOrder}-${dish.dishName}`} style={styles.listItem}>
                      {dish.dishOrder}. {dish.dishName}
                    </li>
                  ))}
              </ul>
            </>
          ) : null}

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
              <label style={styles.label} htmlFor="menu-reject-reason">
                Reason for rejection
              </label>
              <textarea
                id="menu-reject-reason"
                style={styles.textarea}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="e.g. Dish names are placeholders — send the real menu"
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
        </div>
      ) : null}
    </section>
  );
}
