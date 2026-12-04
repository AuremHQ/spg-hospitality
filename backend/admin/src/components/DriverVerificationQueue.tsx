/**
 * Driver/guide verification queue (super admin only; blueprint §7, §10,
 * §11, §19 item "Handle verification (ID, licence, vehicle papers)").
 *
 * - Tabs: Drivers / Guides. Filter: pending / verified / rejected.
 * - Each row shows the verification documents on record (government ID
 *   verified flag, licence number + expiry for drivers, vehicle papers
 *   for drivers, languages/areas for guides) and the background-check
 *   flag. Approve / reject with a reason.
 * - Insurance-expiry flags: a driver whose vehicle insurance has
 *   lapsed is BLOCKED from new trips (§7) — the panel shows the block
 *   state; the backend enforces it (expiry cron), this screen never
 *   enforces or lifts it.
 *
 * Endpoints are the ASSUMED Lane 1 contract in api.ts (not in the
 * Phase 5 base — verify at merge). Phone numbers are never shown in
 * full (masked where the server provides a mask, otherwise omitted).
 */
import { useCallback, useEffect, useState } from 'react';
import type { ReactElement } from 'react';
import {
  ApiError,
  approveDriver,
  approveGuide,
  listDrivers,
  listGuides,
  rejectDriver,
  rejectGuide,
} from '../api';
import type { VerifiedPerson, VerificationStatus } from '../types';
import {
  daysUntilExpiry,
  formatDateLong,
  insuranceState,
  insuranceStateText,
  isBlockedFromTrips,
  sortVerificationQueue,
  verificationStatusOf,
} from '../format';
import { styles } from '../styles';

type Kind = 'driver' | 'guide';

const KINDS: { key: Kind; label: string }[] = [
  { key: 'driver', label: 'Drivers' },
  { key: 'guide', label: 'Guides' },
];

const STATUSES: { key: VerificationStatus; label: string }[] = [
  { key: 'pending', label: 'Pending verification' },
  { key: 'verified', label: 'Verified' },
  { key: 'rejected', label: 'Rejected' },
];

export default function DriverVerificationQueue(): ReactElement {
  const [kind, setKind] = useState<Kind>('driver');
  const [status, setStatus] = useState<VerificationStatus>('pending');
  const [people, setPeople] = useState<VerifiedPerson[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [acting, setActing] = useState(false);
  const [rejectReason, setRejectReason] = useState<Record<string, string>>({});

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const fetched = kind === 'driver' ? await listDrivers(status) : await listGuides(status);
      setPeople(sortVerificationQueue(fetched));
    } catch (err) {
      setPeople([]);
      setError(err instanceof ApiError ? err.message : 'Could not load the verification queue');
    } finally {
      setLoading(false);
    }
  }, [kind, status]);

  useEffect(() => {
    void load();
  }, [load]);

  async function onApprove(person: VerifiedPerson): Promise<void> {
    if (
      !window.confirm(
        `Mark ${person.name} as verified? They can take bookings once verified. Check the ID${person.kind === 'driver' ? ', licence and vehicle papers' : ''} first.`,
      )
    ) {
      return;
    }
    setActing(true);
    setError('');
    try {
      if (person.kind === 'driver') await approveDriver(person.id);
      else await approveGuide(person.id);
      setNotice(`${person.name} is verified.`);
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Approve failed');
    } finally {
      setActing(false);
    }
  }

  async function onReject(person: VerifiedPerson): Promise<void> {
    const reason = (rejectReason[person.id] ?? '').trim();
    if (!reason) {
      setError('A reason is required to reject — the driver/guide sees it.');
      return;
    }
    if (!window.confirm(`Reject ${person.name}'s verification? Reason: ${reason}`)) return;
    setActing(true);
    setError('');
    try {
      if (person.kind === 'driver') await rejectDriver(person.id, { reason });
      else await rejectGuide(person.id, { reason });
      setNotice(`Rejected ${person.name}'s verification.`);
      setRejectReason((current) => ({ ...current, [person.id]: '' }));
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Reject failed');
    } finally {
      setActing(false);
    }
  }

  return (
    <section>
      <div style={styles.tabs} role="tablist" aria-label="Driver and guide verification">
        {KINDS.map((item) => (
          <button
            key={item.key}
            type="button"
            role="tab"
            aria-selected={kind === item.key}
            style={kind === item.key ? styles.tabActive : styles.tab}
            onClick={() => {
              setKind(item.key);
              setNotice('');
            }}
          >
            {item.label}
          </button>
        ))}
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
        Super admin verifies every driver/guide before they can take bookings (§7): government ID
        {kind === 'driver' ? ', driving licence and vehicle papers' : ''}. A driver whose vehicle
        insurance has lapsed is blocked from new trips — the block is shown below and enforced by
        the backend, not by this screen.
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
        <p style={styles.muted}>Loading verification queue…</p>
      ) : people.length === 0 ? (
        <div style={styles.empty}>
          No {kind}s {status === 'pending' ? 'waiting for verification' : status} right now.
        </div>
      ) : (
        <ul style={{ listStyle: 'none', padding: 0, margin: 0 }}>
          {people.map((person) => {
            const blocked = isBlockedFromTrips(person);
            const licenceDays =
              person.kind === 'driver' ? daysUntilExpiry(person.licenceExpiry) : null;
            return (
              <li key={person.id} style={styles.card}>
                <h3 style={styles.cardTitle}>
                  {person.name}
                  <span style={styles.badge}>{verificationStatusOf(person)}</span>
                  {blocked ? <span style={styles.badge}>Blocked from new trips</span> : null}
                </h3>
                <p style={styles.muted}>
                  Government ID: {person.idVerified ? 'verified' : 'not verified yet'}
                  {' · '}
                  Background check: {person.backgroundCheck ?? 'not recorded'}
                  {person.tripsCompleted !== null && person.tripsCompleted !== undefined
                    ? ` · Trips completed: ${person.tripsCompleted}`
                    : ''}
                  {person.rating !== null && person.rating !== undefined && person.rating !== ''
                    ? ` · Rating: ${person.rating}`
                    : ''}
                </p>
                {person.kind === 'driver' ? (
                  <p style={styles.muted}>
                    Vehicle: {[person.vehicleMake, person.vehicleModel, person.vehicleNumber].filter(Boolean).join(' ') || 'not recorded'}
                    {' · '}
                    Licence: {person.licenceNumber ?? 'not recorded'}
                    {licenceDays !== null
                      ? licenceDays < 0
                        ? ` (expired ${formatDateLong(person.licenceExpiry)})`
                        : ` (expires ${formatDateLong(person.licenceExpiry)})`
                      : ' (expiry not recorded)'}
                  </p>
                ) : (
                  <p style={styles.muted}>
                    Languages: {person.languages?.length ? person.languages.join(', ') : 'not recorded'}
                    {' · '}
                    Areas: {person.areas?.length ? person.areas.join(', ') : 'not recorded'}
                    {person.rate !== null && person.rate !== undefined ? ` · Rate: ₹${person.rate}` : ''}
                  </p>
                )}
                {person.kind === 'driver' ? (
                  <p style={blocked ? styles.error : styles.muted}>
                    {insuranceStateText(person.insuranceExpiry)}
                    {insuranceState(person.insuranceExpiry) === 'expiring-soon'
                      ? ' — renew before it lapses or new trips are blocked.'
                      : ''}
                  </p>
                ) : null}
                {person.rejectionReason ? <p style={styles.muted}>Rejection reason: {person.rejectionReason}</p> : null}
                {verificationStatusOf(person) === 'pending' ? (
                  <div>
                    <div style={styles.row}>
                      <button
                        type="button"
                        style={acting ? styles.buttonDisabled : styles.buttonApprove}
                        disabled={acting}
                        onClick={() => void onApprove(person)}
                      >
                        {acting ? 'Working…' : 'Approve (mark verified)'}
                      </button>
                    </div>
                    <label style={styles.label}>
                      Rejection reason (required to reject)
                      <input
                        style={styles.input}
                        value={rejectReason[person.id] ?? ''}
                        onChange={(e) =>
                          setRejectReason((current) => ({ ...current, [person.id]: e.target.value }))
                        }
                        placeholder="e.g. Licence photo unreadable — please re-upload"
                      />
                    </label>
                    <div style={styles.row}>
                      <button
                        type="button"
                        style={acting ? styles.buttonDisabled : styles.buttonReject}
                        disabled={acting}
                        onClick={() => void onReject(person)}
                      >
                        {acting ? 'Working…' : 'Reject with reason'}
                      </button>
                    </div>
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
