/// Restaurant models for Phase 1 discovery.
///
/// Field names match the Phase 1 API contract in
/// `../phase-1/schema-mapping.md`:
/// - `GET /restaurants` list items
/// - `GET /restaurants/:id` detail (restaurant fields + `operatingHours`,
///   active `offers`, `tableSummary`)
///
/// Notes from the contract:
/// - `cuisine` arrives as one comma-joined string (the DB stores a single
///   varchar); it is split back into a list here. A JSON list is also
///   accepted, so a future backend change does not break parsing.
/// - `servesVeg` / `servesAlcohol` are nullable: `null` means unknown,
///   NOT "no". Never render null as "No veg" / "No alcohol".
/// - `latitude` / `longitude` are nullable; seeded restaurants have no
///   location yet, so `distanceKm` is usually null too.
class Restaurant {
  const Restaurant({
    required this.id,
    required this.name,
    required this.address,
    required this.cuisines,
    this.priceForTwo,
    this.rating,
    this.photos = const <String>[],
    required this.status,
    this.latitude,
    this.longitude,
    this.servesVeg,
    this.servesAlcohol,
    this.hasActiveOffer = false,
    this.isOpenNow,
    this.distanceKm,
  });

  factory Restaurant.fromJson(Map<String, dynamic> json) {
    return Restaurant(
      id: json['id']?.toString() ?? '',
      name: json['name'] as String? ?? '',
      address: json['address'] as String? ?? '',
      cuisines: _asStringList(json['cuisine']),
      priceForTwo: _asInt(json['priceForTwo']),
      rating: _asDouble(json['rating']),
      photos: _asStringList(json['photos']),
      status: json['status'] as String? ?? '',
      latitude: _asDouble(json['latitude']),
      longitude: _asDouble(json['longitude']),
      servesVeg: _asBool(json['servesVeg']),
      servesAlcohol: _asBool(json['servesAlcohol']),
      hasActiveOffer: _asBool(json['hasActiveOffer']) ?? false,
      isOpenNow: _asBool(json['isOpenNow']),
      distanceKm: _asDouble(json['distanceKm']),
    );
  }

  Map<String, dynamic> toJson() {
    return <String, dynamic>{
      'id': id,
      'name': name,
      'address': address,
      'cuisine': cuisines.join(', '),
      'priceForTwo': priceForTwo,
      'rating': rating,
      'photos': photos,
      'status': status,
      'latitude': latitude,
      'longitude': longitude,
      'servesVeg': servesVeg,
      'servesAlcohol': servesAlcohol,
      'hasActiveOffer': hasActiveOffer,
      'isOpenNow': isOpenNow,
      'distanceKm': distanceKm,
    };
  }

  final String id;
  final String name;
  final String address;
  final List<String> cuisines;
  final int? priceForTwo;
  final double? rating;
  final List<String> photos;
  final String status;
  final double? latitude;
  final double? longitude;

  /// Null = unknown (the restaurant has not confirmed this yet).
  final bool? servesVeg;

  /// Null = unknown (the restaurant has not confirmed this yet).
  final bool? servesAlcohol;
  final bool hasActiveOffer;
  final bool? isOpenNow;
  final double? distanceKm;

  String get cuisineLabel =>
      cuisines.isEmpty ? 'Cuisine to be confirmed' : cuisines.join(', ');

  /// Never invents a price: null stays "to be confirmed".
  String get priceLabel => priceForTwo == null
      ? 'Price to be confirmed'
      : '₹$priceForTwo for two';

  String get ratingLabel =>
      rating == null ? 'No rating yet' : rating!.toStringAsFixed(1);

  /// Null when the restaurant has no location on file.
  String? get distanceLabel {
    final km = distanceKm;
    if (km == null) return null;
    if (km < 1) return '${(km * 1000).round()} m away';
    return '${km.toStringAsFixed(1)} km away';
  }
}

/// One day of opening hours. `dayOfWeek` follows the seed convention:
/// 0 = Sunday ... 6 = Saturday. Times are "HH:mm" strings as stored;
/// `closeTime` may be earlier than `openTime` for cross-midnight hours
/// (e.g. Dramz 13:00–01:00).
class OperatingHour {
  const OperatingHour({
    required this.dayOfWeek,
    required this.openTime,
    required this.closeTime,
    required this.isClosed,
  });

  factory OperatingHour.fromJson(Map<String, dynamic> json) {
    return OperatingHour(
      dayOfWeek: _asInt(json['dayOfWeek']) ?? 0,
      openTime: json['openTime'] as String? ?? '',
      closeTime: json['closeTime'] as String? ?? '',
      isClosed: _asBool(json['isClosed']) ?? false,
    );
  }

  Map<String, dynamic> toJson() {
    return <String, dynamic>{
      'dayOfWeek': dayOfWeek,
      'openTime': openTime,
      'closeTime': closeTime,
      'isClosed': isClosed,
    };
  }

  final int dayOfWeek;
  final String openTime;
  final String closeTime;
  final bool isClosed;

  static const List<String> dayNames = <String>[
    'Sunday',
    'Monday',
    'Tuesday',
    'Wednesday',
    'Thursday',
    'Friday',
    'Saturday',
  ];

  String get dayLabel =>
      dayOfWeek >= 0 && dayOfWeek < dayNames.length
          ? dayNames[dayOfWeek]
          : 'Day $dayOfWeek';

  String get hoursLabel {
    if (isClosed) return 'Closed';
    if (openTime.isEmpty || closeTime.isEmpty) return 'Hours to be confirmed';
    return '${_formatTime(openTime)} – ${_formatTime(closeTime)}';
  }

  /// "13:00" -> "1:00 PM". Returns the input unchanged if unparseable.
  static String _formatTime(String value) {
    final parts = value.split(':');
    if (parts.length < 2) return value;
    final hour = int.tryParse(parts[0]);
    final minute = int.tryParse(parts[1]);
    if (hour == null || minute == null) return value;
    final suffix = hour >= 12 ? 'PM' : 'AM';
    final hour12 = hour % 12 == 0 ? 12 : hour % 12;
    return '$hour12:${minute.toString().padLeft(2, '0')} $suffix';
  }
}

/// An active offer on a restaurant. `value` is a percentage for
/// `flat_pct` offers (the only type seeded so far).
class Offer {
  const Offer({
    required this.id,
    required this.type,
    this.value,
    required this.terms,
    this.validFrom,
    this.validTo,
    required this.status,
  });

  factory Offer.fromJson(Map<String, dynamic> json) {
    return Offer(
      id: json['id']?.toString() ?? '',
      type: json['type'] as String? ?? '',
      value: _asDouble(json['value']),
      terms: json['terms'] as String? ?? '',
      validFrom: json['validFrom'] as String?,
      validTo: json['validTo'] as String?,
      status: json['status'] as String? ?? '',
    );
  }

  Map<String, dynamic> toJson() {
    return <String, dynamic>{
      'id': id,
      'type': type,
      'value': value,
      'terms': terms,
      'validFrom': validFrom,
      'validTo': validTo,
      'status': status,
    };
  }

  final String id;
  final String type;
  final double? value;
  final String terms;
  final String? validFrom;
  final String? validTo;
  final String status;

  String get valueLabel {
    if (type == 'flat_pct' && value != null) {
      final whole = value! == value!.roundToDouble()
          ? value!.round().toString()
          : value!.toString();
      return '$whole% off';
    }
    return 'Offer';
  }
}

/// Free/total table counts from GET /restaurants/:id.
class TableSummary {
  const TableSummary({required this.total, required this.free});

  factory TableSummary.fromJson(Map<String, dynamic> json) {
    return TableSummary(
      total: _asInt(json['total']) ?? 0,
      free: _asInt(json['free']) ?? 0,
    );
  }

  Map<String, dynamic> toJson() {
    return <String, dynamic>{'total': total, 'free': free};
  }

  final int total;
  final int free;

  String get label => '$free of $total tables free';
}

/// Full detail payload from GET /restaurants/:id: the restaurant itself
/// plus its weekly hours, active offers and table summary.
class RestaurantDetail {
  const RestaurantDetail({
    required this.restaurant,
    this.operatingHours = const <OperatingHour>[],
    this.offers = const <Offer>[],
    this.tableSummary,
  });

  factory RestaurantDetail.fromJson(Map<String, dynamic> json) {
    final hoursRaw = json['operatingHours'];
    final offersRaw = json['offers'];
    final summaryRaw = json['tableSummary'];
    return RestaurantDetail(
      restaurant: Restaurant.fromJson(json),
      operatingHours: hoursRaw is List
          ? hoursRaw
              .whereType<Map<String, dynamic>>()
              .map(OperatingHour.fromJson)
              .toList()
          : const <OperatingHour>[],
      offers: offersRaw is List
          ? offersRaw
              .whereType<Map<String, dynamic>>()
              .map(Offer.fromJson)
              .toList()
          : const <Offer>[],
      tableSummary: summaryRaw is Map<String, dynamic>
          ? TableSummary.fromJson(summaryRaw)
          : null,
    );
  }

  final Restaurant restaurant;
  final List<OperatingHour> operatingHours;
  final List<Offer> offers;
  final TableSummary? tableSummary;

  /// Today's row (0 = Sunday), or null when no hours were returned.
  OperatingHour? get todayHours {
    final today = DateTime.now().weekday % 7; // Monday=1..Sunday=7 -> 0..6
    for (final hour in operatingHours) {
      if (hour.dayOfWeek == today) return hour;
    }
    return null;
  }

  /// Hours sorted Sunday first, for display.
  List<OperatingHour> get sortedHours {
    final hours = List<OperatingHour>.from(operatingHours);
    hours.sort((a, b) => a.dayOfWeek.compareTo(b.dayOfWeek));
    return hours;
  }
}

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

/// Accepts the API's comma-joined string ("North Indian, Mughlai") or a
/// JSON list. Anything else yields an empty list.
List<String> _asStringList(Object? value) {
  if (value is List) {
    return value
        .map((item) => item.toString().trim())
        .where((item) => item.isNotEmpty)
        .toList();
  }
  if (value is String) {
    return value
        .split(',')
        .map((item) => item.trim())
        .where((item) => item.isNotEmpty)
        .toList();
  }
  return const <String>[];
}
