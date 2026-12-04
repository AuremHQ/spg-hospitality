/// Hotel models for Phase 5 hotel booking (blueprint Sections 8 and
/// 11, Section 19.11).
///
/// Field names match the backend `hotels`, `rooms`,
/// `room_availability` and `hotel_bookings` tables
/// (`backend/src/database/entities/hotel.entity.ts`,
/// `room.entity.ts`, `room-availability.entity.ts`,
/// `hotel-booking.entity.ts`): the JSON keys are the entities'
/// camelCase property names (`starRating`, `checkInTime`, `roomType`,
/// `pricePerNight`, `roomsFree`, `priceForDate`, `checkIn`,
/// `totalPrice`, `paymentRoute`, ...).
///
/// Notes from the entities:
/// - `latitude` / `longitude` are decimals stored as strings by
///   TypeORM, so they arrive as strings (or numbers); both parse.
/// - `amenities` / `policies` / `photos` are jsonb. `amenities` is a
///   list of amenity names (a list of objects with a `name` key is
///   also accepted); `policies` is a list of policy lines, or an
///   object whose `cancellationPolicy` / `cancellation` /
///   `cancelPolicy` key is the cancellation policy and whose other
///   entries are rendered as "key: value" lines. `photos` is a list
///   of URLs (objects with a `url` key are also accepted).
/// - `priceFrom` is NOT a stored column: the backend includes it on
///   list items (the lowest room price per night for the searched
///   dates) so the list can show a price without a second request.
///   Null means the backend did not send one — the app never invents
///   a price.
/// - `hotelName` / `roomTypeLabel` / `cancellationPolicy` on a
///   booking are the same kind of display extra (like
///   `restaurantName` / `cancellationRule` on a table booking):
///   included by the backend so the app can show the hotel and its
///   cancellation rule without a second request. All optional.
/// - `status` on a hotel is `pending` / `approved` / `rejected`;
///   only `approved` hotels are listed. On a booking it is
///   `pending` / `confirmed` / `cancelled` / `completed` /
///   `no-show`.
/// - `paymentRoute` is `qr_direct` under Option A (blueprint
///   Section 8 — Teji still has to pick A vs B). The app never
///   invents a route: null means the backend did not send one.
class Hotel {
  const Hotel({
    required this.id,
    required this.name,
    required this.address,
    this.latitude,
    this.longitude,
    this.starRating,
    this.checkInTime,
    this.checkOutTime,
    this.amenities = const <String>[],
    this.policies = const <String>[],
    this.cancellationPolicy,
    this.photos = const <String>[],
    required this.status,
    this.priceFrom,
  });

  factory Hotel.fromJson(Map<String, dynamic> json) {
    final policiesRaw = json['policies'];
    final cancellation = _cancellationFrom(policiesRaw) ??
        _cancellationString(json['cancellationPolicy']);
    return Hotel(
      id: json['id']?.toString() ?? '',
      name: json['name'] as String? ?? '',
      address: json['address'] as String? ?? '',
      latitude: _asDouble(json['latitude']),
      longitude: _asDouble(json['longitude']),
      starRating: _asDouble(json['starRating']),
      checkInTime: json['checkInTime'] as String?,
      checkOutTime: json['checkOutTime'] as String?,
      amenities: _asStringList(json['amenities']),
      policies: _asPolicyList(policiesRaw),
      cancellationPolicy: cancellation,
      photos: _asPhotoList(json['photos']),
      status: json['status'] as String? ?? '',
      // Merge fix (Phase 5): the backend list field is `minPricePerNight`,
      // not `priceFrom` — accept both so list cards show a real price.
      priceFrom: _asInt(json['priceFrom'] ?? json['minPricePerNight']),
    );
  }

  Map<String, dynamic> toJson() {
    return <String, dynamic>{
      'id': id,
      'name': name,
      'address': address,
      'latitude': latitude,
      'longitude': longitude,
      'starRating': starRating,
      'checkInTime': checkInTime,
      'checkOutTime': checkOutTime,
      'amenities': amenities,
      'policies': policies,
      'cancellationPolicy': cancellationPolicy,
      'photos': photos,
      'status': status,
      'priceFrom': priceFrom,
    };
  }

  final String id;
  final String name;
  final String address;
  final double? latitude;
  final double? longitude;

  /// 1–5 stars. Null when the hotel has no rating on file.
  final double? starRating;
  final String? checkInTime;
  final String? checkOutTime;
  final List<String> amenities;

  /// Policy lines as sent by the backend (never invented here).
  final List<String> policies;

  /// The cancellation policy, when the backend sent one. Null means
  /// unknown — the app never invents a cancellation rule.
  final String? cancellationPolicy;
  final List<String> photos;
  final String status;

  /// Lowest room price per night for the searched dates (list
  /// payloads only). Null when the backend did not send one.
  final int? priceFrom;

  String get starLabel =>
      starRating == null ? 'Not rated yet' : '${starRating!.toStringAsFixed(1)} ★';

  /// Never invents a price: null stays "to be confirmed".
  String get priceLabel =>
      priceFrom == null ? 'Price to be confirmed' : '₹$priceFrom / night';

  String get amenitiesLabel => amenities.isEmpty
      ? 'Amenities to be confirmed'
      : amenities.join(' · ');

  String get checkInLabel =>
      checkInTime == null || checkInTime!.isEmpty
          ? 'Check-in time to be confirmed'
          : 'Check-in ${Hotel.formatTimeOfDay(checkInTime!)}';

  String get checkOutLabel =>
      checkOutTime == null || checkOutTime!.isEmpty
          ? 'Check-out time to be confirmed'
          : 'Check-out ${Hotel.formatTimeOfDay(checkOutTime!)}';

  /// "14:00" -> "2:00 PM". Returns the input unchanged if unparseable.
  static String formatTimeOfDay(String value) {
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

/// One room type of a hotel (`rooms` table, Section 11).
class Room {
  const Room({
    required this.id,
    required this.hotelId,
    required this.roomType,
    this.sizeSqft,
    this.bedType,
    required this.maxGuests,
    required this.pricePerNight,
    this.photos = const <String>[],
  });

  factory Room.fromJson(Map<String, dynamic> json) {
    return Room(
      id: json['id']?.toString() ?? '',
      hotelId: json['hotelId']?.toString() ?? '',
      roomType: json['roomType'] as String? ?? '',
      sizeSqft: _asInt(json['sizeSqft']),
      bedType: json['bedType'] as String?,
      maxGuests: _asInt(json['maxGuests']) ?? 1,
      pricePerNight: _asInt(json['pricePerNight']) ?? 0,
      photos: _asPhotoList(json['photos']),
    );
  }

  Map<String, dynamic> toJson() {
    return <String, dynamic>{
      'id': id,
      'hotelId': hotelId,
      'roomType': roomType,
      'sizeSqft': sizeSqft,
      'bedType': bedType,
      'maxGuests': maxGuests,
      'pricePerNight': pricePerNight,
      'photos': photos,
    };
  }

  final String id;
  final String hotelId;
  final String roomType;
  final int? sizeSqft;
  final String? bedType;
  final int maxGuests;

  /// Whole rupees per night, as stored.
  final int pricePerNight;
  final List<String> photos;

  String get priceLabel => '₹$pricePerNight / night';

  String get sizeLabel =>
      sizeSqft == null ? '' : '$sizeSqft sq ft';

  String get guestsLabel =>
      '$maxGuests ${maxGuests == 1 ? 'guest' : 'guests'} max';

  String get detailLabel {
    final parts = <String>[];
    if (sizeLabel.isNotEmpty) parts.add(sizeLabel);
    if (bedType != null && bedType!.isNotEmpty) parts.add(bedType!);
    parts.add(guestsLabel);
    return parts.join(' · ');
  }
}

/// One day of availability for one room (`room_availability` table,
/// Section 11). `date` is "yyyy-MM-dd". `priceForDate` overrides the
/// room's `pricePerNight` on that date when present.
class RoomAvailability {
  const RoomAvailability({
    required this.id,
    required this.roomId,
    required this.date,
    required this.roomsFree,
    this.priceForDate,
  });

  factory RoomAvailability.fromJson(Map<String, dynamic> json) {
    return RoomAvailability(
      id: json['id']?.toString() ?? '',
      roomId: json['roomId']?.toString() ?? '',
      date: json['date'] as String? ?? '',
      roomsFree: _asInt(json['roomsFree']) ?? 0,
      priceForDate: _asInt(json['priceForDate']),
    );
  }

  Map<String, dynamic> toJson() {
    return <String, dynamic>{
      'id': id,
      'roomId': roomId,
      'date': date,
      'roomsFree': roomsFree,
      'priceForDate': priceForDate,
    };
  }

  final String id;
  final String roomId;
  final String date;
  final int roomsFree;
  final int? priceForDate;
}

/// Full detail payload from GET /hotels/:id: the hotel itself plus its
/// rooms and per-date availability rows.
class HotelDetail {
  const HotelDetail({
    required this.hotel,
    this.rooms = const <Room>[],
    this.availability = const <RoomAvailability>[],
  });

  factory HotelDetail.fromJson(Map<String, dynamic> json) {
    final roomsRaw = json['rooms'];
    final availabilityRaw = json['availability'];
    // Merge fix (Phase 5): the backend nests availability inside each
    // room (`rooms[].availability`, one row per date, no roomId on the
    // row) instead of a top-level `availability` list. Collect the
    // nested rows, attaching the parent room's id, when no top-level
    // list was sent — otherwise the calendar strip is always empty.
    var availability = const <RoomAvailability>[];
    if (availabilityRaw is List) {
      availability = availabilityRaw
          .whereType<Map<String, dynamic>>()
          .map(RoomAvailability.fromJson)
          .toList();
    } else if (roomsRaw is List) {
      final collected = <RoomAvailability>[];
      for (final roomMap in roomsRaw.whereType<Map<String, dynamic>>()) {
        final nested = roomMap['availability'];
        if (nested is List) {
          for (final row in nested.whereType<Map<String, dynamic>>()) {
            final withRoom = Map<String, dynamic>.from(row);
            withRoom['roomId'] ??= roomMap['id']?.toString() ?? '';
            collected.add(RoomAvailability.fromJson(withRoom));
          }
        }
      }
      availability = collected;
    }
    return HotelDetail(
      hotel: Hotel.fromJson(json),
      rooms: roomsRaw is List
          ? roomsRaw
              .whereType<Map<String, dynamic>>()
              .map(Room.fromJson)
              .toList()
          : const <Room>[],
      availability: availability,
    );
  }

  final Hotel hotel;
  final List<Room> rooms;
  final List<RoomAvailability> availability;

  /// Availability rows for one room, sorted by date.
  List<RoomAvailability> availabilityFor(String roomId) {
    final rows =
        availability.where((row) => row.roomId == roomId).toList();
    rows.sort((a, b) => a.date.compareTo(b.date));
    return rows;
  }

  /// Rooms free for one room on one date ("yyyy-MM-dd"). Null when
  /// the backend sent no row for that date — the app never guesses
  /// availability it was not told.
  int? roomsFreeOn(String roomId, String date) {
    for (final row in availability) {
      if (row.roomId == roomId && row.date == date) return row.roomsFree;
    }
    return null;
  }

  /// Price for one room on one date: the per-date price when the
  /// backend sent one, else the room's nightly rate. Null when the
  /// room is unknown.
  int? priceOn(String roomId, String date) {
    Room? room;
    for (final candidate in rooms) {
      if (candidate.id == roomId) room = candidate;
    }
    if (room == null) return null;
    for (final row in availability) {
      if (row.roomId == roomId && row.date == date) {
        return row.priceForDate ?? room.pricePerNight;
      }
    }
    return room.pricePerNight;
  }

  /// Fewest rooms free for one room across the stay (check-in
  /// inclusive, check-out exclusive). Null when the backend sent no
  /// availability rows for the room at all.
  int? minRoomsFree(String roomId, DateTime checkIn, DateTime checkOut) {
    int? min;
    var day = DateTime(checkIn.year, checkIn.month, checkIn.day);
    final last = DateTime(checkOut.year, checkOut.month, checkOut.day);
    while (day.isBefore(last)) {
      final free = roomsFreeOn(roomId, _dateKey(day));
      if (free == null) return null;
      min = min == null || free < min ? free : min;
      day = day.add(const Duration(days: 1));
    }
    return min;
  }
}

/// Price quote for a stay, from GET
/// /hotels/:hotelId/rooms/:roomId/price. The backend computes it —
/// the app never applies a tax rate of its own, because no tax rate
/// is published in the blueprint.
class HotelPriceQuote {
  const HotelPriceQuote({
    required this.nights,
    required this.ratePerNight,
    required this.rooms,
    required this.roomTotal,
    required this.taxes,
    required this.totalPrice,
  });

  factory HotelPriceQuote.fromJson(Map<String, dynamic> json) {
    return HotelPriceQuote(
      nights: _asInt(json['nights']) ?? 0,
      ratePerNight: _asInt(json['ratePerNight']) ?? 0,
      rooms: _asInt(json['rooms']) ?? 1,
      roomTotal: _asInt(json['roomTotal']) ?? 0,
      taxes: _asInt(json['taxes']) ?? 0,
      totalPrice: _asInt(json['totalPrice']) ?? 0,
    );
  }

  Map<String, dynamic> toJson() {
    return <String, dynamic>{
      'nights': nights,
      'ratePerNight': ratePerNight,
      'rooms': rooms,
      'roomTotal': roomTotal,
      'taxes': taxes,
      'totalPrice': totalPrice,
    };
  }

  final int nights;
  final int ratePerNight;
  final int rooms;

  /// nights × rate × rooms, whole rupees.
  final int roomTotal;

  /// Taxes as charged by the backend, whole rupees.
  final int taxes;

  /// roomTotal + taxes, whole rupees.
  final int totalPrice;

  String get rateLabel =>
      '₹$ratePerNight × $nights ${nights == 1 ? 'night' : 'nights'}'
      '${rooms > 1 ? ' × $rooms rooms' : ''}';
}

/// One hotel booking (`hotel_bookings` table, Section 11).
class HotelBooking {
  const HotelBooking({
    required this.id,
    this.customerId,
    required this.hotelId,
    this.hotelName,
    required this.roomId,
    this.roomTypeLabel,
    required this.checkIn,
    required this.checkOut,
    required this.guests,
    required this.rooms,
    required this.totalPrice,
    required this.status,
    this.paymentRoute,
    this.cancellationPolicy,
  });

  factory HotelBooking.fromJson(Map<String, dynamic> json) {
    return HotelBooking(
      id: json['id']?.toString() ?? '',
      customerId: json['customerId']?.toString(),
      hotelId: json['hotelId']?.toString() ?? '',
      hotelName: json['hotelName'] as String?,
      roomId: json['roomId']?.toString() ?? '',
      roomTypeLabel: json['roomType'] as String? ??
          json['roomTypeLabel'] as String?,
      checkIn: json['checkIn'] as String? ?? '',
      checkOut: json['checkOut'] as String? ?? '',
      guests: _asInt(json['guests']) ?? 1,
      rooms: _asInt(json['rooms']) ?? 1,
      totalPrice: _asInt(json['totalPrice']) ?? 0,
      status: json['status'] as String? ?? 'pending',
      paymentRoute: json['paymentRoute'] as String?,
      cancellationPolicy: _cancellationString(json['cancellationPolicy']),
    );
  }

  Map<String, dynamic> toJson() {
    return <String, dynamic>{
      'id': id,
      'customerId': customerId,
      'hotelId': hotelId,
      'hotelName': hotelName,
      'roomId': roomId,
      'roomType': roomTypeLabel,
      'checkIn': checkIn,
      'checkOut': checkOut,
      'guests': guests,
      'rooms': rooms,
      'totalPrice': totalPrice,
      'status': status,
      'paymentRoute': paymentRoute,
      'cancellationPolicy': cancellationPolicy,
    };
  }

  final String id;
  final String? customerId;
  final String hotelId;

  /// Display name from the booking payload; null when the payload
  /// carries only the hotel id.
  final String? hotelName;
  final String roomId;

  /// Display room type from the booking payload; null when the
  /// payload carries only the room id.
  final String? roomTypeLabel;

  /// "yyyy-MM-dd" as stored.
  final String checkIn;

  /// "yyyy-MM-dd" as stored.
  final String checkOut;
  final int guests;
  final int rooms;

  /// Whole rupees for the whole stay (nights × rate + taxes).
  final int totalPrice;
  final String status;
  final String? paymentRoute;

  /// The hotel's cancellation policy as returned with the booking.
  /// Null when the backend did not send one — the app never invents
  /// a rule.
  final String? cancellationPolicy;

  bool get isCancellable => status == 'pending' || status == 'confirmed';

  /// Number of nights between check-in and check-out. 0 when the
  /// dates do not parse.
  int get nights {
    final inDate = DateTime.tryParse(checkIn);
    final outDate = DateTime.tryParse(checkOut);
    if (inDate == null || outDate == null) return 0;
    return outDate.difference(inDate).inDays;
  }

  /// Upcoming = check-in today or later and not cancelled / no-show /
  /// completed.
  bool get isUpcoming {
    if (status == 'cancelled' ||
        status == 'no-show' ||
        status == 'completed') {
      return false;
    }
    final inDate = DateTime.tryParse(checkIn);
    if (inDate == null) return true;
    final now = DateTime.now();
    final today = DateTime(now.year, now.month, now.day);
    return !inDate.isBefore(today);
  }

  String get hotelLabel =>
      hotelName != null && hotelName!.isNotEmpty ? hotelName! : 'Hotel';

  String get roomLabel =>
      roomTypeLabel != null && roomTypeLabel!.isNotEmpty
          ? roomTypeLabel!
          : 'Room';

  String get guestsLabel =>
      '$guests ${guests == 1 ? 'guest' : 'guests'} · '
      '$rooms ${rooms == 1 ? 'room' : 'rooms'}';

  String get totalLabel => '₹$totalPrice';

  String get statusLabel {
    switch (status) {
      case 'pending':
        return 'Pending';
      case 'confirmed':
        return 'Confirmed';
      case 'cancelled':
        return 'Cancelled';
      case 'no-show':
        return 'No-show';
      case 'completed':
        return 'Completed';
      default:
        return status;
    }
  }

  /// "2026-12-05" -> "Sat, 5 Dec 2026". Returns the raw value when it
  /// does not parse.
  static String dateLabel(String value) {
    final parsed = DateTime.tryParse(value);
    if (parsed == null) return value;
    const weekdays = <String>[
      'Mon',
      'Tue',
      'Wed',
      'Thu',
      'Fri',
      'Sat',
      'Sun',
    ];
    const months = <String>[
      'Jan',
      'Feb',
      'Mar',
      'Apr',
      'May',
      'Jun',
      'Jul',
      'Aug',
      'Sep',
      'Oct',
      'Nov',
      'Dec',
    ];
    return '${weekdays[parsed.weekday - 1]}, ${parsed.day} '
        '${months[parsed.month - 1]} ${parsed.year}';
  }

  String get checkInLabel => dateLabel(checkIn);

  String get checkOutLabel => dateLabel(checkOut);

  String get stayLabel => '$checkInLabel → $checkOutLabel';
}

String _dateKey(DateTime date) {
  final month = date.month.toString().padLeft(2, '0');
  final day = date.day.toString().padLeft(2, '0');
  return '${date.year}-$month-$day';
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

/// Accepts the API's comma-joined string, a JSON list of strings, or
/// a JSON list of objects with a `name` key (the jsonb columns can
/// hold either). Anything else yields an empty list.
List<String> _asStringList(Object? value) {
  if (value is List) {
    final items = <String>[];
    for (final item in value) {
      if (item is String) {
        final trimmed = item.trim();
        if (trimmed.isNotEmpty) items.add(trimmed);
      } else if (item is Map<String, dynamic>) {
        final name = item['name'];
        if (name is String && name.trim().isNotEmpty) {
          items.add(name.trim());
        }
      }
    }
    return items;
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

/// Photos arrive as a list of URLs, or a list of objects with a `url`
/// (or `src`) key. Anything else yields an empty list.
List<String> _asPhotoList(Object? value) {
  if (value is List) {
    final items = <String>[];
    for (final item in value) {
      if (item is String) {
        final trimmed = item.trim();
        if (trimmed.isNotEmpty) items.add(trimmed);
      } else if (item is Map<String, dynamic>) {
        final url = item['url'] ?? item['src'];
        if (url is String && url.trim().isNotEmpty) {
          items.add(url.trim());
        }
      }
    }
    return items;
  }
  if (value is String && value.trim().isNotEmpty) {
    return <String>[value.trim()];
  }
  return const <String>[];
}

/// Cancellation policy from the jsonb `policies` column: the
/// `cancellationPolicy` / `cancellation` / `cancelPolicy` key of an
/// object, or a list line that starts with "Cancellation". Null when
/// no such policy was sent.
String? _cancellationFrom(Object? value) {
  if (value is Map<String, dynamic>) {
    for (final key in <String>[
      'cancellationPolicy',
      'cancellation',
      'cancelPolicy',
    ]) {
      final found = value[key];
      if (found is String && found.trim().isNotEmpty) {
        return found.trim();
      }
    }
    return null;
  }
  if (value is List) {
    for (final item in value) {
      if (item is String &&
          item.toLowerCase().startsWith('cancellation')) {
        return item.trim();
      }
    }
  }
  return null;
}

/// Cancellation policy as a plain display line: a string as-is, or a
/// structured policy object formatted from its numbers. Merge fix
/// (Phase 5): the backend sends the policy as an object on hotel
/// detail (`{freeUntilDaysBefore, partialRefundPercent,
/// noRefundAfterDaysBefore}`) — a blind `as String?` cast on that
/// object throws and the whole hotel parse crashes. Null when no rule
/// was sent; the screens show their own fallback.
String? _cancellationString(Object? value) {
  if (value is String && value.trim().isNotEmpty) return value.trim();
  if (value is Map<String, dynamic>) {
    final parts = <String>[];
    final free = value['freeUntilDaysBefore'];
    if (free is num) {
      final n = free.toInt();
      parts.add(
        'Free cancellation up to $n day${n == 1 ? '' : 's'} before check-in',
      );
    }
    final partial = value['partialRefundPercent'];
    if (partial is num) {
      parts.add('Partial refund ${partial.toInt()}% after that');
    }
    final noRefund = value['noRefundAfterDaysBefore'];
    if (noRefund is num) {
      final n = noRefund.toInt();
      parts.add('No refund within $n day${n == 1 ? '' : 's'} of check-in');
    }
    return parts.isEmpty ? null : parts.join('. ') + '.';
  }
  return null;
}

/// Policy lines for display: a list as-is, or an object's entries
/// rendered as "key: value" (except the cancellation key, which lives
/// in [Hotel.cancellationPolicy]).
List<String> _asPolicyList(Object? value) {
  if (value is List) {
    return _asStringList(value);
  }
  if (value is Map<String, dynamic>) {
    final lines = <String>[];
    value.forEach((key, entry) {
      if (key == 'cancellationPolicy' ||
          key == 'cancellation' ||
          key == 'cancelPolicy') {
        return;
      }
      final text = entry is String ? entry : entry.toString();
      lines.add('$key: $text');
    });
    return lines;
  }
  return const <String>[];
}
