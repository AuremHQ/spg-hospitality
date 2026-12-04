/// Handicrafts models for Phase 6 (blueprint Sections 4, 11 and 19 —
/// Phase 2 scope, built now).
///
/// Stores are artisan & gift shops; items are their catalog; partner
/// discounts are a flat % or flat amount off an item, with a
/// redemptions count. The exact discount split (store / SPG /
/// customer) is decided in Phase 2 and is NOT shown — the app shows
/// only the discounted price the customer pays.
///
/// Owner contact is hidden by the backend and never appears here.
int? _asInt(Object? value) {
  if (value is int) return value;
  if (value is num) return value.toInt();
  if (value is String) return int.tryParse(value);
  return null;
}

double? _asDouble(Object? value) {
  if (value is num) return value.toDouble();
  if (value is String) return double.tryParse(value);
  return null;
}

bool? _asBool(Object? value) {
  if (value is bool) return value;
  if (value is String) {
    if (value == 'true') return true;
    if (value == 'false') return false;
  }
  if (value is num) return value != 0;
  return null;
}

List<String> _asStringList(Object? value) {
  if (value is List) {
    return value.map((item) => item.toString()).toList();
  }
  if (value is String && value.isNotEmpty) return <String>[value];
  return <String>[];
}

/// One partner discount on a store's items. `type` is `flat_pct` or
/// `flat_amt`.
class PartnerDiscount {
  const PartnerDiscount({
    required this.id,
    this.storeId,
    required this.type,
    required this.value,
    this.terms,
    this.validFrom,
    this.validTo,
    this.redemptions = 0,
    this.status = 'active',
  });

  factory PartnerDiscount.fromJson(Map<String, dynamic> json) {
    return PartnerDiscount(
      id: json['id']?.toString() ?? '',
      storeId: json['storeId']?.toString(),
      type: json['type'] as String? ?? 'flat_pct',
      value: _asDouble(json['value']) ?? 0,
      terms: json['terms'] as String?,
      validFrom: json['validFrom'] as String?,
      validTo: json['validTo'] as String?,
      redemptions: _asInt(json['redemptions']) ?? 0,
      status: json['status'] as String? ?? 'active',
    );
  }

  Map<String, dynamic> toJson() {
    return <String, dynamic>{
      'id': id,
      'storeId': storeId,
      'type': type,
      'value': value,
      'terms': terms,
      'validFrom': validFrom,
      'validTo': validTo,
      'redemptions': redemptions,
      'status': status,
    };
  }

  final String id;
  final String? storeId;
  final String type;
  final double value;
  final String? terms;
  final String? validFrom;
  final String? validTo;
  final int redemptions;
  final String status;

  bool get isActive => status == 'active';

  String get label {
    final amount = value.toStringAsFixed(
      value.truncateToDouble() == value ? 0 : 1,
    );
    return type == 'flat_amt' ? '₹$amount off' : '$amount% off';
  }

  /// Price after this discount, in whole rupees. Never below zero.
  int discountedPrice(int price) {
    if (!isActive) return price;
    if (type == 'flat_amt') {
      final discounted = price - value;
      return discounted < 0 ? 0 : discounted.round();
    }
    final discounted = price * (1 - value / 100);
    return discounted < 0 ? 0 : discounted.round();
  }
}

/// One artisan & gift store.
class HandicraftStore {
  const HandicraftStore({
    required this.id,
    required this.name,
    this.address,
    this.latitude,
    this.longitude,
    this.photos = const <String>[],
    this.status = 'approved',
    this.rating,
  });

  factory HandicraftStore.fromJson(Map<String, dynamic> json) {
    return HandicraftStore(
      id: json['id']?.toString() ?? '',
      name: json['name'] as String? ?? '',
      address: json['address'] as String?,
      latitude: _asDouble(json['latitude'] ?? json['lat']),
      longitude: _asDouble(json['longitude'] ?? json['lng']),
      photos: _asStringList(json['photos']),
      status: json['status'] as String? ?? 'approved',
      rating: _asDouble(json['rating']),
    );
  }

  Map<String, dynamic> toJson() {
    return <String, dynamic>{
      'id': id,
      'name': name,
      'address': address,
      'latitude': latitude,
      'longitude': longitude,
      'photos': photos,
      'status': status,
      'rating': rating,
    };
  }

  final String id;
  final String name;
  final String? address;
  final double? latitude;
  final double? longitude;
  final List<String> photos;
  final String status;
  final double? rating;

  String? get photoUrl => photos.isEmpty ? null : photos.first;

  String get ratingLabel =>
      rating == null ? 'New' : rating!.toStringAsFixed(1);
}

/// One item in a store's catalog, with the store's partner discounts
/// joined by the backend when present.
class HandicraftItem {
  const HandicraftItem({
    required this.id,
    required this.storeId,
    this.storeName,
    required this.name,
    this.description,
    required this.price,
    this.photo,
    this.stock,
    this.available = true,
    this.discounts = const <PartnerDiscount>[],
  });

  factory HandicraftItem.fromJson(Map<String, dynamic> json) {
    final rawDiscounts = json['discounts'];
    final discounts = rawDiscounts is List
        ? rawDiscounts
              .whereType<Map<String, dynamic>>()
              .map(PartnerDiscount.fromJson)
              .toList()
        : <PartnerDiscount>[];
    final single = json['discount'];
    if (single is Map<String, dynamic>) {
      discounts.add(PartnerDiscount.fromJson(single));
    }
    return HandicraftItem(
      id: json['id']?.toString() ?? '',
      storeId: json['storeId']?.toString() ?? '',
      storeName: json['storeName'] as String?,
      name: json['name'] as String? ?? '',
      description: json['description'] as String?,
      price: _asInt(json['price']) ?? 0,
      photo: json['photo'] as String? ?? json['photoUrl'] as String?,
      stock: _asInt(json['stock']),
      available: _asBool(json['available']) ?? true,
      discounts: discounts,
    );
  }

  Map<String, dynamic> toJson() {
    return <String, dynamic>{
      'id': id,
      'storeId': storeId,
      'storeName': storeName,
      'name': name,
      'description': description,
      'price': price,
      'photo': photo,
      'stock': stock,
      'available': available,
      'discounts': discounts.map((item) => item.toJson()).toList(),
    };
  }

  final String id;
  final String storeId;
  final String? storeName;
  final String name;
  final String? description;
  final int price;
  final String? photo;
  final int? stock;
  final bool available;
  final List<PartnerDiscount> discounts;

  /// The best active discount on this item, if any.
  PartnerDiscount? get bestDiscount {
    PartnerDiscount? best;
    for (final discount in discounts) {
      if (!discount.isActive) continue;
      if (best == null ||
          discount.discountedPrice(price) <
              best.discountedPrice(price)) {
        best = discount;
      }
    }
    return best;
  }

  bool get hasDiscount => bestDiscount != null;

  int get discountedPrice =>
      bestDiscount?.discountedPrice(price) ?? price;

  String get priceLabel => '₹$price';

  String get discountedPriceLabel => '₹$discountedPrice';

  String get stockLabel {
    if (!available) return 'Not available';
    if (stock == null) return 'In stock';
    if (stock == 0) return 'Out of stock';
    return '$stock in stock';
  }

  bool get isBuyable => available && (stock == null || stock! > 0);
}
