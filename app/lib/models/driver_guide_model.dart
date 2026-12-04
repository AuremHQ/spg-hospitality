/// Driver/guide models for Phase 6 (blueprint Sections 7 and 11).
///
/// Field names match the backend `drivers`, `guides`,
/// `driver_guide_bookings`, `commissions` and `remittances` tables
/// (camelCase entity property names, as the API returns them).
///
/// Privacy rules (blueprint Section 7):
/// - A driver/guide's phone is NEVER shown in the app and is never
///   stored here — contact goes through the SPG pooled numbers, the
///   same call flow as restaurant calls. This model deliberately has
///   no phone field; a payload that carries one is ignored.
/// - Live location is shared only during a trip and only with that
///   trip's customer, with consent. The app never tracks location in
///   the background — it only reads the latest point the backend
///   holds ([LiveLocationPoint]).
/// - Money: the app never holds customer money. The driver/guide fee
///   is paid direct (their own UPI in-app, or cash); SPG's commission
///   is remitted BY the driver/guide TO SPG (Model A).
///
/// Date rule (Phase 5 lesson): dates are calendar dates — a date-only
/// string is parsed as UTC midnight so it never shifts to the previous
/// day in EST. [parseCalendarDate] enforces that everywhere below.
DateTime? parseCalendarDate(String? value) {
  if (value == null || value.isEmpty) return null;
  if (value.length == 10) return DateTime.tryParse('${value}T00:00:00Z');
  final parsed = DateTime.tryParse(value);
  return parsed?.toUtc();
}

/// "2026-12-05" -> "Sat, 5 Dec 2026". Returns the raw value when it
/// does not parse.
String calendarDateLabel(String value) {
  final parsed = parseCalendarDate(value);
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

/// One driver or guide profile. `type` is `driver` or `guide`.
/// Drivers carry vehicle fields; guides carry languages / areas /
/// themes. Fields the other kind does not use stay null.
class DriverGuide {
  const DriverGuide({
    required this.id,
    required this.type,
    required this.name,
    this.photoUrl,
    this.rating,
    this.tripsCompleted = 0,
    this.languages = const <String>[],
    this.vehicleMake,
    this.vehicleModel,
    this.vehicleNumber,
    this.areas = const <String>[],
    this.themes = const <String>[],
    this.rate,
    this.idVerified = false,
    this.backgroundCheck = 'pending',
    this.status = 'active',
    this.insuranceExpiry,
    this.upiId,
  });

  factory DriverGuide.fromJson(Map<String, dynamic> json) {
    return DriverGuide(
      id: json['id']?.toString() ?? '',
      type: json['type'] as String? ?? 'driver',
      name: json['name'] as String? ?? '',
      photoUrl: json['photoUrl'] as String?,
      rating: _asDouble(json['rating']),
      tripsCompleted: _asInt(json['tripsCompleted']) ?? 0,
      languages: _asStringList(json['languages']),
      vehicleMake: json['vehicleMake'] as String?,
      vehicleModel: json['vehicleModel'] as String?,
      vehicleNumber: json['vehicleNumber'] as String?,
      areas: _asStringList(json['areas']),
      themes: _asStringList(json['themes']),
      rate: _asInt(json['rate']),
      idVerified: _asBool(json['idVerified']) ?? false,
      backgroundCheck: json['backgroundCheck'] as String? ?? 'pending',
      status: json['status'] as String? ?? 'active',
      insuranceExpiry: json['insuranceExpiry'] as String?,
      upiId: json['upiId'] as String?,
    );
  }

  Map<String, dynamic> toJson() {
    return <String, dynamic>{
      'id': id,
      'type': type,
      'name': name,
      'photoUrl': photoUrl,
      'rating': rating,
      'tripsCompleted': tripsCompleted,
      'languages': languages,
      'vehicleMake': vehicleMake,
      'vehicleModel': vehicleModel,
      'vehicleNumber': vehicleNumber,
      'areas': areas,
      'themes': themes,
      'rate': rate,
      'idVerified': idVerified,
      'backgroundCheck': backgroundCheck,
      'status': status,
      'insuranceExpiry': insuranceExpiry,
      'upiId': upiId,
    };
  }

  final String id;
  final String type;
  final String name;
  final String? photoUrl;
  final double? rating;
  final int tripsCompleted;
  final List<String> languages;
  final String? vehicleMake;
  final String? vehicleModel;
  final String? vehicleNumber;
  final List<String> areas;
  final List<String> themes;
  final int? rate;
  final bool idVerified;
  final String backgroundCheck;
  final String status;
  final String? insuranceExpiry;

  /// The driver/guide's own UPI id, shown so the customer can pay the
  /// fee direct. Null when the backend did not send one — the app
  /// never invents a payment handle.
  final String? upiId;

  bool get isDriver => type == 'driver';
  bool get isGuide => type == 'guide';

  String get ratingLabel =>
      rating == null ? 'New' : rating!.toStringAsFixed(1);

  String get tripsLabel =>
      '$tripsCompleted ${tripsCompleted == 1 ? 'trip' : 'trips'} completed';

  String get vehicleLabel {
    final parts = <String>[
      if (vehicleMake != null && vehicleMake!.isNotEmpty) vehicleMake!,
      if (vehicleModel != null && vehicleModel!.isNotEmpty) vehicleModel!,
      if (vehicleNumber != null && vehicleNumber!.isNotEmpty)
        '(${vehicleNumber!})',
    ];
    return parts.join(' ');
  }

  String get rateLabel => rate == null ? 'Rate on request' : '₹$rate';

  /// Insurance expiry blocks new trips when it has lapsed
  /// (blueprint Section 7). Null expiry means the backend sent none —
  /// the app does not block on a missing value, the backend does.
  bool get insuranceExpired {
    final expiry = parseCalendarDate(insuranceExpiry);
    if (expiry == null) return false;
    final now = DateTime.now().toUtc();
    final today = DateTime.utc(now.year, now.month, now.day);
    return expiry.isBefore(today);
  }
}

/// One driver/guide trip (a `driver_guide_bookings` row).
///
/// `status` is one of `pending` / `assigned` / `en_route` / `arrived` /
/// `completed` / `cancelled`. `driverName` / `guideName` and
/// `driverPhotoUrl` are joined by the backend so the customer sees who
/// is coming without a second request; all are optional here.
class DriverGuideBooking {
  const DriverGuideBooking({
    required this.id,
    this.customerId,
    this.driverId,
    this.guideId,
    required this.type,
    required this.date,
    this.timeSlot,
    this.pickupPoint,
    this.dropPoint,
    this.area,
    this.durationMinutes,
    this.price,
    this.commissionAmount,
    required this.status,
    this.driverName,
    this.guideName,
    this.driverPhotoUrl,
    this.guidePhotoUrl,
    this.guestName,
    this.guestPhone,
  });

  factory DriverGuideBooking.fromJson(Map<String, dynamic> json) {
    return DriverGuideBooking(
      id: json['id']?.toString() ?? '',
      customerId: json['customerId']?.toString(),
      driverId: json['driverId']?.toString(),
      guideId: json['guideId']?.toString(),
      type: json['type'] as String? ?? 'driver',
      date: json['date'] as String? ?? '',
      timeSlot: json['timeSlot'] as String?,
      pickupPoint: json['pickupPoint'] as String?,
      dropPoint: json['dropPoint'] as String?,
      area: json['area'] as String?,
      durationMinutes: _asInt(json['durationMinutes']),
      price: _asInt(json['price']),
      commissionAmount: _asInt(json['commissionAmount']),
      status: json['status'] as String? ?? 'pending',
      driverName: json['driverName'] as String?,
      guideName: json['guideName'] as String?,
      driverPhotoUrl: json['driverPhotoUrl'] as String?,
      guidePhotoUrl: json['guidePhotoUrl'] as String?,
      guestName: json['guestName'] as String?,
      guestPhone: json['guestPhone'] as String?,
    );
  }

  Map<String, dynamic> toJson() {
    return <String, dynamic>{
      'id': id,
      'customerId': customerId,
      'driverId': driverId,
      'guideId': guideId,
      'type': type,
      'date': date,
      'timeSlot': timeSlot,
      'pickupPoint': pickupPoint,
      'dropPoint': dropPoint,
      'area': area,
      'durationMinutes': durationMinutes,
      'price': price,
      'commissionAmount': commissionAmount,
      'status': status,
      'driverName': driverName,
      'guideName': guideName,
      'driverPhotoUrl': driverPhotoUrl,
      'guidePhotoUrl': guidePhotoUrl,
      'guestName': guestName,
      'guestPhone': guestPhone,
    };
  }

  DriverGuideBooking copyWith({String? status}) {
    return DriverGuideBooking(
      id: id,
      customerId: customerId,
      driverId: driverId,
      guideId: guideId,
      type: type,
      date: date,
      timeSlot: timeSlot,
      pickupPoint: pickupPoint,
      dropPoint: dropPoint,
      area: area,
      durationMinutes: durationMinutes,
      price: price,
      commissionAmount: commissionAmount,
      status: status ?? this.status,
      driverName: driverName,
      guideName: guideName,
      driverPhotoUrl: driverPhotoUrl,
      guidePhotoUrl: guidePhotoUrl,
      guestName: guestName,
      guestPhone: guestPhone,
    );
  }

  final String id;
  final String? customerId;
  final String? driverId;
  final String? guideId;
  final String type;
  final String date;
  final String? timeSlot;
  final String? pickupPoint;
  final String? dropPoint;
  final String? area;
  final int? durationMinutes;
  final int? price;
  final int? commissionAmount;
  final String status;
  final String? driverName;
  final String? guideName;
  final String? driverPhotoUrl;
  final String? guidePhotoUrl;
  final String? guestName;
  final String? guestPhone;

  String get personName =>
      driverName ?? guideName ?? (type == 'guide' ? 'Guide' : 'Driver');

  String? get personPhotoUrl => driverPhotoUrl ?? guidePhotoUrl;

  String get dateLabel => calendarDateLabel(date);

  String get timeLabel {
    if (timeSlot == null || timeSlot!.isEmpty) return '';
    final parts = timeSlot!.split(':');
    if (parts.length < 2) return timeSlot!;
    final hour = int.tryParse(parts[0]);
    final minute = int.tryParse(parts[1]);
    if (hour == null || minute == null) return timeSlot!;
    final suffix = hour >= 12 ? 'PM' : 'AM';
    final hour12 = hour % 12 == 0 ? 12 : hour % 12;
    return '$hour12:${minute.toString().padLeft(2, '0')} $suffix';
  }

  String get routeLabel {
    if (pickupPoint != null && dropPoint != null) {
      return '$pickupPoint → $dropPoint';
    }
    if (area != null && area!.isNotEmpty) return area!;
    return pickupPoint ?? dropPoint ?? '';
  }

  String get priceLabel => price == null ? 'Price on confirmation' : '₹$price';

  /// "You pay this directly to the driver/guide — their UPI in-app,
  /// or cash. It is NOT on the restaurant's food bill."
  String get paymentNote =>
      'You pay $priceLabel directly to your ${type == 'guide' ? 'guide' : 'driver'} '
      '(their UPI in-app, or cash). It is not on the restaurant bill.';

  String get statusLabel {
    switch (status) {
      case 'pending':
        return 'Pending';
      case 'assigned':
        return 'Assigned';
      case 'en_route':
        return 'En route';
      case 'arrived':
        return 'Arrived';
      case 'completed':
        return 'Completed';
      case 'cancelled':
        return 'Cancelled';
      default:
        return status;
    }
  }

  bool get isCancellable => status == 'pending' || status == 'assigned';

  bool get isLive => status == 'assigned' || status == 'en_route' || status == 'arrived';

  bool get isRateable => status == 'completed';

  /// Upcoming = today or later and not cancelled / completed.
  bool get isUpcoming {
    if (status == 'cancelled' || status == 'completed') return false;
    final booked = parseCalendarDate(date);
    if (booked == null) return true;
    final now = DateTime.now().toUtc();
    final today = DateTime.utc(now.year, now.month, now.day);
    return !booked.isBefore(today);
  }
}

/// The latest live-location point the backend holds for a trip.
/// The app only reads it — it never tracks location in the background.
class LiveLocationPoint {
  const LiveLocationPoint({
    required this.latitude,
    required this.longitude,
    this.updatedAt,
    this.sharingConsent = false,
  });

  factory LiveLocationPoint.fromJson(Map<String, dynamic> json) {
    return LiveLocationPoint(
      latitude: _asDouble(json['latitude']) ?? _asDouble(json['lat']) ?? 0,
      longitude: _asDouble(json['longitude']) ?? _asDouble(json['lng']) ?? 0,
      // The server returns {lat, lng, recordedAt} — recordedAt is the
      // share time; updatedAt/updated_at are accepted for older shapes.
      updatedAt: json['updatedAt'] as String? ??
          json['updated_at'] as String? ??
          json['recordedAt'] as String?,
      sharingConsent:
          _asBool(json['sharingConsent'] ?? json['consent']) ?? false,
    );
  }

  Map<String, dynamic> toJson() {
    return <String, dynamic>{
      'latitude': latitude,
      'longitude': longitude,
      'updatedAt': updatedAt,
      'sharingConsent': sharingConsent,
    };
  }

  final double latitude;
  final double longitude;
  final String? updatedAt;
  final bool sharingConsent;

  bool get hasPoint => latitude != 0 || longitude != 0;

  String get mapsUrl =>
      'https://www.google.com/maps?q=$latitude,$longitude';
}

/// One in-trip SOS record (POST returns the recorded alert).
class SosAlert {
  const SosAlert({
    required this.id,
    required this.bookingId,
    required this.status,
    this.createdAt,
  });

  factory SosAlert.fromJson(Map<String, dynamic> json) {
    return SosAlert(
      id: json['id']?.toString() ?? '',
      bookingId:
          json['bookingId']?.toString() ?? json['tripId']?.toString() ?? '',
      status: json['status'] as String? ?? 'sent',
      createdAt: json['createdAt'] as String?,
    );
  }

  final String id;
  final String bookingId;
  final String status;
  final String? createdAt;
}

/// One `commissions` row, as the driver/guide sees it in their own
/// earnings view (Model A): the fee they kept, the commission due to
/// SPG on that fee, and whether it is due / received / waived.
class CommissionRow {
  const CommissionRow({
    required this.id,
    this.tripId,
    this.fee = 0,
    this.commissionRate,
    this.commissionDue = 0,
    required this.status,
    this.tripDate,
  });

  factory CommissionRow.fromJson(Map<String, dynamic> json) {
    return CommissionRow(
      id: json['id']?.toString() ?? '',
      tripId: json['tripId']?.toString(),
      fee: _asInt(json['fee']) ?? 0,
      commissionRate: _asDouble(json['commissionRate']),
      commissionDue: _asInt(json['commissionDue']) ?? 0,
      status: json['status'] as String? ?? 'due',
      tripDate: json['tripDate'] as String? ?? json['createdAt'] as String?,
    );
  }

  final String id;
  final String? tripId;
  final int fee;
  final double? commissionRate;
  final int commissionDue;
  final String status;
  final String? tripDate;

  String get statusLabel {
    switch (status) {
      case 'due':
        return 'Due';
      case 'received':
        return 'Received';
      case 'waived':
        return 'Waived';
      default:
        return status;
    }
  }
}

/// One `remittances` row — the driver/guide's record of a commission
/// payment to SPG (amount + bank reference; super admin approves).
class RemittanceRow {
  const RemittanceRow({
    required this.id,
    this.commissionId,
    this.amount = 0,
    this.bankRef,
    required this.status,
    this.remittedAt,
    this.approvedAt,
  });

  factory RemittanceRow.fromJson(Map<String, dynamic> json) {
    return RemittanceRow(
      id: json['id']?.toString() ?? '',
      commissionId: json['commissionId']?.toString(),
      amount: _asInt(json['amount']) ?? 0,
      bankRef: json['bankRef'] as String? ?? json['bank_ref'] as String?,
      status: json['status'] as String? ?? 'due',
      remittedAt: json['remittedAt'] as String?,
      approvedAt: json['approvedAt'] as String?,
    );
  }

  final String id;
  final String? commissionId;
  final int amount;
  final String? bankRef;
  final String status;
  final String? remittedAt;
  final String? approvedAt;

  String get statusLabel {
    switch (status) {
      case 'due':
        return 'Recorded — waiting for approval';
      case 'approved':
        return 'Approved';
      case 'received':
        return 'Received by SPG';
      default:
        return status;
    }
  }
}
