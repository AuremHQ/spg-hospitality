/**
 * Launch-readiness dashboard (blueprint §14 Phase 4, §20, §20.1).
 * SUPER ADMIN ONLY.
 *
 * Shows, display-only — nothing on this screen marks anything done:
 * - Data health (GET /admin/audit/data-health): counts + issues.
 * - Security self-check (GET /admin/audit/security): per-check summary.
 * - Worker job log (GET /admin/audit/worker-log): recent runs +
 *   outcomes. If Lane 2 has not exposed the endpoint yet (404), the
 *   screen says "worker log API not available yet" — it never fakes
 *   runs. Any other failure is shown as an error, not as an empty log.
 * - Licence expiries (derived from approved restaurants' recorded
 *   FSSAI / liquor expiries; §20.1 licence_expiry job suspends a
 *   listing when a licence expires).
 * - The §20 go-live checklist (11 items, in order): each item shows
 *   live data where an API provides it (e.g. how many restaurants
 *   are approved, how many have a pooled number) and is otherwise
 *   marked "manual check" — the lawyer sign-off, WhatsApp template
 *   approval, backups, monitoring and the launch itself are Teji/ops
 *   items a human must confirm. Nothing here is ever marked done
 *   from code.
 */
import { useCallback, useEffect, useState } from 'react';
import type { ReactElement } from 'react';
import {
  ApiError,
  getDataHealth,
  getSecurityAudit,
  listLicenceExpiries,
  listRestaurants,
  listWorkerLogs,
} from '../api';
import type {
  DataHealth,
  LicenceExpiry,
  PaginatedList,
  Restaurant,
  SecurityAudit,
  WorkerJobLog,
} from '../types';
import {
  dataHealthLines,
  dataHealthTotal,
  daysUntilExpiry,
  formatDateTime,
  retentionNote,
  securityCheckItems,
  securityCheckLabel,
  summarizeSecurity,
} from '../format';
import { styles } from '../styles';

interface ChecklistItem {
  id: string;
  label: string;
  /** Live data shown next to the item, when an API provides it. */
  signal?: string;
}

const GO_LIVE_CHECKLIST: ChecklistItem[] = [
  { id: '1', label: 'All §20 items above are done, with evidence', signal: 'audit' },
  { id: '2', label: 'All end-to-end tests are green on staging', signal: undefined },
  { id: '3', label: 'A real test booking (GROUP and FIT), a real walk-in, a real QR payment, a real call, and a real notification are done on staging with real phones', signal: undefined },
  { id: '4', label: 'The launch restaurants have approved their listings, menus, QR codes, and licences in the admin panel', signal: 'approved' },
  { id: '5', label: 'The SPG number pool is live, forwarding works, and a test call is recorded', signal: 'pooled' },
  { id: '6', label: 'WhatsApp templates are approved by Meta at least 1 week before launch, and a test WhatsApp message is delivered', signal: undefined },
  { id: '7', label: 'The privacy policy and terms (§22) are live in the app and on the website', signal: undefined },
  { id: '8', label: 'Backups are on and a restore test has passed', signal: undefined },
  { id: '9', label: 'Monitoring and alerts are on, and a test alert has fired and been received', signal: undefined },
  { id: '10', label: 'The team knows who is on call for launch day and how to roll back', signal: undefined },
  { id: '11', label: 'Launch. Then watch the dashboard for the first 48 hours and fix problems fast.', signal: undefined },
];

export default function LaunchReadiness(): ReactElement {
  const [health, setHealth] = useState<DataHealth | null>(null);
  const [healthError, setHealthError] = useState('');
  const [security, setSecurity] = useState<SecurityAudit | null>(null);
  const [securityError, setSecurityError] = useState('');
  const [workerLog, setWorkerLog] = useState<PaginatedList<WorkerJobLog> | null>(null);
  const [workerUnavailable, setWorkerUnavailable] = useState(false);
  const [workerError, setWorkerError] = useState('');
  const [licences, setLicences] = useState<LicenceExpiry[]>([]);
  const [licenceError, setLicenceError] = useState('');
  const [restaurants, setRestaurants] = useState<Restaurant[]>([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    const [healthResult, securityResult, workerResult, licenceResult, restaurantResult] =
      await Promise.allSettled([
        getDataHealth(),
        getSecurityAudit(),
        listWorkerLogs(10),
        listLicenceExpiries(30),
        listRestaurants('approved'),
      ]);
    if (healthResult.status === 'fulfilled') {
      setHealth(healthResult.value);
      setHealthError('');
    } else {
      setHealth(null);
      setHealthError(healthResult.reason instanceof ApiError ? healthResult.reason.message : 'Could not load the data-health audit');
    }
    if (securityResult.status === 'fulfilled') {
      setSecurity(securityResult.value);
      setSecurityError('');
    } else {
      setSecurity(null);
      setSecurityError(securityResult.reason instanceof ApiError ? securityResult.reason.message : 'Could not load the security self-check');
    }
    if (workerResult.status === 'fulfilled') {
      setWorkerLog(workerResult.value);
      setWorkerUnavailable(false);
      setWorkerError('');
    } else {
      setWorkerLog(null);
      const reason = workerResult.reason;
      if (reason instanceof ApiError && reason.status === 404) {
        setWorkerUnavailable(true);
        setWorkerError('');
      } else {
        setWorkerUnavailable(false);
        setWorkerError(reason instanceof ApiError ? reason.message : 'Could not load the worker job log');
      }
    }
    if (licenceResult.status === 'fulfilled') {
      setLicences(licenceResult.value);
      setLicenceError('');
    } else {
      setLicences([]);
      setLicenceError(licenceResult.reason instanceof ApiError ? licenceResult.reason.message : 'Could not load licence expiries');
    }
    if (restaurantResult.status === 'fulfilled') setRestaurants(restaurantResult.value);
    setLoading(false);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const approvedCount = restaurants.length;
  const pooledCount = restaurants.filter((r) => r.pooledNumber).length;
  const orphanTotal = health ? dataHealthTotal(health) : 0;
  const auditSignal = health && security
    ? `${orphanTotal} orphan row${orphanTotal === 1 ? '' : 's'} · ${summarizeSecurity(security)}`
    : 'Audit results not loaded yet';

  function checklistSignal(item: ChecklistItem): string | null {
    if (item.signal === 'audit') return auditSignal;
    if (item.signal === 'approved') return `${approvedCount} approved restaurant${approvedCount === 1 ? '' : 's'} (licences and QR codes still need a human check)`;
    if (item.signal === 'pooled') return `${pooledCount} of ${approvedCount} approved restaurants have a pooled number assigned (forwarding still needs a live test call)`;
    return null;
  }

  return (
    <section>
      <p style={styles.muted}>
        Launch readiness is display-only. Nothing on this screen marks a checklist item done —
        the items that need a human (lawyer sign-off, WhatsApp template approval, backups,
        monitoring, the launch itself) stay "manual check" until Teji or ops confirms them.
      </p>

      {loading ? <p style={styles.muted}>Loading launch readiness…</p> : null}

      <div style={styles.card}>
        <h3 style={{ ...styles.cardTitle, margin: 0 }}>Data health</h3>
        {healthError ? (
          <p style={styles.error}>{healthError}</p>
        ) : health ? (
          <>
            <ul style={styles.list}>
              {dataHealthLines(health).map((line) => (
                <li key={line.label} style={styles.listItem}>
                  {line.label}: <strong>{line.value}</strong>
                </li>
              ))}
            </ul>
            {orphanTotal > 0 ? (
              <p style={styles.error}>{orphanTotal} orphan row(s) found — see the counts above.</p>
            ) : (
              <p style={styles.muted}>No orphan rows found.</p>
            )}
            <p style={styles.muted}>{retentionNote(undefined)}</p>
            {health.checkedAt ? <p style={styles.muted}>Checked {formatDateTime(health.checkedAt)}</p> : null}
          </>
        ) : (
          <p style={styles.muted}>Data-health audit not available yet.</p>
        )}
      </div>

      <div style={styles.card}>
        <h3 style={{ ...styles.cardTitle, margin: 0 }}>Security self-check</h3>
        {securityError ? (
          <p style={styles.error}>{securityError}</p>
        ) : security ? (
          <>
            <p style={styles.muted}>{summarizeSecurity(security)}</p>
            <ul style={styles.list}>
              {securityCheckItems(security).map((check) => (
                <li key={check.id} style={styles.listItem}>
                  {check.name}: <strong>{securityCheckLabel(check)}</strong>
                  {check.detail ? ` — ${check.detail}` : ''}
                </li>
              ))}
            </ul>
            {security.generatedAt ? <p style={styles.muted}>Checked {formatDateTime(security.generatedAt)}</p> : null}
          </>
        ) : (
          <p style={styles.muted}>Security self-check not available yet.</p>
        )}
      </div>

      <div style={styles.card}>
        <h3 style={{ ...styles.cardTitle, margin: 0 }}>Worker job log</h3>
        {workerUnavailable ? (
          <p style={styles.muted}>
            Worker log API not available yet — Lane 2 has not exposed the worker log endpoint.
            No runs are shown because none were returned, not because the worker is idle.
          </p>
        ) : workerError ? (
          <p style={styles.error}>{workerError}</p>
        ) : workerLog ? (
          workerLog.items.length === 0 ? (
            <p style={styles.muted}>No worker runs logged yet.</p>
          ) : (
            <ul style={styles.list}>
              {workerLog.items.map((run) => (
                <li key={run.id} style={styles.listItem}>
                  <strong>{run.job}</strong> — {run.outcome}
                  {run.action ? ` · ${run.action}` : ''}
                  {run.createdAt ? ` · ${formatDateTime(run.createdAt)}` : ''}
                  {run.detail ? ` · ${run.detail}` : ''}
                </li>
              ))}
            </ul>
          )
        ) : (
          <p style={styles.muted}>Worker job log not available yet.</p>
        )}
      </div>

      <div style={styles.card}>
        <h3 style={{ ...styles.cardTitle, margin: 0 }}>Licence expiries — next 30 days</h3>
        {licenceError ? (
          <p style={styles.error}>{licenceError}</p>
        ) : licences.length === 0 ? (
          <p style={styles.muted}>
            No recorded licence expires in the next 30 days. (A restaurant whose expiry was
            never recorded has no row here — "expiry not recorded", not "no expiry".)
          </p>
        ) : (
          <ul style={styles.list}>
            {licences.map((licence) => {
              const days = daysUntilExpiry(licence.expiry);
              return (
                <li key={`${licence.restaurantId}-${licence.licenceType}`} style={styles.listItem}>
                  {licence.restaurantName} — {licence.licenceType} licence
                  {licence.licenceNo ? ` ${licence.licenceNo}` : ''} expires {licence.expiry}
                  {days !== null ? (days < 0 ? ` (expired ${-days} day${-days === 1 ? '' : 's'} ago — listing must be suspended)` : ` (in ${days} day${days === 1 ? '' : 's'})`) : ''}
                </li>
              );
            })}
          </ul>
        )}
      </div>

      <div style={styles.card}>
        <h3 style={{ ...styles.cardTitle, margin: 0 }}>Go-live checklist (§20, in order)</h3>
        <p style={styles.muted}>
          Display-only. Every item below is a manual check unless live data proves it —
          and no item here is proven by an API yet, so all 11 stay manual until a human
          confirms them with evidence.
        </p>
        <ol style={{ margin: '8px 0', paddingLeft: 20 }}>
          {GO_LIVE_CHECKLIST.map((item) => (
            <li key={item.id} style={{ padding: '6px 0', borderBottom: '1px solid #F0EDE6' }}>
              {item.label}
              <br />
              <span style={styles.muted}>
                Status: manual check
                {checklistSignal(item) ? ` · ${checklistSignal(item)}` : ''}
              </span>
            </li>
          ))}
        </ol>
        <div style={styles.row}>
          <button type="button" style={styles.buttonSecondary} onClick={() => void load()} disabled={loading}>
            Refresh
          </button>
        </div>
      </div>
    </section>
  );
}
