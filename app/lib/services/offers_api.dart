import '../models/offer_loyalty_model.dart';

/// Offers + referral/loyalty calls (Phase 6 API contract, blueprint
/// Section 14 item 12). Implemented by [ApiService] — screens depend
/// on this abstraction so widget tests can inject a fake instead of
/// doing real HTTP.
///
/// Endpoints live under the same `/api/v1` prefix as Phases 1–5 and
/// use the same `{success, data}` envelope (Phase 0
/// TransformInterceptor). Customer-facing list endpoints return
/// `data: {items, meta}`; a bare array is also accepted.
///
/// The paths below are the verified backend paths (coordinator
/// merge check, Dec 4 2026): `GET /offers` (global live list),
/// `POST /loyalty/referral-code` + `GET /loyalty/referrals`. There
/// is NO loyalty-points currency in the blueprint — repeat-customer
/// offers are offer rows flagged for repeat customers, and a referral
/// reward is an offer row.
abstract class OffersApi {
  /// GET /offers — active offers (restaurant offers + repeat-customer
  /// offers). Pass `repeatCustomer: true` for repeat-customer offers
  /// only.
  Future<List<Offer>> getOffers({bool? repeatCustomer});

  /// Referrals — POST /loyalty/referral-code for the signed-in
  /// customer's code + GET /loyalty/referrals for the people who
  /// signed up with it and each reward's status.
  Future<ReferralInfo> getMyReferrals();
}
