/**
 * Pooled-number assignment (super admin only; blueprint §5).
 *
 * Each restaurant gets one pooled number from the SPG pool for booking
 * calls, and a SEPARATE number for support calls — they never mix. The
 * customer only ever sees the pooled number; the provider forwards the
 * call to the restaurant's real number and records it.
 *
 * The list shows each approved restaurant's current booking number (the
 * restaurant record's pooled_number) and its support number. There is no
 * GET endpoint for assignments in the Phase 3 contract, so the support
 * number shows "Not assigned yet" until the super admin assigns it here
 * (or a later GET endpoint reports it); a number assigned in this session
 * is shown from the assign response until the page reloads.
 */
import { useCallback, useEffect, useState } from 'react';
import type { ReactElement } from 'react';
import { ApiError, assignPooledNumbers, listRestaurants } from '../api';
import type { Restaurant } from '../types';
import { isValidPooledNumber, normalisePooledNumber } from '../format';
import { styles } from '../styles';

interface AssignmentState {
  bookingNumber: string | null;
  supportNumber: string | null;
}

export default function PooledNumbersView(): ReactElement {
  const [restaurants, setRestaurants] = useState<Restaurant[]>([]);
  const [assigned, setAssigned] = useState<Record<string, AssignmentState>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [actingId, setActingId] = useState<string | null>(null);
  const [bookingInput, setBookingInput] = useState<Record<string, string>>({});
  const [supportInput, setSupportInput] = useState<Record<string, string>>({});

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const fetched = await listRestaurants('approved');
      setRestaurants(fetched);
    } catch (err) {
      setRestaurants([]);
      setError(err instanceof ApiError ? err.message : 'Could not load restaurants');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  function currentAssignment(restaurant: Restaurant): AssignmentState {
    return {
      bookingNumber: assigned[restaurant.id]?.bookingNumber ?? restaurant.pooledNumber ?? null,
      supportNumber: assigned[restaurant.id]?.supportNumber ?? null,
    };
  }

  function onAssign(restaurant: Restaurant): void {
    const bookingRaw = (bookingInput[restaurant.id] ?? '').trim();
    const supportRaw = (supportInput[restaurant.id] ?? '').trim();
    if (!isValidPooledNumber(bookingRaw)) {
      setError(`Booking number for ${restaurant.name} is not a valid phone number (optional +, 10–15 digits).`);
      return;
    }
    if (!isValidPooledNumber(supportRaw)) {
      setError(`Support number for ${restaurant.name} is not a valid phone number (optional +, 10–15 digits).`);
      return;
    }
    const bookingNumber = normalisePooledNumber(bookingRaw);
    const supportNumber = normalisePooledNumber(supportRaw);
    if (bookingNumber === supportNumber) {
      setError(`Booking and support numbers for ${restaurant.name} must be different — they never mix.`);
      return;
    }
    setActingId(restaurant.id);
    setError('');
    assignPooledNumbers(restaurant.id, { bookingNumber, supportNumber })
      .then((result) => {
        setAssigned((prev) => ({
          ...prev,
          [restaurant.id]: {
            bookingNumber: result.bookingNumber ?? bookingNumber,
            supportNumber: result.supportNumber ?? supportNumber,
          },
        }));
        setNotice(`Assigned pooled numbers to ${restaurant.name}: booking ${bookingNumber}, support ${supportNumber}.`);
        setBookingInput((prev) => ({ ...prev, [restaurant.id]: '' }));
        setSupportInput((prev) => ({ ...prev, [restaurant.id]: '' }));
      })
      .catch((err: unknown) => {
        setError(err instanceof ApiError ? err.message : 'Assign failed');
      })
      .finally(() => setActingId(null));
  }

  return (
    <section>
      <p style={styles.muted}>
        One pooled number per restaurant for booking calls, and a separate number for support calls.
        Customers only ever see the pooled number — the provider forwards the call to the
        restaurant&apos;s real number and records it.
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
        <p style={styles.muted}>Loading restaurants…</p>
      ) : restaurants.length === 0 ? (
        <div style={styles.empty}>No approved restaurants yet. Pooled numbers are assigned once a restaurant is approved.</div>
      ) : (
        <ul style={{ listStyle: 'none', padding: 0, margin: 0 }}>
          {restaurants.map((restaurant) => {
            const current = currentAssignment(restaurant);
            const acting = actingId === restaurant.id;
            return (
              <li key={restaurant.id} style={styles.card}>
                <h3 style={styles.cardTitle}>{restaurant.name}</h3>
                <p style={styles.muted}>
                  Booking number: {current.bookingNumber ?? 'Not assigned yet'}
                  {' · '}
                  Support number: {current.supportNumber ?? 'Not assigned yet'}
                </p>
                <label style={styles.label}>
                  Booking number (pooled, for booking calls)
                  <input
                    style={styles.input}
                    value={bookingInput[restaurant.id] ?? ''}
                    onChange={(e) => setBookingInput((prev) => ({ ...prev, [restaurant.id]: e.target.value }))}
                    placeholder={current.bookingNumber ?? 'e.g. +91 98765 43210'}
                  />
                </label>
                <label style={styles.label}>
                  Support number (pooled, for support calls — must differ)
                  <input
                    style={styles.input}
                    value={supportInput[restaurant.id] ?? ''}
                    onChange={(e) => setSupportInput((prev) => ({ ...prev, [restaurant.id]: e.target.value }))}
                    placeholder={current.supportNumber ?? 'e.g. +91 98765 43211'}
                  />
                </label>
                <div style={styles.row}>
                  <button
                    type="button"
                    style={acting ? styles.buttonDisabled : styles.button}
                    disabled={acting}
                    onClick={() => onAssign(restaurant)}
                  >
                    {acting ? 'Working…' : 'Assign numbers'}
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
