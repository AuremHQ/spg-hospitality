import '../models/walkin_model.dart';

/// Walk-in calls (Phase 4 API contract, blueprint Sections 4, 11 and
/// 19 item 8). Implemented by [ApiService] — screens depend on this
/// abstraction so widget tests can inject a fake instead of doing
/// real HTTP.
///
/// Endpoints live under the same `/api/v1` prefix as Phases 1–3 and
/// use the same `{success, data}` envelope (Phase 0
/// TransformInterceptor).
///
/// VERIFIED CONTRACT (merge fix, Phase 4 — checked field-by-field
/// against Lane 1's backend controller):
/// - POST /restaurants/:id/waitlist {partySize, guestName,
///   guestPhone} returns the created walk-in as `data` (Section 11
///   fields in camelCase: `id`, `restaurantId`, `partySize`,
///   `waitlistNumber`, `estimatedWaitMinutes`, `status`, `joinedAt`).
///   Joins are anonymous — there is no customer lookup, so the app
///   tracks its entry by the id returned at join.
/// - GET /walkins/:id/status returns the public status shape as
///   `data`: `id`, `restaurantId`, `waitlistNumber`, `position`
///   (1-based place among today's live parties, null once finished),
///   `partySize`, `status`, `estimatedWaitMinutes`, `joinedAt`,
///   `calledAt`. No guest name/phone is ever returned.
/// - POST /walkins/:id/leave marks the walk-in `left` and returns
///   the updated status shape as `data`. A finished party gets a 409.
/// - `position` comes from the backend; the app never derives it
///   from `waitlistNumber` — waitlist numbers are never reused
///   within a day, so they are not positions.
abstract class WalkinApi {
  /// POST /restaurants/:id/waitlist — join the waitlist. Returns the
  /// new entry with its waitlist number and estimated wait.
  Future<Walkin> joinWalkin(
    String restaurantId,
    JoinWalkinRequest request,
  );

  /// GET /walkins/:id/status — public status for one entry.
  /// Throws when the entry does not exist (404).
  Future<Walkin> getWalkinStatus(String id);

  /// POST /walkins/:id/leave — leave the waitlist. Returns the
  /// updated entry (status "left").
  Future<Walkin> leaveWalkin(String id);
}
