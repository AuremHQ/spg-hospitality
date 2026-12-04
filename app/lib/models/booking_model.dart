/// Booking models for Phase 2 table booking.
///
/// Field names match the backend `bookings` table (blueprint Section 11,
/// `backend/src/database/entities/booking.entity.ts`) and the Phase 2 API
/// contract: the JSON keys are the entity's camelCase property names
/// (`restaurantId`, `timeSlot`, `bookingChannel`, `bookingType`, ...).
///
/// Notes from the contract:
/// - `status` is one of `pending` / `confirmed` / `cancelled` /
///   `no-show` / `completed`. FIT books confirm instantly; GROUP books
///   may stay `pending` until the restaurant approves them
///   (`approvalNeeded`).
/// - `bookingChannel` is one of `direct` / `with_driver` / `with_guide` /
///   `company` — every booking has exactly one channel (Section 3).
/// - `bookedPrice` is a snapshot at booking time; later menu price
///   changes never change an existing booking.
/// - `restaurantName` / `cancellationRule` are NOT stored columns: the
///   backend includes them in the booking payloads it returns so the app
///   can show the restaurant and its cancellation rule without a second
///   request. Both are optional here — a payload without them still
///   parses.
class Booking {
  const Booking({
    required this.id,
    required this.restaurantId,
    this.restaurantName,
    required this.date,
    required this.timeSlot,
    required this.partySize,
    this.areaPreference,
    this.specialRequests,
    required this.status,
    required this.bookingChannel,
    required this.bookingType,
    this.groupContactPerson,
    this.groupSize,
    this.groupRate,
    this.depositAmount,
    this.depositStatus,
    this.approvalNeeded = false,
    this.driverId,
    this.guideId,
    this.companyId,
    this.guestName,
    this.guestPhone,
    this.bookedPrice,
    this.cancellationRule,
  });

  factory Booking.fromJson(Map<String, dynamic> json) {
    return Booking(
      id: json['id']?.toString() ?? '',
      restaurantId: json['restaurantId']?.toString() ?? '',
      restaurantName: json['restaurantName'] as String?,
      date: json['date'] as String? ?? '',
      timeSlot: json['timeSlot'] as String? ?? '',
      partySize: _asInt(json['partySize']) ?? 1,
      areaPreference: json['areaPreference'] as String?,
      specialRequests: json['specialRequests'] as String?,
      status: json['status'] as String? ?? 'pending',
      bookingChannel: json['bookingChannel'] as String? ?? 'direct',
      bookingType: json['bookingType'] as String? ?? 'FIT',
      groupContactPerson: json['groupContactPerson'] as String?,
      groupSize: _asInt(json['groupSize']),
      groupRate: _asInt(json['groupRate']),
      depositAmount: _asInt(json['depositAmount']),
      depositStatus: json['depositStatus'] as String?,
      approvalNeeded: _asBool(json['approvalNeeded']) ?? false,
      driverId: json['driverId']?.toString(),
      guideId: json['guideId']?.toString(),
      companyId: json['companyId']?.toString(),
      guestName: json['guestName'] as String?,
      guestPhone: json['guestPhone'] as String?,
      bookedPrice: _asInt(json['bookedPrice']),
      cancellationRule: json['cancellationRule'] as String?,
    );
  }

  Map<String, dynamic> toJson() {
    return <String, dynamic>{
      'id': id,
      'restaurantId': restaurantId,
      'restaurantName': restaurantName,
      'date': date,
      'timeSlot': timeSlot,
      'partySize': partySize,
      'areaPreference': areaPreference,
      'specialRequests': specialRequests,
      'status': status,
      'bookingChannel': bookingChannel,
      'bookingType': bookingType,
      'groupContactPerson': groupContactPerson,
      'groupSize': groupSize,
      'groupRate': groupRate,
      'depositAmount': depositAmount,
      'depositStatus': depositStatus,
      'approvalNeeded': approvalNeeded,
      'driverId': driverId,
      'guideId': guideId,
      'companyId': companyId,
      'guestName': guestName,
      'guestPhone': guestPhone,
      'bookedPrice': bookedPrice,
      'cancellationRule': cancellationRule,
    };
  }

  Booking copyWith({
    String? id,
    String? restaurantId,
    String? restaurantName,
    String? date,
    String? timeSlot,
    int? partySize,
    String? areaPreference,
    String? specialRequests,
    String? status,
    String? bookingChannel,
    String? bookingType,
    String? groupContactPerson,
    int? groupSize,
    int? groupRate,
    int? depositAmount,
    String? depositStatus,
    bool? approvalNeeded,
    String? driverId,
    String? guideId,
    String? companyId,
    String? guestName,
    String? guestPhone,
    int? bookedPrice,
    String? cancellationRule,
  }) {
    return Booking(
      id: id ?? this.id,
      restaurantId: restaurantId ?? this.restaurantId,
      restaurantName: restaurantName ?? this.restaurantName,
      date: date ?? this.date,
      timeSlot: timeSlot ?? this.timeSlot,
      partySize: partySize ?? this.partySize,
      areaPreference: areaPreference ?? this.areaPreference,
      specialRequests: specialRequests ?? this.specialRequests,
      status: status ?? this.status,
      bookingChannel: bookingChannel ?? this.bookingChannel,
      bookingType: bookingType ?? this.bookingType,
      groupContactPerson: groupContactPerson ?? this.groupContactPerson,
      groupSize: groupSize ?? this.groupSize,
      groupRate: groupRate ?? this.groupRate,
      depositAmount: depositAmount ?? this.depositAmount,
      depositStatus: depositStatus ?? this.depositStatus,
      approvalNeeded: approvalNeeded ?? this.approvalNeeded,
      driverId: driverId ?? this.driverId,
      guideId: guideId ?? this.guideId,
      companyId: companyId ?? this.companyId,
      guestName: guestName ?? this.guestName,
      guestPhone: guestPhone ?? this.guestPhone,
      bookedPrice: bookedPrice ?? this.bookedPrice,
      cancellationRule: cancellationRule ?? this.cancellationRule,
    );
  }

  final String id;
  final String restaurantId;

  /// Display name from the booking payload; null when the payload
  /// carries only the restaurant id.
  final String? restaurantName;

  /// "yyyy-MM-dd" as stored.
  final String date;

  /// "HH:mm" as stored (e.g. "19:00").
  final String timeSlot;
  final int partySize;
  final String? areaPreference;
  final String? specialRequests;
  final String status;
  final String bookingChannel;
  final String bookingType;
  final String? groupContactPerson;
  final int? groupSize;
  final int? groupRate;
  final int? depositAmount;
  final String? depositStatus;
  final bool approvalNeeded;
  final String? driverId;
  final String? guideId;
  final String? companyId;
  final String? guestName;
  final String? guestPhone;
  final int? bookedPrice;

  /// The restaurant's cancellation rule as returned with the booking.
  /// Null when the backend did not send one — the app never invents
  /// a rule.
  final String? cancellationRule;

  bool get isGroup => bookingType == 'GROUP';

  bool get isCancellable => status == 'pending' || status == 'confirmed';

  /// Upcoming = today or later and not cancelled / no-show / completed.
  bool get isUpcoming {
    if (status == 'cancelled' ||
        status == 'no-show' ||
        status == 'completed') {
      return false;
    }
    final booked = DateTime.tryParse(date);
    if (booked == null) return true;
    final now = DateTime.now();
    final today = DateTime(now.year, now.month, now.day);
    return !booked.isBefore(today);
  }

  String get restaurantLabel =>
      restaurantName != null && restaurantName!.isNotEmpty
          ? restaurantName!
          : 'Restaurant';

  /// "2026-12-05" -> "Sat, 5 Dec 2026". Returns the raw value when it
  /// does not parse.
  String get dateLabel {
    final parsed = DateTime.tryParse(date);
    if (parsed == null) return date;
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

  /// "19:00" -> "7:00 PM". Returns the input unchanged if unparseable.
  String get timeLabel => formatTimeSlot(timeSlot);

  static String formatTimeSlot(String value) {
    final parts = value.split(':');
    if (parts.length < 2) return value;
    final hour = int.tryParse(parts[0]);
    final minute = int.tryParse(parts[1]);
    if (hour == null || minute == null) return value;
    final suffix = hour >= 12 ? 'PM' : 'AM';
    final hour12 = hour % 12 == 0 ? 12 : hour % 12;
    return '$hour12:${minute.toString().padLeft(2, '0')} $suffix';
  }

  String get statusLabel {
    switch (status) {
      case 'pending':
        return approvalNeeded ? 'Pending approval' : 'Pending';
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

  String get channelLabel {
    switch (bookingChannel) {
      case 'with_driver':
        return 'With driver';
      case 'with_guide':
        return 'With guide';
      case 'company':
        return 'Company booking';
      case 'direct':
      default:
        return 'Direct';
    }
  }

  String get partyLabel {
    final size = isGroup ? (groupSize ?? partySize) : partySize;
    return '$size ${size == 1 ? 'guest' : 'guests'}';
  }

  String get depositLabel {
    if (depositAmount == null) return 'No deposit asked';
    final statusText = depositStatus == null ? '' : ' (${depositStatus!})';
    return '₹$depositAmount deposit$statusText';
  }
}

/// One slot from GET /bookings/availability: the time and whether it can
/// still be picked. A slot that just got booked comes back unavailable
/// and the picker greys it out at once (blueprint Section 19 item 5).
class TimeSlotAvailability {
  const TimeSlotAvailability({
    required this.timeSlot,
    required this.available,
    this.freeTables,
  });

  factory TimeSlotAvailability.fromJson(Map<String, dynamic> json) {
    return TimeSlotAvailability(
      timeSlot: json['timeSlot'] as String? ?? '',
      available: _asBool(json['available']) ?? true,
      freeTables: _asInt(json['freeTables']),
    );
  }

  Map<String, dynamic> toJson() {
    return <String, dynamic>{
      'timeSlot': timeSlot,
      'available': available,
      'freeTables': freeTables,
    };
  }

  final String timeSlot;
  final bool available;
  final int? freeTables;

  String get label => Booking.formatTimeSlot(timeSlot);
}

int? _asInt(Object? value) {
  if (value is int) return value;
  if (value is num) return value.toInt();
  if (value is String) return int.tryParse(value);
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
