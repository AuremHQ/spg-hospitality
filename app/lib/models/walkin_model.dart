/// Walk-in models for Phase 4 walk-ins (blueprint Sections 4 and 11).
///
/// A customer joins a restaurant's waitlist without a booking: party
/// size + name + phone, and gets a waitlist number and an estimated
/// wait (Section 21 FAQ). The app tells the customer when the table
/// is nearly ready and when it is ready — then the customer has 10
/// minutes to arrive (Section 16 question 5 default) or the table is
/// released. Joining a waitlist does not guarantee a table
/// (Section 22).
///
/// Field names match the `Walk-ins` table (Section 11) in camelCase,
/// like the Phase 2 booking model. Guest name/phone are stored on the
/// entry (migration 1760000000030, merge fix Phase 4). Endpoint
/// shapes are verified against Lane 1's controller — see
/// `walkin_api.dart`.
class Walkin {
  const Walkin({
    required this.id,
    required this.restaurantId,
    this.restaurantName,
    required this.partySize,
    required this.waitlistNumber,
    this.estimatedWaitMinutes,
    required this.status,
    required this.joinedAt,
    this.calledAt,
    this.seatedAt,
    this.position,
  });

  factory Walkin.fromJson(Map<String, dynamic> json) {
    return Walkin(
      id: json['id']?.toString() ?? json['walkinId']?.toString() ?? '',
      restaurantId: json['restaurantId']?.toString() ??
          json['restaurant_id']?.toString() ??
          '',
      restaurantName: json['restaurantName'] as String?,
      partySize: _asInt(json['partySize'] ?? json['party_size']) ?? 1,
      waitlistNumber:
          _asInt(json['waitlistNumber'] ?? json['waitlist_number']) ?? 0,
      estimatedWaitMinutes: _asInt(
        json['estimatedWaitMinutes'] ??
            json['estimated_wait_minutes'] ??
            json['estimatedWait'],
      ),
      status: (json['status'] as String? ?? 'waiting').toLowerCase(),
      joinedAt: json['joinedAt'] as String? ??
          json['joined_at'] as String? ??
          json['createdAt'] as String? ??
          '',
      calledAt: json['calledAt'] as String?,
      seatedAt: json['seatedAt'] as String?,
      position: _asInt(json['position']),
    );
  }

  Map<String, dynamic> toJson() {
    return <String, dynamic>{
      'id': id,
      'restaurantId': restaurantId,
      'restaurantName': restaurantName,
      'partySize': partySize,
      'waitlistNumber': waitlistNumber,
      'estimatedWaitMinutes': estimatedWaitMinutes,
      'status': status,
      'joinedAt': joinedAt,
      'calledAt': calledAt,
      'seatedAt': seatedAt,
      'position': position,
    };
  }

  final String id;
  final String restaurantId;
  final String? restaurantName;

  /// How many people are waiting for a table.
  final int partySize;

  /// The number the customer was given when they joined (Section 19
  /// item 8 shows this number big).
  final int waitlistNumber;

  /// Estimated wait in minutes, when the backend knows it.
  final int? estimatedWaitMinutes;

  /// One of `waiting` / `called` / `ready` / `seated` / `left` /
  /// `expired` (Section 11).
  final String status;
  final String joinedAt;
  final String? calledAt;
  final String? seatedAt;

  /// Place in the queue, when the backend sends it. The waitlist
  /// number is NOT the position (numbers are never reused within a
  /// day), so this stays null unless the backend reports it.
  final int? position;

  bool get isReady => status == 'ready';
  bool get isCalled => status == 'called';
  bool get isActive =>
      status == 'waiting' || status == 'called' || status == 'ready';
  bool get isDone =>
      status == 'seated' || status == 'left' || status == 'expired';

  String get statusLabel {
    switch (status) {
      case 'waiting':
        return 'Waiting';
      case 'called':
        return 'Called — get ready';
      case 'ready':
        return 'Table ready';
      case 'seated':
        return 'Seated';
      case 'left':
        return 'Left the waitlist';
      case 'expired':
        return 'Expired';
      default:
        return status;
    }
  }

  String get restaurantLabel =>
      restaurantName != null && restaurantName!.isNotEmpty
          ? restaurantName!
          : 'Restaurant';

  /// "25 min" — or "No estimate yet" when the backend sent none.
  String get estimatedWaitLabel => estimatedWaitMinutes == null
      ? 'No estimate yet'
      : '$estimatedWaitMinutes min';

  /// "Position 2 in the queue" — or "" when the backend did not send
  /// a position. The waitlist number is shown separately and is not
  /// used as a position.
  String get positionLabel =>
      position == null ? '' : 'Position $position in the queue';
}

/// Body for POST /restaurants/:id/waitlist (join the waitlist).
///
/// `guestName` / `guestPhone` are stored on the walk-in row
/// (migration 1760000000030). The app always sends them: a walk-in
/// party may be waiting under a different name than the account
/// holder's, and the restaurant calls the party by name.
class JoinWalkinRequest {
  const JoinWalkinRequest({
    required this.partySize,
    required this.guestName,
    required this.guestPhone,
  });

  final int partySize;
  final String guestName;

  /// 10-digit Indian mobile, without the +91 prefix.
  final String guestPhone;

  Map<String, dynamic> toJson() {
    return <String, dynamic>{
      'partySize': partySize,
      'guestName': guestName,
      'guestPhone': guestPhone,
    };
  }
}

/// Party-size validator for the join-waitlist form: 1–20 people.
/// Above 20 the customer should book a GROUP table instead.
String? validatePartySize(String? value) {
  if (value == null || value.trim().isEmpty) {
    return 'Enter your party size';
  }
  final size = int.tryParse(value.trim());
  if (size == null) return 'Enter the number of people';
  if (size < 1) return 'Party size must be at least 1';
  if (size > 20) {
    return 'For more than 20 people, book a GROUP table instead';
  }
  return null;
}

/// Guest-name validator: the restaurant calls the party by this name.
String? validateGuestName(String? value) {
  if (value == null || value.trim().isEmpty) {
    return 'Enter a name for the waitlist';
  }
  return null;
}

/// Guest-phone validator: 10-digit Indian mobile, digits only,
/// without the +91 prefix (same rule as the PIN sign-in phone).
String? validateGuestPhone(String? value) {
  if (value == null || value.trim().isEmpty) {
    return 'Enter a 10-digit mobile number';
  }
  final phone = value.trim();
  if (phone.length != 10) {
    return 'Mobile number is 10 digits long';
  }
  if (int.tryParse(phone) == null) {
    return 'Mobile number is digits only';
  }
  return null;
}

int? _asInt(Object? value) {
  if (value is int) return value;
  if (value is num) return value.toInt();
  if (value is String) return int.tryParse(value);
  return null;
}
