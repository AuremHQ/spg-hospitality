import '../models/handicraft_model.dart';

/// Handicrafts calls (Phase 6 API contract, blueprint Sections 4, 11
/// and 19 — Phase 2 scope). Implemented by [ApiService] — screens
/// depend on this abstraction so widget tests can inject a fake
/// instead of doing real HTTP.
///
/// Endpoints live under the same `/api/v1` prefix as Phases 1–5 and
/// use the same `{success, data}` envelope (Phase 0
/// TransformInterceptor). Customer-facing list endpoints return
/// `data: {items, meta}`; a bare array is also accepted.
///
/// NOTE — wire shapes Lane 2 (backend handicrafts) is still building:
/// the paths below follow the existing REST conventions
/// (`/handicrafts/stores`, `/handicrafts/items`,
/// `/handicrafts/discounts`) and the entity field names in
/// `schema-mapping.md` (`handicraft_stores`, `handicraft_items`,
/// `partner_discounts`). The coordinator verifies each path against
/// Lane 2's controller at merge.
abstract class HandicraftApi {
  /// GET /handicrafts/stores — approved artisan & gift stores.
  Future<List<HandicraftStore>> getStores({int page = 1, int limit = 20});

  /// GET /handicrafts/stores/:id — one store.
  Future<HandicraftStore> getStore(String id);

  /// GET /handicrafts/stores/:id/items — the store's item catalog.
  Future<List<HandicraftItem>> getStoreItems(String storeId);

  /// GET /handicrafts/items/:id — one item, with its partner
  /// discounts.
  Future<HandicraftItem> getItem(String id);

  /// POST /handicrafts/discounts/:id/apply {price} — records one
  /// redemption of a partner discount (the customer shows the item at
  /// the store and pays the discounted price). The server needs the
  /// item price to work out the discount. Returns the updated
  /// discount with its new redemptions count.
  Future<PartnerDiscount> redeemDiscount(String discountId, {required int price});
}
