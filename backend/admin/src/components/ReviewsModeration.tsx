/**
 * Reviews moderation screen (blueprint §4, §10, §11, §19 item 8).
 *
 * - Restaurant admin: reviews for their own restaurant — read them,
 *   reply to them, and mark abusive ones flagged/hidden.
 * - Super admin: reviews across every approved restaurant, with a
 *   restaurant filter, paginated (20 per page, §20).
 *
 * Role scoping: a restaurant admin passes the literal id "me" and the
 * backend resolves it from the JWT — the panel never asks for another
 * restaurant's reviews (see api.ts).
 *
 * Flag/hide is a LOCAL admin-only marked state (a Set of review ids
 * held in this screen). There is NO flag/hide endpoint in the Phase 4
 * backend contract, so the panel does NOT invent one: a flagged review
 * is marked for the admin team only, is NOT hidden from customers by
 * this action, and the mark is lost on reload. The UI says so on every
 * flagged review. If Lane 1 adds POST /reviews/:id/flag, wire it in
 * api.ts and drop the local-only note.
 *
 * Reply IS a real backend action: POST /reviews/:id/reply { reply }
 * stores the restaurant reply on the review (§11 reviews.reply).
 */
import { useCallback, useEffect, useState } from 'react';
import type { ReactElement } from 'react';
import {
  ApiError,
  listAllReviews,
  listRestaurants,
  listReviews,
  replyToReview,
} from '../api';
import type { PaginatedList, Restaurant, Review } from '../types';
import { formatAverageRating, formatDateTime, formatStars } from '../format';
import { styles } from '../styles';

const PAGE_SIZE = 20;

export default function ReviewsModeration({ isSuperAdmin }: { isSuperAdmin: boolean }): ReactElement {
  const [page, setPage] = useState<PaginatedList<Review> | null>(null);
  const [pageNumber, setPageNumber] = useState(1);
  const [restaurants, setRestaurants] = useState<Restaurant[]>([]);
  const [restaurantScope, setRestaurantScope] = useState<string>('all');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [replyingTo, setReplyingTo] = useState<string | null>(null);
  const [replyText, setReplyText] = useState('');
  const [acting, setActing] = useState(false);
  /** Local-only marks (see header): flagged = abusive, hidden = hidden
   * from customers in the admin's view. Never sent to the backend. */
  const [flagged, setFlagged] = useState<Set<string>>(new Set());
  const [hidden, setHidden] = useState<Set<string>>(new Set());

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    setReplyingTo(null);
    setReplyText('');
    try {
      const fetched = isSuperAdmin
        ? restaurantScope === 'all'
          ? await listAllReviews(pageNumber, PAGE_SIZE)
          : await listReviews(restaurantScope, pageNumber, PAGE_SIZE)
        : await listReviews('me', pageNumber, PAGE_SIZE);
      setPage(fetched);
    } catch (err) {
      setPage(null);
      setError(err instanceof ApiError ? err.message : 'Could not load reviews');
    } finally {
      setLoading(false);
    }
  }, [isSuperAdmin, restaurantScope, pageNumber]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    if (!isSuperAdmin) return;
    listRestaurants('approved')
      .then(setRestaurants)
      .catch(() => setRestaurants([]));
  }, [isSuperAdmin]);

  const items = page?.items ?? [];
  const meta = page?.meta;

  function toggleFlag(id: string): void {
    setFlagged((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function toggleHide(id: string): void {
    setHidden((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  async function onSendReply(review: Review): Promise<void> {
    const trimmed = replyText.trim();
    if (!trimmed) {
      setError('Write the reply first.');
      return;
    }
    if (!review.restaurantId) {
      setError('This review has no restaurant attached — cannot post a reply.');
      return;
    }
    setActing(true);
    setError('');
    try {
      await replyToReview(review.restaurantId, review.id, trimmed);
      setNotice(`Reply posted to the ${review.rating}★ review.`);
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not post the reply');
    } finally {
      setActing(false);
    }
  }

  return (
    <section>
      {isSuperAdmin ? (
        <div style={styles.tabs} aria-label="Restaurant filter">
          <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 14 }}>
            Restaurant
            <select
              style={styles.input}
              value={restaurantScope}
              onChange={(e) => {
                setRestaurantScope(e.target.value);
                setPageNumber(1);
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
        Customers rate and review after a visit. The restaurant can reply to a review.
        Flagging a review here only marks it for the admin team — it does not hide it
        from customers and is not saved to the server (there is no flag endpoint yet).
      </p>

      {!loading && page ? (
        <p style={styles.muted}>
          {formatAverageRating(items)}
          {meta ? ` · Page ${meta.page} of ${meta.totalPages} (${meta.total} total)` : ''}
        </p>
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
        <p style={styles.muted}>Loading reviews…</p>
      ) : items.length === 0 ? (
        <div style={styles.empty}>No reviews yet. Reviews appear here after a customer visits and rates.</div>
      ) : (
        <ul style={{ listStyle: 'none', padding: 0, margin: 0 }}>
          {items.map((review) => {
            const isFlagged = flagged.has(review.id);
            const isHidden = hidden.has(review.id);
            return (
              <li key={review.id} style={styles.card}>
                <h3 style={styles.cardTitle}>
                  {formatStars(review.rating)}
                  {isFlagged ? <span style={styles.badge}>Flagged — admin note only</span> : null}
                  {isHidden ? <span style={styles.badge}>Hidden in this view</span> : null}
                </h3>
                <p style={styles.muted}>
                  {review.customerName ?? 'Customer not named'}
                  {isSuperAdmin && review.restaurantName ? ` · ${review.restaurantName}` : ''}
                  {` · ${formatDateTime(review.createdAt)}`}
                </p>
                <p>{review.text ?? 'No written review — rating only.'}</p>
                {review.reply ? (
                  <p style={styles.muted}>
                    <strong>Restaurant reply:</strong> {review.reply}
                  </p>
                ) : null}
                {isFlagged ? (
                  <p style={styles.muted}>
                    Flagged as abusive by an admin. This mark is local only — the review is
                    still visible to customers until a real moderation endpoint exists.
                  </p>
                ) : null}
                <div style={styles.row}>
                  {review.reply ? null : (
                    <button
                      type="button"
                      style={styles.buttonSecondary}
                      onClick={() => {
                        setReplyingTo(replyingTo === review.id ? null : review.id);
                        setReplyText('');
                        setError('');
                      }}
                    >
                      {replyingTo === review.id ? 'Cancel reply' : 'Reply'}
                    </button>
                  )}
                  <button type="button" style={styles.buttonSecondary} onClick={() => toggleFlag(review.id)}>
                    {isFlagged ? 'Unflag' : 'Flag as abusive'}
                  </button>
                  <button type="button" style={styles.buttonSecondary} onClick={() => toggleHide(review.id)}>
                    {isHidden ? 'Unhide' : 'Hide in this view'}
                  </button>
                </div>
                {replyingTo === review.id ? (
                  <div>
                    <label style={styles.label} htmlFor={`review-reply-${review.id}`}>
                      Reply to this review (shown publicly under the review)
                    </label>
                    <textarea
                      id={`review-reply-${review.id}`}
                      style={styles.textarea}
                      value={replyText}
                      onChange={(e) => setReplyText(e.target.value)}
                      placeholder="Thank you for visiting…"
                    />
                    <div style={styles.row}>
                      <button
                        type="button"
                        style={acting ? styles.buttonDisabled : styles.buttonApprove}
                        disabled={acting}
                        onClick={() => void onSendReply(review)}
                      >
                        {acting ? 'Posting…' : 'Post reply'}
                      </button>
                    </div>
                  </div>
                ) : null}
              </li>
            );
          })}
        </ul>
      )}

      {meta && meta.totalPages > 1 ? (
        <div style={styles.row}>
          <button
            type="button"
            style={styles.buttonSecondary}
            disabled={pageNumber <= 1 || loading}
            onClick={() => setPageNumber((n) => Math.max(1, n - 1))}
          >
            Previous page
          </button>
          <span style={{ alignSelf: 'center', fontSize: 14 }}>
            Page {meta.page} of {meta.totalPages}
          </span>
          <button
            type="button"
            style={styles.buttonSecondary}
            disabled={pageNumber >= meta.totalPages || loading}
            onClick={() => setPageNumber((n) => n + 1)}
          >
            Next page
          </button>
        </div>
      ) : null}
    </section>
  );
}
