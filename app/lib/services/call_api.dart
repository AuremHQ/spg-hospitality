import '../models/call_model.dart';

/// Call calls (Phase 3 API contract, blueprint Section 5). Implemented
/// by [ApiService] — screens depend on this abstraction so widget tests
/// can inject a fake instead of doing real HTTP.
///
/// Endpoints live under the same `/api/v1` prefix as Phases 1–2 and use
/// the same `{success, data}` envelope (Phase 0 TransformInterceptor).
abstract class CallApi {
  /// POST /restaurants/:id/call { bookingId? } — asks the backend for
  /// the number to dial for this restaurant. Returns the pooled number
  /// plus whether the provider is available and, when it is not, the
  /// direct fallback number. The app shows the consent notice and
  /// only dials after the customer accepts.
  Future<CallNumber> requestCallNumber(
    String restaurantId, {
    String? bookingId,
  });

  /// GET /restaurants/:id/calls — the signed-in customer's calls to
  /// this restaurant, newest first.
  Future<List<RestaurantCall>> getRestaurantCalls(String restaurantId);

  /// GET /calls/:id — one call log row (time, duration, outcome,
  /// recording link when there is one).
  Future<RestaurantCall> getCall(String id);
}
