/**
 * Payments screen (blueprint §6, §10, §19 item 5).
 *
 * - Restaurant admin: the payment queue for their own restaurant(s) —
 *   amount, UTR, booking, customer, time — with a confirm-receipt button
 *   and a flag-dispute button on pending payments, plus daily totals
 *   (recorded / confirmed / remaining).
 * - Super admin: all restaurants' payments for the picked date, with a
 *   restaurant filter.
 * - Clicking a payment opens the receipt view (GET /payments/:id).
 *
 * Role scoping: a restaurant admin passes the literal id "me" and the
 * backend resolves it from the JWT — the panel never asks for another
 * restaurant's payments (see api.ts). The UTR is a record to check
 * against the bank statement, not proof of payment by itself (§6) —
 * only the restaurant confirming receipt marks a payment confirmed.
 */
import { useCallback, useEffect, useState } from 'react';
import type { ReactElement } from 'react';
import {
  ApiError,
  confirmPayment,
  disputePayment,
  getPaymentReceipt,
  listAllPayments,
  listRestaurants,
  listRestaurantPayments,
} from '../api';
import type { Payment, PaymentStatus, Restaurant } from '../types';
import { formatDateLong, formatDateTime, formatPrice, formatUtr, summarizePayments, todayIsoDate } from '../format';
import { styles } from '../styles';

type StatusFilter = 'all' | PaymentStatus;

const STATUS_FILTERS: { key: StatusFilter; label: string }[] = [
  { key: 'all', label: 'All statuses' },
  { key: 'pending', label: 'Pending' },
  { key: 'confirmed', label: 'Confirmed' },
  { key: 'disputed', label: 'Disputed' },
  { key: 'refunded', label: 'Refunded' },
];

const STATUS_LABELS: Record<PaymentStatus, string> = {
  pending: 'Pending',
  confirmed: 'Confirmed',
  disputed: 'Disputed',
  refunded: 'Refunded',
};

export default function PaymentsQueue({ isSuperAdmin }: { isSuperAdmin: boolean }): ReactElement {
  const [pickedDate, setPickedDate] = useState(todayIsoDate());
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [items, setItems] = useState<Payment[]>([]);
  const [restaurants, setRestaurants] = useState<Restaurant[]>([]);
  const [restaurantScope, setRestaurantScope] = useState<string>('all');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [receipt, setReceipt] = useState<Payment | null>(null);
  const [loadingReceipt, setLoadingReceipt] = useState(false);
  const [disputing, setDisputing] = useState(false);
  const [reason, setReason] = useState('');
  const [acting, setActing] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    setReceipt(null);
    setDisputing(false);
    setReason('');
    try {
      const fetched = isSuperAdmin
        ? restaurantScope === 'all'
          ? await listAllPayments(pickedDate)
          : await listRestaurantPayments(restaurantScope, pickedDate)
        : await listRestaurantPayments('me', pickedDate);
      setItems(fetched);
    } catch (err) {
      setItems([]);
      setError(err instanceof ApiError ? err.message : 'Could not load payments');
    } finally {
      setLoading(false);
    }
  }, [isSuperAdmin, restaurantScope, pickedDate]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    if (!isSuperAdmin) return;
    listRestaurants('approved')
      .then(setRestaurants)
      .catch(() => setRestaurants([]));
  }, [isSuperAdmin]);

  const visible = items.filter((payment) => statusFilter === 'all' || payment.status === statusFilter);
  const totals = summarizePayments(items);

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

  function onConfirm(payment: Payment): void {
    if (!window.confirm(`Confirm receipt of ${formatPrice(payment.amount)} (UTR ${payment.utr ?? 'not provided'})? Only confirm if the money is in the restaurant's bank account.`)) return;
    void runAction(() => confirmPayment(payment.id), `Confirmed receipt of ${formatPrice(payment.amount)}.`);
  }

  function onDispute(payment: Payment): void {
    const trimmed = reason.trim();
    if (!trimmed) {
      setError('A reason is required to flag a dispute.');
      return;
    }
    void runAction(
      () => disputePayment(payment.id, trimmed),
      `Flagged the payment of ${formatPrice(payment.amount)} as disputed. The super admin will help resolve it.`,
    );
  }

  function onOpenReceipt(payment: Payment): void {
    if (receipt?.id === payment.id) {
      setReceipt(null);
      setDisputing(false);
      setReason('');
      return;
    }
    setLoadingReceipt(true);
    setError('');
    setDisputing(false);
    setReason('');
    getPaymentReceipt(payment.id)
      .then(setReceipt)
      .catch((err: unknown) => {
        // The list row already has the payment — show it rather than
        // leaving the admin with nothing when the detail fetch fails.
        setReceipt(payment);
        setError(err instanceof ApiError ? err.message : 'Could not load the receipt');
      })
      .finally(() => setLoadingReceipt(false));
  }

  return (
    <section>
      <div style={styles.tabs} role="tablist" aria-label="Payment date and status">
        <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 14 }}>
          Date
          <input
            type="date"
            style={styles.input}
            value={pickedDate}
            onChange={(e) => {
              setPickedDate(e.target.value);
              setNotice('');
            }}
          />
        </label>
        <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 14 }}>
          Status
          <select
            style={styles.input}
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as StatusFilter)}
          >
            {STATUS_FILTERS.map((filter) => (
              <option key={filter.key} value={filter.key}>
                {filter.label}
              </option>
            ))}
          </select>
        </label>
        <button type="button" style={styles.buttonSecondary} onClick={() => void load()} disabled={loading}>
          Refresh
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

      <div style={styles.card}>
        <h3 style={{ ...styles.cardTitle, margin: 0 }}>Daily totals — {formatDateLong(pickedDate)}</h3>
        <p style={styles.muted}>
          Recorded: {formatPrice(totals.recordedTotal)} ({totals.recordedCount} payment{totals.recordedCount === 1 ? '' : 's'})
          {' · '}
          Confirmed: {formatPrice(totals.confirmedTotal)} ({totals.confirmedCount})
          {' · '}
          Remaining: {formatPrice(totals.remainingTotal)} ({totals.pendingCount} pending, {totals.disputedCount} disputed)
        </p>
        <p style={styles.muted}>
          Remaining is money recorded but not yet confirmed in the restaurant&apos;s bank account.
          A UTR on its own does not prove the payment happened — only the restaurant confirming
          receipt marks it confirmed.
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
        <p style={styles.muted}>Loading payments…</p>
      ) : visible.length === 0 ? (
        <div style={styles.empty}>
          {statusFilter === 'all'
            ? `No payments recorded on ${formatDateLong(pickedDate)}.`
            : `No ${STATUS_LABELS[statusFilter].toLowerCase()} payments on ${formatDateLong(pickedDate)}.`}
        </div>
      ) : (
        <ul style={{ listStyle: 'none', padding: 0, margin: 0 }}>
          {visible.map((payment) => (
            <li key={payment.id} style={styles.card}>
              <h3 style={styles.cardTitle}>
                {formatPrice(payment.amount)}
                <span style={styles.badge}>{STATUS_LABELS[payment.status]}</span>
                {payment.method ? <span style={styles.badge}>{payment.method}</span> : null}
              </h3>
              <p style={styles.muted}>
                UTR: {formatUtr(payment.utr)}
                {' · '}
                {formatDateTime(payment.recordedAt)}
              </p>
              <p style={styles.muted}>
                Booking: {payment.bookingId}
                {payment.customerName ? ` · Customer: ${payment.customerName}` : ''}
                {isSuperAdmin && payment.restaurantName ? ` · ${payment.restaurantName}` : ''}
              </p>
              <div style={styles.row}>
                <button
                  type="button"
                  style={styles.buttonSecondary}
                  disabled={loadingReceipt}
                  onClick={() => onOpenReceipt(payment)}
                >
                  {receipt?.id === payment.id ? 'Hide receipt' : 'View receipt'}
                </button>
                {payment.status === 'pending' ? (
                  <>
                    <button
                      type="button"
                      style={acting ? styles.buttonDisabled : styles.buttonApprove}
                      disabled={acting}
                      onClick={() => onConfirm(payment)}
                    >
                      Confirm receipt
                    </button>
                    <button
                      type="button"
                      style={acting ? styles.buttonDisabled : styles.buttonReject}
                      disabled={acting}
                      onClick={() => {
                        setReceipt(payment);
                        setDisputing(true);
                        setReason('');
                        setNotice('');
                      }}
                    >
                      Flag dispute
                    </button>
                  </>
                ) : null}
              </div>
            </li>
          ))}
        </ul>
      )}

      {receipt ? (
        <div style={styles.detail}>
          <h3 style={styles.detailTitle}>
            Receipt — {formatPrice(receipt.amount)}
          </h3>
          <p style={styles.muted}>
            The restaurant&apos;s own bill (paper or digital) remains the real bill — this is the
            app&apos;s record of the payment.
          </p>
          <dl>
            <dt><strong>Status</strong></dt>
            <dd style={styles.muted}>
              {STATUS_LABELS[receipt.status]}
              {receipt.settlementStatus ? ` · Settlement: ${receipt.settlementStatus}` : ''}
            </dd>
            <dt><strong>Amount</strong></dt>
            <dd style={styles.muted}>
              {formatPrice(receipt.amount)}
              {receipt.grossAmount !== null && receipt.grossAmount !== undefined && receipt.grossAmount !== receipt.amount
                ? ` (bill total ${formatPrice(receipt.grossAmount)})`
                : ''}
            </dd>
            <dt><strong>Method</strong></dt>
            <dd style={styles.muted}>{receipt.method ?? 'UPI'}</dd>
            <dt><strong>UTR (UPI reference)</strong></dt>
            <dd style={styles.muted}>{formatUtr(receipt.utr)}</dd>
            <dt><strong>Booking</strong></dt>
            <dd style={styles.muted}>{receipt.bookingId}</dd>
            {receipt.restaurantName ? (
              <>
                <dt><strong>Restaurant</strong></dt>
                <dd style={styles.muted}>{receipt.restaurantName}</dd>
              </>
            ) : null}
            {receipt.customerName ? (
              <>
                <dt><strong>Customer</strong></dt>
                <dd style={styles.muted}>{receipt.customerName}</dd>
              </>
            ) : null}
            <dt><strong>Recorded</strong></dt>
            <dd style={styles.muted}>{formatDateTime(receipt.recordedAt)}</dd>
            {receipt.confirmedAt ? (
              <>
                <dt><strong>Confirmed</strong></dt>
                <dd style={styles.muted}>{formatDateTime(receipt.confirmedAt)}</dd>
              </>
            ) : null}
            {receipt.screenshotUrl ? (
              <>
                <dt><strong>Payment screenshot</strong></dt>
                <dd style={styles.muted}>
                  <a href={receipt.screenshotUrl} target="_blank" rel="noreferrer">
                    View payment screenshot (proof)
                  </a>{' '}
                  — sensitive personal data; only the restaurant involved and super admins can see it.
                </dd>
              </>
            ) : null}
          </dl>

          {receipt.status === 'pending' && !disputing ? (
            <div style={styles.row}>
              <button
                type="button"
                style={acting ? styles.buttonDisabled : styles.buttonApprove}
                disabled={acting}
                onClick={() => onConfirm(receipt)}
              >
                Confirm receipt
              </button>
              <button
                type="button"
                style={acting ? styles.buttonDisabled : styles.buttonReject}
                disabled={acting}
                onClick={() => {
                  setDisputing(true);
                  setReason('');
                }}
              >
                Flag dispute
              </button>
            </div>
          ) : null}

          {disputing && receipt.status === 'pending' ? (
            <div>
              <label style={styles.label} htmlFor="payment-dispute-reason">
                Why is this payment disputed?
              </label>
              <textarea
                id="payment-dispute-reason"
                style={styles.textarea}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="e.g. No payment received in the bank account for this UTR"
              />
              <div style={styles.row}>
                <button
                  type="button"
                  style={acting ? styles.buttonDisabled : styles.buttonReject}
                  disabled={acting}
                  onClick={() => onDispute(receipt)}
                >
                  {acting ? 'Working…' : 'Confirm dispute'}
                </button>
                <button
                  type="button"
                  style={styles.buttonSecondary}
                  disabled={acting}
                  onClick={() => {
                    setDisputing(false);
                    setReason('');
                  }}
                >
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
