/// Menu models for Phase 1 discovery.
///
/// Shapes match the Phase 1 API contract in
/// `../phase-1/schema-mapping.md`: GET /restaurants/:id/menu returns
/// `[{ id, type, category, name, description, price, veg, available,
/// timings, photoUrl, status, dishes? }]` where `dishes` appears on
/// fixed-price rows only.
///
/// PLACEHOLDER RULE (schema-mapping.md): all seeded dish names and all
/// dish prices are placeholders. Names keep their "PLACEHOLDER —" prefix
/// and are shown verbatim; a null price is never replaced with an
/// invented number — it renders as "Price to be confirmed".
class SetMenuDish {
  const SetMenuDish({required this.dishName, required this.dishOrder});

  factory SetMenuDish.fromJson(Map<String, dynamic> json) {
    return SetMenuDish(
      dishName: json['dishName'] as String? ?? '',
      dishOrder: json['dishOrder'] is num
          ? (json['dishOrder'] as num).toInt()
          : int.tryParse(json['dishOrder']?.toString() ?? '') ?? 0,
    );
  }

  Map<String, dynamic> toJson() {
    return <String, dynamic>{
      'dishName': dishName,
      'dishOrder': dishOrder,
    };
  }

  final String dishName;
  final int dishOrder;

  /// Seeded set-menu dishes are placeholders, not the real menu.
  bool get isPlaceholder => dishName.contains('PLACEHOLDER');
}

class MenuItem {
  const MenuItem({
    required this.id,
    required this.type,
    required this.category,
    required this.name,
    this.description,
    this.price,
    this.veg,
    this.available = true,
    this.timings,
    this.photoUrl,
    this.status,
    this.dishes = const <SetMenuDish>[],
  });

  factory MenuItem.fromJson(Map<String, dynamic> json) {
    final dishesRaw = json['dishes'];
    return MenuItem(
      id: json['id']?.toString() ?? '',
      type: json['type'] as String? ?? '',
      category: json['category'] as String? ?? '',
      name: json['name'] as String? ?? '',
      description: json['description'] as String?,
      price: json['price'] is num ? (json['price'] as num).toDouble() : null,
      veg: json['veg'] is bool ? json['veg'] as bool : null,
      available: json['available'] is bool ? json['available'] as bool : true,
      timings: json['timings'] as String?,
      photoUrl: json['photoUrl'] as String?,
      status: json['status'] as String?,
      dishes: dishesRaw is List
          ? dishesRaw
              .whereType<Map<String, dynamic>>()
              .map(SetMenuDish.fromJson)
              .toList()
          : const <SetMenuDish>[],
    );
  }

  Map<String, dynamic> toJson() {
    return <String, dynamic>{
      'id': id,
      'type': type,
      'category': category,
      'name': name,
      'description': description,
      'price': price,
      'veg': veg,
      'available': available,
      'timings': timings,
      'photoUrl': photoUrl,
      'status': status,
      'dishes': dishes.map((dish) => dish.toJson()).toList(),
    };
  }

  final String id;

  /// 'fixed_price' (one row = a set menu, with `dishes`) or 'a_la_carte'
  /// (one row = one item).
  final String type;
  final String category;
  final String name;
  final String? description;

  /// Null = placeholder / not set yet. Never invent a price.
  final double? price;

  /// Null = unknown. Set-menu dishes carry no veg flag at all.
  final bool? veg;
  final bool available;
  final String? timings;
  final String? photoUrl;
  final String? status;
  final List<SetMenuDish> dishes;

  bool get isFixedPrice => type == 'fixed_price';
  bool get isPlaceholder => name.contains('PLACEHOLDER');

  /// "Set Menu" / "A La Carte" without the placeholder prefix, for
  /// section headings. The full name (with prefix) is still shown on
  /// the row itself, so placeholder data is never passed off as real.
  String get displayName {
    const prefix = 'PLACEHOLDER — ';
    if (name.startsWith(prefix)) return name.substring(prefix.length);
    return name;
  }

  String get priceLabel {
    if (price == null) return 'Price to be confirmed';
    if (price == price!.roundToDouble()) return '₹${price!.round()}';
    return '₹$price';
  }

  /// Dishes in menu order.
  List<SetMenuDish> get sortedDishes {
    final sorted = List<SetMenuDish>.from(dishes);
    sorted.sort((a, b) => a.dishOrder.compareTo(b.dishOrder));
    return sorted;
  }
}
