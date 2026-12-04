import '../models/menu_model.dart';
import '../models/restaurant_model.dart';

/// One page of the GET /restaurants list.
class RestaurantPage {
  const RestaurantPage({
    required this.items,
    required this.page,
    required this.limit,
    required this.total,
  });

  final List<Restaurant> items;
  final int page;
  final int limit;
  final int total;

  bool get hasMore => (page - 1) * limit + items.length < total;
}

/// Public restaurant-discovery calls (Phase 1 API contract,
/// `../phase-1/schema-mapping.md`). Implemented by [ApiService]; screens
/// depend on this abstraction so widget tests can inject a fake instead
/// of doing real HTTP.
abstract class RestaurantApi {
  /// GET /restaurants — only `approved` restaurants are listed.
  /// `sort` is one of `distance` | `rating` | `name`. `sort=distance`
  /// needs `lat` + `lng`; restaurants without a location sort last.
  Future<RestaurantPage> getRestaurants({
    String? q,
    String? cuisine,
    bool? veg,
    bool? alcohol,
    bool? openNow,
    double? lat,
    double? lng,
    String sort,
    int page,
    int limit,
  });

  /// GET /restaurants/:id — restaurant + operating hours + active
  /// offers + table summary.
  Future<RestaurantDetail> getRestaurant(String id);

  /// GET /restaurants/:id/menu — fixed-price set menus (with `dishes`)
  /// and a-la-carte items.
  Future<List<MenuItem>> getRestaurantMenu(String id);
}
