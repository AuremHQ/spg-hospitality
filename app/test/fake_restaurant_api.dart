import 'package:spg_hospitality/models/menu_model.dart';
import 'package:spg_hospitality/models/restaurant_model.dart';
import 'package:spg_hospitality/services/restaurant_api.dart';

/// In-memory fake of [RestaurantApi] for widget tests — no HTTP.
/// Applies the same filters the real endpoint applies (q, cuisine, veg,
/// alcohol, openNow, sort) and records the last call so tests can assert
/// which query the screen sent.
///
/// Mock data uses the verified Phase 1-prep seed restaurants (Moets,
/// Dramz, Brewtally) and keeps the seed's PLACEHOLDER dish names.
class FakeRestaurantApi implements RestaurantApi {
  FakeRestaurantApi({List<Restaurant>? restaurants})
    : restaurants = restaurants ?? _seedRestaurants();

  static List<Restaurant> _seedRestaurants() {
    return <Restaurant>[
      const Restaurant(
        id: 'r-moets',
        name: 'Moets Since 1965',
        address: 'Moets, Connaught Place, New Delhi',
        cuisines: <String>['North Indian', 'Mughlai', 'Kebab', 'Seafood'],
        priceForTwo: 2000,
        rating: 4.3,
        status: 'approved',
        servesVeg: true,
        servesAlcohol: true,
        hasActiveOffer: true,
        isOpenNow: true,
        distanceKm: 1.2,
      ),
      const Restaurant(
        id: 'r-dramz',
        name: 'Dramz Delhi',
        address: 'Dramz, Mehrauli, New Delhi',
        cuisines: <String>['Continental', 'European', 'Italian'],
        priceForTwo: 2800,
        rating: 4.1,
        status: 'approved',
        servesVeg: null,
        servesAlcohol: true,
        hasActiveOffer: true,
        isOpenNow: false,
      ),
      const Restaurant(
        id: 'r-brewtally',
        name: 'Brewtally Honest Brewery',
        address: 'Brewtally, Connaught Place, New Delhi',
        cuisines: <String>['North Indian', 'Italian', 'Mexican'],
        priceForTwo: 2500,
        rating: 4.5,
        status: 'approved',
        servesVeg: null,
        servesAlcohol: true,
        hasActiveOffer: true,
        isOpenNow: true,
        distanceKm: 0.4,
      ),
    ];
  }

  List<Restaurant> restaurants;

  /// Last query the screen sent, for assertions.
  Map<String, Object?> lastQuery = <String, Object?>{};

  @override
  Future<RestaurantPage> getRestaurants({
    String? q,
    String? cuisine,
    bool? veg,
    bool? alcohol,
    bool? openNow,
    double? lat,
    double? lng,
    String sort = 'rating',
    int page = 1,
    int limit = 20,
  }) async {
    lastQuery = <String, Object?>{
      'q': q,
      'cuisine': cuisine,
      'veg': veg,
      'alcohol': alcohol,
      'openNow': openNow,
      'sort': sort,
      'page': page,
      'limit': limit,
    };
    var filtered = List<Restaurant>.from(restaurants);
    if (q != null && q.isNotEmpty) {
      final needle = q.toLowerCase();
      filtered = filtered.where((item) {
        return item.name.toLowerCase().contains(needle) ||
            item.cuisineLabel.toLowerCase().contains(needle);
      }).toList();
    }
    if (cuisine != null && cuisine.isNotEmpty) {
      filtered = filtered
          .where((item) => item.cuisines.contains(cuisine))
          .toList();
    }
    if (veg == true) {
      filtered = filtered.where((item) => item.servesVeg == true).toList();
    }
    if (alcohol == true) {
      filtered = filtered
          .where((item) => item.servesAlcohol == true)
          .toList();
    }
    if (openNow == true) {
      filtered = filtered.where((item) => item.isOpenNow == true).toList();
    }
    switch (sort) {
      case 'name':
        filtered.sort((a, b) => a.name.compareTo(b.name));
      case 'distance':
        filtered.sort((a, b) {
          final da = a.distanceKm;
          final db = b.distanceKm;
          if (da == null && db == null) return 0;
          if (da == null) return 1;
          if (db == null) return -1;
          return da.compareTo(db);
        });
      case 'rating':
      default:
        filtered.sort(
          (a, b) => (b.rating ?? 0).compareTo(a.rating ?? 0),
        );
    }
    final start = (page - 1) * limit;
    final end = (start + limit).clamp(0, filtered.length);
    final items = start < filtered.length
        ? filtered.sublist(start, end)
        : <Restaurant>[];
    return RestaurantPage(
      items: items,
      page: page,
      limit: limit,
      total: filtered.length,
    );
  }

  @override
  Future<RestaurantDetail> getRestaurant(String id) async {
    final restaurant = restaurants.firstWhere(
      (item) => item.id == id,
      orElse: () => restaurants.first,
    );
    return RestaurantDetail(
      restaurant: restaurant,
      operatingHours: <OperatingHour>[
        for (var day = 0; day < 7; day++)
          OperatingHour(
            dayOfWeek: day,
            openTime: '11:00',
            closeTime: '23:00',
            isClosed: false,
          ),
      ],
      offers: const <Offer>[
        Offer(
          id: 'o-1',
          type: 'flat_pct',
          value: 15,
          terms: 'Pre-book offer — flat 15% off, booking required.',
          validFrom: '2026-12-04',
          status: 'active',
        ),
      ],
      tableSummary: const TableSummary(total: 10, free: 7),
    );
  }

  @override
  Future<List<MenuItem>> getRestaurantMenu(String id) async {
    return <MenuItem>[
      const MenuItem(
        id: 'm-set',
        type: 'fixed_price',
        category: 'food',
        name: 'PLACEHOLDER — Set Menu',
        price: null,
        available: true,
        timings: 'all day',
        status: 'approved',
        dishes: <SetMenuDish>[
          SetMenuDish(dishName: 'PLACEHOLDER — Butter Chicken', dishOrder: 1),
          SetMenuDish(dishName: 'PLACEHOLDER — Paneer Tikka', dishOrder: 2),
          SetMenuDish(dishName: 'PLACEHOLDER — Dal Makhani', dishOrder: 3),
        ],
      ),
      const MenuItem(
        id: 'm-a1',
        type: 'a_la_carte',
        category: 'food',
        name: 'PLACEHOLDER — Butter Chicken',
        price: null,
        veg: false,
        available: true,
        status: 'approved',
      ),
      const MenuItem(
        id: 'm-a2',
        type: 'a_la_carte',
        category: 'food',
        name: 'PLACEHOLDER — Paneer Tikka',
        price: null,
        veg: true,
        available: true,
        status: 'approved',
      ),
      const MenuItem(
        id: 'm-b1',
        type: 'a_la_carte',
        category: 'beverages',
        name: 'PLACEHOLDER — Fresh Lime Soda',
        price: null,
        veg: true,
        available: false,
        status: 'approved',
      ),
    ];
  }
}
