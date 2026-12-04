/**
 * Offers management (blueprint §14 item 12, §11 `offers` table):
 * create / update / expire offers — flat % / flat amount / happy
 * hour / prebook. Restaurant admin manages only their own
 * restaurant's offers ('me'); super admin picks a restaurant from
 * the approved list (or views all).
 *
 * Endpoints are the ASSUMED Lane 2 contract in api.ts (not in the
 * Phase 5 base — verify at merge). No loyalty-points currency is
 * offered — the blueprint does not specify one. Repeat-customer
 * offers are offers flagged `repeatCustomer` (the Lane 2 flag).
 */
import { useCallback, useEffect, useState } from 'react';
import type { ReactElement } from 'react';
import {
  ApiError,
  createOffer,
  expireOffer,
  listAllOffers,
  listOffers,
  listRestaurants,
  updateOffer,
} from '../api';
import type { Offer, OfferType, Restaurant } from '../types';
import { formatDateLong, offerDisplayStatus, offerValueText, todayIsoDate } from '../format';
import { styles } from '../styles';

const OFFER_TYPES: { key: OfferType; label: string }[] = [
  { key: 'flat_pct', label: 'Flat % off' },
  { key: 'flat_amt', label: 'Flat amount off (₹)' },
  { key: 'happy_hour', label: 'Happy hour' },
  { key: 'prebook', label: 'Prebook' },
];

export default function OffersManager({ isSuperAdmin }: { isSuperAdmin: boolean }): ReactElement {
  const [restaurantId, setRestaurantId] = useState('');
  const [restaurants, setRestaurants] = useState<Restaurant[]>([]);
  const [offers, setOffers] = useState<Offer[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [acting, setActing] = useState(false);

  const [type, setType] = useState<OfferType>('flat_pct');
  const [value, setValue] = useState('');
  const [validFrom, setValidFrom] = useState(() => todayIsoDate());
  const [validTo, setValidTo] = useState(() => todayIsoDate());
  const [terms, setTerms] = useState('');
  const [repeatCustomer, setRepeatCustomer] = useState(false);
  const [editValue, setEditValue] = useState<Record<string, string>>({});
  const [editTerms, setEditTerms] = useState<Record<string, string>>({});

  useEffect(() => {
    if (!isSuperAdmin) return;
    let cancelled = false;
    listRestaurants('approved')
      .then((fetched) => {
        if (!cancelled) setRestaurants(fetched);
      })
      .catch(() => {
        if (!cancelled) setRestaurants([]);
      });
    return () => {
      cancelled = true;
    };
  }, [isSuperAdmin]);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      if (isSuperAdmin) {
        setOffers(restaurantId ? await listOffers(restaurantId) : await listAllOffers());
      } else {
        setOffers(await listOffers('me'));
      }
    } catch (err) {
      setOffers([]);
      setError(err instanceof ApiError ? err.message : 'Could not load offers');
    } finally {
      setLoading(false);
    }
  }, [restaurantId, isSuperAdmin]);

  useEffect(() => {
    void load();
  }, [load]);

  function createTargetId(): string | null {
    if (!isSuperAdmin) return 'me';
    if (!restaurantId) {
      setError('Pick a restaurant first — a super admin creates an offer for one restaurant.');
      return null;
    }
    return restaurantId;
  }

  async function onCreate(): Promise<void> {
    const targetId = createTargetId();
    if (!targetId) return;
    const parsedValue = Number(value);
    if (!Number.isFinite(parsedValue) || parsedValue <= 0) {
      setError('Enter an offer value greater than 0 (a % for flat %, an amount in ₹ otherwise).');
      return;
    }
    if (type === 'flat_pct' && parsedValue > 100) {
      setError('A flat % offer cannot be over 100%.');
      return;
    }
    if (!validFrom || !validTo || validTo < validFrom) {
      setError('Pick a valid date range — valid-to must be on or after valid-from.');
      return;
    }
    setActing(true);
    setError('');
    try {
      await createOffer({
        restaurantId: targetId,
        type,
        value: parsedValue,
        validFrom,
        validTo,
        terms: terms.trim() || undefined,
        repeatCustomer,
      });
      setNotice('Offer created.');
      setValue('');
      setTerms('');
      setRepeatCustomer(false);
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Create failed');
    } finally {
      setActing(false);
    }
  }

  async function onUpdateValue(offer: Offer): Promise<void> {
    const parsedValue = Number(editValue[offer.id] ?? '');
    if (!Number.isFinite(parsedValue) || parsedValue <= 0) {
      setError('Enter an offer value greater than 0.');
      return;
    }
    setActing(true);
    setError('');
    try {
      await updateOffer(offer.restaurantId, offer.id, {
        value: parsedValue,
        terms: (editTerms[offer.id] ?? offer.terms ?? '').trim() || null,
      });
      setNotice('Offer updated.');
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Update failed');
    } finally {
      setActing(false);
    }
  }

  async function onExpire(offer: Offer): Promise<void> {
    if (!window.confirm(`Expire this offer (${offerValueText(offer)})? Customers can no longer use it.`)) return;
    setActing(true);
    setError('');
    try {
      await expireOffer(offer.restaurantId, offer.id);
      setNotice('Offer expired.');
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Expire failed');
    } finally {
      setActing(false);
    }
  }

  return (
    <section>
      <div style={styles.card}>
        <div style={styles.row}>
          {isSuperAdmin ? (
            <label style={{ ...styles.label, margin: 0 }}>
              Restaurant
              <select
                style={styles.input}
                value={restaurantId}
                onChange={(e) => setRestaurantId(e.target.value)}
              >
                <option value="">All restaurants</option>
                {restaurants.map((restaurant) => (
                  <option key={restaurant.id} value={restaurant.id}>
                    {restaurant.name}
                  </option>
                ))}
              </select>
            </label>
          ) : (
            <p style={styles.muted}>Your restaurant&apos;s offers only.</p>
          )}
          <button type="button" style={styles.buttonSecondary} onClick={() => void load()} disabled={loading}>
            Refresh
          </button>
        </div>
      </div>

      <div style={styles.card}>
        <h3 style={{ ...styles.cardTitle, margin: 0 }}>New offer</h3>
        <div style={styles.row}>
          <label style={{ ...styles.label, margin: 0 }}>
            Type
            <select style={styles.input} value={type} onChange={(e) => setType(e.target.value as OfferType)}>
              {OFFER_TYPES.map((item) => (
                <option key={item.key} value={item.key}>
                  {item.label}
                </option>
              ))}
            </select>
          </label>
          <label style={{ ...styles.label, margin: 0 }}>
            Value {type === 'flat_pct' ? '(%)' : '(₹)'}
            <input
              style={styles.input}
              inputMode="decimal"
              value={value}
              onChange={(e) => setValue(e.target.value)}
              placeholder={type === 'flat_pct' ? 'e.g. 20' : 'e.g. 200'}
            />
          </label>
          <label style={{ ...styles.label, margin: 0 }}>
            Valid from
            <input
              style={styles.input}
              type="date"
              value={validFrom}
              onChange={(e) => setValidFrom(e.target.value)}
            />
          </label>
          <label style={{ ...styles.label, margin: 0 }}>
            Valid to
            <input
              style={styles.input}
              type="date"
              value={validTo}
              onChange={(e) => setValidTo(e.target.value)}
            />
          </label>
        </div>
        <label style={styles.label}>
          Terms (shown to the customer)
          <input
            style={styles.input}
            value={terms}
            onChange={(e) => setTerms(e.target.value)}
            placeholder="e.g. Valid on dine-in only, lunch hours"
          />
        </label>
        <label style={styles.label}>
          <input
            type="checkbox"
            checked={repeatCustomer}
            onChange={(e) => setRepeatCustomer(e.target.checked)}
          />{' '}
          Repeat-customer offer
        </label>
        <div style={styles.row}>
          <button
            type="button"
            style={acting ? styles.buttonDisabled : styles.button}
            disabled={acting}
            onClick={() => void onCreate()}
          >
            {acting ? 'Working…' : 'Create offer'}
          </button>
        </div>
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
        <p style={styles.muted}>Loading offers…</p>
      ) : offers.length === 0 ? (
        <div style={styles.empty}>No offers yet.</div>
      ) : (
        <ul style={{ listStyle: 'none', padding: 0, margin: 0 }}>
          {offers.map((offer) => {
            const displayStatus = offerDisplayStatus(offer);
            return (
              <li key={offer.id} style={styles.card}>
                <h3 style={styles.cardTitle}>
                  {offerValueText(offer)}
                  <span style={styles.badge}>{displayStatus}</span>
                  {offer.repeatCustomer ? <span style={styles.badge}>Repeat customer</span> : null}
                </h3>
                <p style={styles.muted}>
                  {offer.restaurantName ?? ''}
                  {offer.restaurantName ? ' · ' : ''}
                  {formatDateLong(offer.validFrom)} to {formatDateLong(offer.validTo)}
                  {offer.terms ? ` · ${offer.terms}` : ''}
                </p>
                {displayStatus === 'live' ? (
                  <div>
                    <div style={styles.row}>
                      <label style={{ ...styles.label, margin: 0 }}>
                        New value {offer.type === 'flat_pct' ? '(%)' : '(₹)'}
                        <input
                          style={styles.input}
                          inputMode="decimal"
                          value={editValue[offer.id] ?? String(offer.value)}
                          onChange={(e) =>
                            setEditValue((current) => ({ ...current, [offer.id]: e.target.value }))
                          }
                        />
                      </label>
                      <label style={{ ...styles.label, margin: 0 }}>
                        Terms
                        <input
                          style={styles.input}
                          value={editTerms[offer.id] ?? offer.terms ?? ''}
                          onChange={(e) =>
                            setEditTerms((current) => ({ ...current, [offer.id]: e.target.value }))
                          }
                        />
                      </label>
                      <button
                        type="button"
                        style={acting ? styles.buttonDisabled : styles.buttonSecondary}
                        disabled={acting}
                        onClick={() => void onUpdateValue(offer)}
                      >
                        Update
                      </button>
                      <button
                        type="button"
                        style={acting ? styles.buttonDisabled : styles.buttonReject}
                        disabled={acting}
                        onClick={() => void onExpire(offer)}
                      >
                        Expire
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
