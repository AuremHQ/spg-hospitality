/**
 * Remittance approvals (super admin only; blueprint §7, §14 item 11,
 * Model A). The driver/guide remits SPG's commission to SPG (bank
 * transfer/UPI) and records the bank reference; super admin checks
 * the reference against SPG's bank account and approves; the
 * remittance is then "received".
 *
 * - Tabs: due / approved / received. Overdue flags: a remittance
 *   still 'due' older than the remittance period (default 7 days —
 *   the weekly default while §16 Q3 is open) is flagged overdue.
 * - Per-period totals: due / approved / received sums grouped by
 *   month (display grouping only — the remittance period rule itself
 *   is still open with Teji).
 * - Approve calls POST /commissions/remittances/:id/approve with the
 *   REMITTANCE id (verified Lane 1 endpoint, merge check Dec 4
 *   2026). POST /commissions/:id/approve is the commission approve —
 *   a different action — and is NOT used here.
 *
 * Money never flows through this screen — it only records and
 * approves remittances that already happened outside the app.
 */
import { useCallback, useEffect, useState } from 'react';
import type { ReactElement } from 'react';
import { ApiError, approveRemittance, listRemittances } from '../api';
import type { Remittance, RemittanceStatus } from '../types';
import {
  formatDateLong,
  formatPrice,
  isRemittanceOverdue,
  remittanceTotalsByPeriod,
} from '../format';
import { styles } from '../styles';

const STATUSES: { key: RemittanceStatus; label: string }[] = [
  { key: 'due', label: 'Due' },
  { key: 'approved', label: 'Approved' },
  { key: 'received', label: 'Received' },
];

export default function RemittanceApprovals(): ReactElement {
  const [status, setStatus] = useState<RemittanceStatus>('due');
  const [remittances, setRemittances] = useState<Remittance[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [acting, setActing] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      setRemittances(await listRemittances(status));
    } catch (err) {
      setRemittances([]);
      setError(err instanceof ApiError ? err.message : 'Could not load remittances');
    } finally {
      setLoading(false);
    }
  }, [status]);

  useEffect(() => {
    void load();
  }, [load]);

  async function onApprove(remittance: Remittance): Promise<void> {
    if (
      !window.confirm(
        `Approve this remittance (${formatPrice(remittance.amount)} from ${remittance.personName ?? 'the driver/guide'}, bank ref ${remittance.bankRef ?? 'not provided'})? Check the bank reference against SPG's bank account first.`,
      )
    ) {
      return;
    }
    setActing(true);
    setError('');
    try {
      await approveRemittance(remittance.id);
      setNotice(`Approved the remittance from ${remittance.personName ?? 'the driver/guide'}.`);
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Approve failed');
    } finally {
      setActing(false);
    }
  }

  const totals = remittanceTotalsByPeriod(remittances);

  return (
    <section>
      <div style={styles.tabs} role="tablist" aria-label="Remittances">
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
        Model A (§7): the driver/guide keeps their own fee and remits SPG&apos;s commission to SPG.
        Approve only after checking the bank reference against SPG&apos;s bank account. Overdue =
        still due more than 7 days after it was recorded (the weekly default — the remittance
        period itself is still an open question, §16 Q3).
      </p>

      {totals.length > 0 ? (
        <div style={styles.card}>
          <h3 style={{ ...styles.cardTitle, margin: 0 }}>Totals by month</h3>
          <ul style={styles.list}>
            {totals.map((row) => (
              <li key={row.period} style={styles.listItem}>
                <strong>{row.period}</strong>
                {' · '}
                Due: {formatPrice(row.dueTotal)}
                {' · '}
                Approved: {formatPrice(row.approvedTotal)}
                {' · '}
                Received: {formatPrice(row.receivedTotal)}
                {' · '}
                {row.count} remittance{row.count === 1 ? '' : 's'}
              </li>
            ))}
          </ul>
        </div>
      ) : null}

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
        <p style={styles.muted}>Loading remittances…</p>
      ) : remittances.length === 0 ? (
        <div style={styles.empty}>No remittances {status} right now.</div>
      ) : (
        <ul style={{ listStyle: 'none', padding: 0, margin: 0 }}>
          {remittances.map((remittance) => {
            const overdue = isRemittanceOverdue(remittance);
            return (
              <li key={remittance.id} style={styles.card}>
                <h3 style={styles.cardTitle}>
                  {remittance.personType === 'driver'
                    ? 'Driver'
                    : remittance.personType === 'guide'
                      ? 'Guide'
                      : 'Driver/guide'}
                  {' — '}
                  {remittance.personName ?? 'Name not provided'}
                  <span style={styles.badge}>{remittance.status}</span>
                  {overdue ? <span style={styles.badge}>Overdue</span> : null}
                </h3>
                <p style={styles.muted}>
                  Amount: {formatPrice(remittance.amount)}
                  {' · '}
                  Bank reference: {remittance.bankRef ?? 'not provided'}
                </p>
                <p style={styles.muted}>
                  {remittance.remittedAt ? `Remitted: ${formatDateLong(remittance.remittedAt.slice(0, 10))}` : 'Not remitted yet'}
                  {remittance.approvedAt ? ` · Approved: ${formatDateLong(remittance.approvedAt.slice(0, 10))}` : ''}
                  {remittance.createdAt ? ` · Recorded: ${formatDateLong(remittance.createdAt.slice(0, 10))}` : ''}
                </p>
                {overdue ? (
                  <p style={styles.error}>
                    Overdue — still due more than 7 days after it was recorded. Follow up with the
                    driver/guide.
                  </p>
                ) : null}
                {remittance.status === 'due' && remittance.bankRef ? (
                  <div style={styles.row}>
                    <button
                      type="button"
                      style={acting ? styles.buttonDisabled : styles.buttonApprove}
                      disabled={acting}
                      onClick={() => void onApprove(remittance)}
                    >
                      {acting ? 'Working…' : 'Approve remittance'}
                    </button>
                  </div>
                ) : remittance.status === 'due' ? (
                  <p style={styles.muted}>
                    No bank reference recorded yet — nothing to check against the bank account, so
                    nothing to approve.
                  </p>
                ) : null}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
