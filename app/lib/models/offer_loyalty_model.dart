/// Offer + referral/loyalty models for Phase 6 (blueprint Sections 4
/// and 14 item 12).
///
/// Offers are `Offers` rows (Section 11): flat % / flat amount / happy
/// hour / prebook, with a start/end time and terms. A repeat-customer
/// offer is an offer row flagged for repeat customers — there is NO
/// loyalty-points currency in the blueprint, and none is invented
/// here. A referral reward is also an offer row, linked from the
/// referral.
///
/// Date rule (Phase 5 lesson): dates are calendar dates — a date-only
/// string is parsed as UTC midnight so it never shifts to the previous
/// day in EST.
DateTime? parseCalendarDate(String? value) {
  if (value == null || value.isEmpty) return null;
  if (value.length == 10) return DateTime.tryParse('${value}T00:00:00Z');
  final parsed = DateTime.tryParse(value);
  return parsed?.toUtc();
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

/// One offer row. `type` is one of `flat_pct` / `flat_amt` /
/// `happy_hour` / `prebook`. `restaurantName` is joined by the backend
/// so the list shows which restaurant the offer belongs to; it is
/// optional here.
class Offer {
  const Offer({
    required this.id,
    this.restaurantId,
    this.restaurantName,
    required this.type,
    required this.value,
    this.validFrom,
    this.validTo,
    this.terms,
    this.status = 'active',
    this.repeatCustomer = false,
  });

  factory Offer.fromJson(Map<String, dynamic> json) {
    return Offer(
      id: json['id']?.toString() ?? '',
      restaurantId: json['restaurantId']?.toString(),
      restaurantName: json['restaurantName'] as String?,
      type: json['type'] as String? ?? 'flat_pct',
      value: _asDouble(json['value']) ?? 0,
      validFrom: json['validFrom'] as String?,
      validTo: json['validTo'] as String?,
      terms: json['terms'] as String?,
      status: json['status'] as String? ?? 'active',
      repeatCustomer:
          _asBool(json['repeatCustomer'] ?? json['repeat_customer']) ??
              false,
    );
  }

  Map<String, dynamic> toJson() {
    return <String, dynamic>{
      'id': id,
      'restaurantId': restaurantId,
      'restaurantName': restaurantName,
      'type': type,
      'value': value,
      'validFrom': validFrom,
      'validTo': validTo,
      'terms': terms,
      'status': status,
      'repeatCustomer': repeatCustomer,
    };
  }

  final String id;
  final String? restaurantId;
  final String? restaurantName;
  final String type;
  final double value;
  final String? validFrom;
  final String? validTo;
  final String? terms;
  final String status;
  final bool repeatCustomer;

  String get typeLabel {
    switch (type) {
      case 'flat_pct':
        return '${value.toStringAsFixed(value.truncateToDouble() == value ? 0 : 1)}% off';
      case 'flat_amt':
        return '₹${value.toStringAsFixed(value.truncateToDouble() == value ? 0 : 1)} off';
      case 'happy_hour':
        return 'Happy hour — ${value.toStringAsFixed(value.truncateToDouble() == value ? 0 : 1)}% off';
      case 'prebook':
        return 'Pre-book offer — ${value.toStringAsFixed(value.truncateToDouble() == value ? 0 : 1)}% off';
      default:
        return type;
    }
  }

  String get restaurantLabel =>
      restaurantName != null && restaurantName!.isNotEmpty
          ? restaurantName!
          : 'SPG offer';

  bool get isActive => status == 'active';

  /// Active and still within its valid window (when the backend sent
  /// one). An offer without dates is treated as valid — the app never
  /// invents an expiry.
  bool get isCurrentlyValid {
    if (!isActive) return false;
    final now = DateTime.now().toUtc();
    final from = parseCalendarDate(validFrom);
    final to = parseCalendarDate(validTo);
    if (from != null && now.isBefore(from)) return false;
    if (to != null && now.isAfter(to)) return false;
    return true;
  }

  String get validLabel {
    if (validFrom == null && validTo == null) return '';
    final from = validFrom == null
        ? ''
        : _shortDate(validFrom!);
    final to = validTo == null ? '' : _shortDate(validTo!);
    if (from.isNotEmpty && to.isNotEmpty) return 'Valid $from – $to';
    if (to.isNotEmpty) return 'Valid until $to';
    return 'Valid from $from';
  }

  static String _shortDate(String value) {
    final parsed = parseCalendarDate(value);
    if (parsed == null) return value;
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
    return '${parsed.day} ${months[parsed.month - 1]} ${parsed.year}';
  }
}

/// One referral row: who was referred, and whether the reward has
/// been given yet. `status` is `pending` or `rewarded`.
class ReferralRow {
  const ReferralRow({
    required this.id,
    this.referredUserId,
    this.referredName,
    required this.status,
    this.rewardOfferId,
    this.createdAt,
  });

  factory ReferralRow.fromJson(Map<String, dynamic> json) {
    return ReferralRow(
      id: json['id']?.toString() ?? '',
      referredUserId: json['referredUserId']?.toString(),
      referredName: json['referredName'] as String?,
      status: json['status'] as String? ?? 'pending',
      rewardOfferId: json['rewardOfferId']?.toString(),
      createdAt: json['createdAt'] as String?,
    );
  }

  final String id;
  final String? referredUserId;
  final String? referredName;
  final String status;
  final String? rewardOfferId;
  final String? createdAt;

  String get statusLabel =>
      status == 'rewarded' ? 'Reward given' : 'Reward pending';
}

/// The signed-in customer's referral state: their code plus the
/// people who signed up with it and each reward's status.
class ReferralInfo {
  const ReferralInfo({
    required this.code,
    this.referrals = const <ReferralRow>[],
  });

  factory ReferralInfo.fromJson(Map<String, dynamic> json) {
    final raw = json['referrals'];
    final referrals = raw is List
        ? raw
              .whereType<Map<String, dynamic>>()
              .map(ReferralRow.fromJson)
              .toList()
        : <ReferralRow>[];
    return ReferralInfo(
      code: json['code'] as String? ?? '',
      referrals: referrals,
    );
  }

  final String code;
  final List<ReferralRow> referrals;

  int get rewardedCount =>
      referrals.where((row) => row.status == 'rewarded').length;

  int get pendingCount =>
      referrals.where((row) => row.status != 'rewarded').length;
}
