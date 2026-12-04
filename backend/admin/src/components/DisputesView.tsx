/**
 * Disputes (blueprint §6, §14 item 11): disputed payments with their
 * evidence — UTR, payment screenshot link, and the payment/booking
 * detail — plus a resolution note and a "mark resolved" action.
 *
 * The app shows the evidence only. It does NOT decide who is right:
 * there is no "restaurant is right" / "customer is right" button
 * anywhere on this screen — the note records what was checked or
 * agreed, and resolving only clears the disputed flag. Endpoints are
 * the VERIFIED Lane 2 contract in api.ts (merge check Dec 4 2026):
 * GET /admin/disputes + PATCH /admin/disputes/:id/resolve. The
 * payment row is the raw entity — no restaurant/customer name
 * enrichment — so those show "not recorded". Screenshots are
 * sensitive PII — the link is shown only when the server returns
 * one, never rendered inline.
 *
 * Super admin sees disputes across every restaurant; a restaurant
 * admin sees only their own ('me').
 */
import { useCallback, useEffect, useState } from 'react';
import type { ReactElement } from 'react';
import { ApiError, listDisputes, resolveDispute } from '../api';
import type { DisputeView } from '../types';
import { addDaysIso, formatDateLong, formatDateTime, formatPrice, formatUtr, todayIsoDate } from '../format';
import { styles } from '../styles';

export default function DisputesView({ isSuperAdmin }: { isSuperAdmin: boolean }): ReactElement {
  const [from, setFrom] = useState(() => addDaysIso(todayIsoDate(), -30));
  const [to, setTo] = useState(() => todayIsoDate());
  const [disputes, setDisputes] = useState<DisputeView[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [acting, setActing] = useState(false);
  const [notes, setNotes] = useState<Record<string, string>>({});

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      setDisputes(await listDisputes(from, to, isSuperAdmin ? undefined : 'me'));
    } catch (err) {
      setDisputes([]);
      setError(err instanceof ApiError ? err.message : 'Could not load disputes');
    } finally {
      setLoading(false);
    }
  }, [from, to, isSuperAdmin]);

  useEffect(() => {
    void load();
  }, [load]);

  async function onResolve(view: DisputeView): Promise<void> {
    const payment = view.payment;
    const note = (notes[payment.id] ?? '').trim();
    if (!note) {
      setError('Write a resolution note first — the note is the record of what was checked or agreed.');
      return;
    }
    if (
      !window.confirm(
        `Mark this disputed payment (${formatPrice(payment.amount)}, UTR ${formatUtr(view.evidence.utr ?? payment.utr)}) resolved? This only clears the disputed flag — it does not decide who is right.`,
      )
    ) {
      return;
    }
    setActing(true);
    setError('');
    try {
      await resolveDispute(payment.id, note);
      setNotice('Dispute marked resolved with your note.');
      setNotes((current) => ({ ...current, [payment.id]: '' }));
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Resolve failed');
    } finally {
      setActing(false);
    }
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
            {loading ? 'Loading…' : 'Show disputes'}
          </button>
        </div>
        <p style={styles.muted}>
          Evidence only — this screen never decides who is right. A UTR is a record to check
          against the bank statement, not proof of payment by itself (§6). The resolution note
          records what was checked or agreed.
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
        <p style={styles.muted}>Loading disputes…</p>
      ) : disputes.length === 0 ? (
        <div style={styles.empty}>No disputed payments in this range.</div>
      ) : (
        <ul style={{ listStyle: 'none', padding: 0, margin: 0 }}>
          {disputes.map((view) => {
            const payment = view.payment;
            const utr = view.evidence.utr ?? payment.utr;
            const screenshotUrl = view.evidence.screenshotUrl ?? payment.screenshotUrl;
            const bookingLabel = view.booking
              ? `${view.bookingKind === 'hotel' ? 'Hotel' : 'Restaurant'} booking ${view.booking.id}`
              : payment.bookingId
                ? `Restaurant booking ${payment.bookingId}`
                : 'Booking not recorded';
            return (
            <li key={payment.id} style={styles.card}>
              <h3 style={styles.cardTitle}>
                {payment.restaurantName ?? 'Restaurant not recorded'}
                <span style={styles.badge}>disputed</span>
              </h3>
              <p style={styles.muted}>
                Amount: {formatPrice(payment.amount)}
                {payment.grossAmount !== null && payment.grossAmount !== undefined && payment.grossAmount !== payment.amount
                  ? ` (bill ${formatPrice(payment.grossAmount)})`
                  : ''}
                {' · '}
                Method: {payment.method ?? 'Not recorded'}
                {' · '}
                Recorded: {formatDateTime(payment.recordedAt)}
              </p>
              <p style={styles.muted}>
                Booking: {bookingLabel}
                {payment.customerName ? ` · Customer: ${payment.customerName}` : ''}
              </p>
              <p style={styles.muted}>
                UTR: {formatUtr(utr)}
                {' · '}
                {screenshotUrl ? (
                  <a href={screenshotUrl} target="_blank" rel="noreferrer">
                    Payment screenshot
                  </a>
                ) : (
                  'No screenshot uploaded'
                )}
              </p>
              <p style={styles.muted}>
                Settlement: {payment.settlementStatus ?? 'not recorded'}
                {payment.confirmedAt ? ` · Confirmed: ${formatDateLong(payment.confirmedAt.slice(0, 10))}` : ''}
              </p>
              {view.resolution.resolvedAt ? (
                <p style={styles.muted}>
                  Resolved: {formatDateTime(view.resolution.resolvedAt)}
                  {view.resolution.note ? ` — ${view.resolution.note}` : ''}
                </p>
              ) : null}
              <label style={styles.label}>
                Resolution note (what was checked or agreed — required)
                <textarea
                  style={styles.textarea}
                  value={notes[payment.id] ?? ''}
                  onChange={(e) => setNotes((current) => ({ ...current, [payment.id]: e.target.value }))}
                  placeholder="e.g. Checked the bank statement — the UTR matches the restaurant's account, customer refunded in cash."
                />
              </label>
              <div style={styles.row}>
                <button
                  type="button"
                  style={acting ? styles.buttonDisabled : styles.buttonApprove}
                  disabled={acting}
                  onClick={() => void onResolve(view)}
                >
                  {acting ? 'Working…' : 'Mark resolved'}
                </button>
              </div>
            </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
