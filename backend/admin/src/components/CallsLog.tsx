/**
 * Call log screen (blueprint §5, §10, §19 item 4).
 *
 * - Restaurant admin: only their own restaurant's calls — caller masked,
 *   time, duration, outcome, recording link, linked booking when there
 *   is one. Clicking a call opens the detail view (GET /calls/:id).
 * - Super admin: all calls, with a restaurant filter.
 *
 * Recordings: the provider records every call after the consent message
 * plays. Until a real telephony provider is live there is no recording
 * URL — the UI says "Recording not available yet", never a broken link.
 * Recordings are never public: only the restaurant involved and super
 * admins can listen (§5).
 *
 * Role scoping: a restaurant admin passes the literal id "me" and the
 * backend resolves it from the JWT — the panel never asks for another
 * restaurant's calls (see api.ts).
 */
import { useCallback, useEffect, useState } from 'react';
import type { ReactElement } from 'react';
import { ApiError, getCall, listAllCalls, listRestaurants, listRestaurantCalls } from '../api';
import type { CallLog, CallOutcome, Restaurant } from '../types';
import { filterCallsByDate, formatDateTime, formatDuration, retentionNote } from '../format';
import { styles } from '../styles';

const OUTCOME_LABELS: Record<CallOutcome, string> = {
  connected: 'Connected',
  missed: 'Missed',
  voicemail: 'Voicemail',
};

type OutcomeFilter = 'all' | CallOutcome;

const OUTCOME_FILTERS: { key: OutcomeFilter; label: string }[] = [
  { key: 'all', label: 'All outcomes' },
  { key: 'connected', label: 'Connected' },
  { key: 'missed', label: 'Missed' },
  { key: 'voicemail', label: 'Voicemail' },
];

function recordingNote(call: CallLog): ReactElement {
  if (call.recordingUrl) {
    return (
      <a href={call.recordingUrl} target="_blank" rel="noreferrer">
        Listen to recording
      </a>
    );
  }
  return <>Recording not available yet</>;
}

export default function CallsLog({ isSuperAdmin }: { isSuperAdmin: boolean }): ReactElement {
  const [outcomeFilter, setOutcomeFilter] = useState<OutcomeFilter>('all');
  const [dateFilter, setDateFilter] = useState<string>('');
  const [items, setItems] = useState<CallLog[]>([]);
  const [restaurants, setRestaurants] = useState<Restaurant[]>([]);
  const [restaurantScope, setRestaurantScope] = useState<string>('all');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [selected, setSelected] = useState<CallLog | null>(null);
  const [loadingDetail, setLoadingDetail] = useState(false);
  /** The audit endpoint does not report the configured retention
   * days (§16 Q4 is still open), so the note below always uses the
   * honest "per retention policy" fallback — never an invented
   * number (merge fix, Phase 4). */

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    setSelected(null);
    try {
      const fetched = isSuperAdmin
        ? restaurantScope === 'all'
          ? await listAllCalls()
          : await listRestaurantCalls(restaurantScope)
        : await listRestaurantCalls('me');
      setItems(fetched);
    } catch (err) {
      setItems([]);
      setError(err instanceof ApiError ? err.message : 'Could not load the call log');
    } finally {
      setLoading(false);
    }
  }, [isSuperAdmin, restaurantScope]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    if (!isSuperAdmin) return;
    listRestaurants('approved')
      .then(setRestaurants)
      .catch(() => setRestaurants([]));
  }, [isSuperAdmin]);

  const visible = filterCallsByDate(
    items.filter((call) => outcomeFilter === 'all' || call.outcome === outcomeFilter),
    dateFilter,
  );

  function onOpenDetail(call: CallLog): void {
    if (selected?.id === call.id) {
      setSelected(null);
      return;
    }
    setLoadingDetail(true);
    setError('');
    getCall(call.id)
      .then(setSelected)
      .catch((err: unknown) => {
        // The list row already has the call — show it rather than leaving
        // the admin with nothing when the detail fetch fails.
        setSelected(call);
        setError(err instanceof ApiError ? err.message : 'Could not load the call detail');
      })
      .finally(() => setLoadingDetail(false));
  }

  return (
    <section>
      <div style={styles.tabs} role="tablist" aria-label="Call outcome and date filter">
        <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 14 }}>
          Outcome
          <select
            style={styles.input}
            value={outcomeFilter}
            onChange={(e) => setOutcomeFilter(e.target.value as OutcomeFilter)}
          >
            {OUTCOME_FILTERS.map((filter) => (
              <option key={filter.key} value={filter.key}>
                {filter.label}
              </option>
            ))}
          </select>
        </label>
        <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 14 }}>
          Date
          <input
            type="date"
            style={styles.input}
            value={dateFilter}
            onChange={(e) => setDateFilter(e.target.value)}
          />
        </label>
        {dateFilter ? (
          <button type="button" style={styles.buttonSecondary} onClick={() => setDateFilter('')}>
            All dates
          </button>
        ) : null}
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

      <p style={styles.muted}>
        Every booking call goes through the SPG pooled number and is recorded after the consent
        message plays. Only the restaurant involved and super admins can listen to a recording.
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
        <p style={styles.muted}>Loading call log…</p>
      ) : visible.length === 0 ? (
        <div style={styles.empty}>
          {dateFilter
            ? `No calls on ${dateFilter}${outcomeFilter === 'all' ? '' : ` with outcome ${OUTCOME_LABELS[outcomeFilter].toLowerCase()}`}.`
            : outcomeFilter === 'all'
              ? 'No calls yet. Calls appear here when a customer dials the pooled number.'
              : `No ${OUTCOME_LABELS[outcomeFilter].toLowerCase()} calls.`}
        </div>
      ) : (
        <ul style={{ listStyle: 'none', padding: 0, margin: 0 }}>
          {visible.map((call) => (
            <li key={call.id} style={styles.card}>
              <h3 style={styles.cardTitle}>
                {call.callerPhoneMasked ?? 'Caller not recorded'}
                <span style={styles.badge}>{OUTCOME_LABELS[call.outcome]}</span>
              </h3>
              <p style={styles.muted}>
                {formatDateTime(call.startTime ?? call.createdAt)}
                {' · '}
                {formatDuration(call.durationSeconds)}
                {isSuperAdmin && call.restaurantName ? ` · ${call.restaurantName}` : ''}
              </p>
              <p style={styles.muted}>
                {call.pooledNumberUsed ? `Called via pooled number ${call.pooledNumberUsed}` : 'Pooled number not recorded'}
                {call.bookingId ? ` · Booking: ${call.bookingId}` : ''}
              </p>
              <div style={styles.row}>
                <button
                  type="button"
                  style={styles.buttonSecondary}
                  disabled={loadingDetail}
                  onClick={() => onOpenDetail(call)}
                >
                  {selected?.id === call.id ? 'Hide details' : 'View details'}
                </button>
                <span style={{ alignSelf: 'center', fontSize: 14 }}>{recordingNote(call)}</span>
              </div>
            </li>
          ))}
        </ul>
      )}

      {selected ? (
        <div style={styles.detail}>
          <h3 style={styles.detailTitle}>Call — {selected.callerPhoneMasked ?? 'Caller not recorded'}</h3>
          <dl>
            <dt><strong>Outcome</strong></dt>
            <dd style={styles.muted}>{OUTCOME_LABELS[selected.outcome]}</dd>
            <dt><strong>Started</strong></dt>
            <dd style={styles.muted}>{formatDateTime(selected.startTime ?? selected.createdAt)}</dd>
            <dt><strong>Duration</strong></dt>
            <dd style={styles.muted}>{formatDuration(selected.durationSeconds)}</dd>
            {selected.restaurantName ? (
              <>
                <dt><strong>Restaurant</strong></dt>
                <dd style={styles.muted}>{selected.restaurantName}</dd>
              </>
            ) : null}
            <dt><strong>Pooled number used</strong></dt>
            <dd style={styles.muted}>{selected.pooledNumberUsed ?? 'Not recorded'}</dd>
            {selected.bookingId ? (
              <>
                <dt><strong>Linked booking</strong></dt>
                <dd style={styles.muted}>{selected.bookingId}</dd>
              </>
            ) : null}
            <dt><strong>Recording</strong></dt>
            <dd style={styles.muted}>{recordingNote(selected)}</dd>
          </dl>
          <p style={styles.muted}>
            {retentionNote(undefined)} A customer can ask for their call recordings to be
            deleted — the super admin handles the request.
          </p>
        </div>
      ) : null}
    </section>
  );
}
