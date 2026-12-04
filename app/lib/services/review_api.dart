import '../models/review_model.dart';

/// Review calls (Phase 4 API contract, blueprint Sections 4, 11 and
/// 19 item 15). Implemented by [ApiService] — screens depend on this
/// abstraction so widget tests can inject a fake instead of doing
/// real HTTP.
///
/// Endpoints live under the same `/api/v1` prefix as Phases 1–3 and
/// use the same `{success, data}` envelope (Phase 0
/// TransformInterceptor).
///
/// VERIFIED CONTRACT (merge fix, Phase 4 — checked field-by-field
/// against Lane 1's backend controller):
/// - GET /restaurants/:id/reviews?page=&limit= returns
///   `data: {items: [...], meta: {page, limit, total, totalPages},
///   averageRating, reviewCount}`. A bare list is also accepted
///   (average computed from the rows — see [ReviewPage]).
/// - POST /restaurants/:id/reviews {rating, text, photos?} returns
///   the created review as `data`. The booking rule is enforced
///   server-side from the signed-in customer — no booking id is
///   sent, and the backend does not 409 on duplicate reviews.
/// - Review rows carry the Section 11 fields in camelCase
///   (`id`, `restaurantId`, `rating`, `text`, `reply`, `createdAt`)
///   plus an optional joined `customerName`. Photo upload is NOT
///   sent: the `reviews` table has a `photos` column but there is no
///   upload endpoint yet, so the app does not offer it (same rule as
///   the payment screenshot in Phase 3).
abstract class ReviewApi {
  /// GET /restaurants/:id/reviews — newest first, paginated.
  Future<ReviewPage> getRestaurantReviews(
    String restaurantId, {
    int page = 1,
    int limit = 20,
  });

  /// POST /restaurants/:id/reviews — rating 1–5 plus optional text.
  /// Throws [ApiException] with "You already reviewed this visit"
  /// only if the backend ever answers 409 (kept defensively).
  Future<Review> createReview(
    String restaurantId,
    CreateReviewRequest request,
  );
}
