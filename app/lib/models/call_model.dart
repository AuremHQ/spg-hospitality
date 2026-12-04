/// Call models for Phase 3 calls (blueprint Sections 5 and 11).
///
/// The rule: every booking call goes through SPG's pooled virtual
/// number for that restaurant. The customer never sees the
/// restaurant's direct number, and the provider records the call.
/// If the provider is down, the listing falls back to the
/// restaurant's direct number with a note that the call is NOT
/// recorded by SPG — booking calls must never silently die.
///
/// Field names match the `Calls` table (Section 11) in camelCase,
/// like the Phase 2 booking model.
class RestaurantCall {
  const RestaurantCall({
    required this.id,
    required this.restaurantId,
    this.restaurantName,
    this.bookingId,
    required this.startTime,
    this.durationSeconds,
    required this.outcome,
    this.recordingUrl,
    this.pooledNumber,
    this.callerPhoneMasked,
  });

  factory RestaurantCall.fromJson(Map<String, dynamic> json) {
    return RestaurantCall(
      id: json['id']?.toString() ?? json['callId']?.toString() ?? '',
      restaurantId: json['restaurantId']?.toString() ??
          json['restaurant_id']?.toString() ??
          '',
      restaurantName: json['restaurantName'] as String?,
      bookingId: json['bookingId']?.toString(),
      startTime: json['startTime'] as String? ??
          json['createdAt'] as String? ??
          '',
      durationSeconds: _asInt(json['duration'] ?? json['durationSeconds']),
      outcome: (json['outcome'] as String? ?? 'missed').toLowerCase(),
      recordingUrl: json['recordingUrl'] as String?,
      // Wire fix (Phase 4, checked against Lane 1's calls service):
      // the `calls` table stores the number used as
      // `pooled_number_used` — the list endpoint returns raw Call
      // entities, so the key is `pooledNumberUsed`, not
      // `pooledNumber`. Accept both.
      pooledNumber: json['pooledNumber']?.toString() ??
          json['pooledNumberUsed']?.toString() ??
          json['pooled_number_used']?.toString(),
      // Wire fix (Phase 4): the `calls` table stores the caller as
      // `caller_phone_masked` (e.g. "981******42" — maskPhone keeps
      // the first 3 and last 2 digits). The Phase 3 model never read
      // it, so the call log could not show the masked caller phone
      // the blueprint (Section 5) requires. Never show a full
      // caller number — only this masked value.
      callerPhoneMasked: json['callerPhoneMasked'] as String? ??
          json['caller_phone_masked'] as String?,
    );
  }

  Map<String, dynamic> toJson() {
    return <String, dynamic>{
      'id': id,
      'restaurantId': restaurantId,
      'restaurantName': restaurantName,
      'bookingId': bookingId,
      'startTime': startTime,
      'durationSeconds': durationSeconds,
      'outcome': outcome,
      'recordingUrl': recordingUrl,
      'pooledNumber': pooledNumber,
      'callerPhoneMasked': callerPhoneMasked,
    };
  }

  final String id;
  final String restaurantId;

  /// Display name from the call payload; null when the payload
  /// carries only the restaurant id.
  final String? restaurantName;
  final String? bookingId;

  /// ISO timestamp of when the call started.
  final String startTime;

  /// Call length in seconds. Null when the call never connected.
  final int? durationSeconds;

  /// One of `connected` / `missed` / `voicemail` (Section 11).
  final String outcome;
  final String? recordingUrl;
  final String? pooledNumber;

  /// The caller's phone, masked by the backend (first 3 + last 2
  /// digits, e.g. "981******42"). Null when the backend did not send
  /// one. This is the ONLY caller phone the app ever shows.
  final String? callerPhoneMasked;

  bool get wasConnected => outcome == 'connected';

  String get restaurantLabel =>
      restaurantName != null && restaurantName!.isNotEmpty
          ? restaurantName!
          : 'Restaurant';

  String get outcomeLabel {
    switch (outcome) {
      case 'connected':
        return 'Connected';
      case 'missed':
        return 'Missed';
      case 'voicemail':
        return 'Voicemail';
      default:
        return outcome;
    }
  }

  /// 65 seconds -> "1 min 5 sec"; 45 seconds -> "45 sec"; null ->
  /// "Did not connect".
  String get durationLabel {
    final seconds = durationSeconds;
    if (seconds == null) return 'Did not connect';
    if (seconds < 60) return '$seconds sec';
    final minutes = seconds ~/ 60;
    final rest = seconds % 60;
    if (rest == 0) return '$minutes min';
    return '$minutes min $rest sec';
  }
}

/// What POST /restaurants/:id/call returns: the number to dial.
///
/// `providerAvailable` false means the telephony provider / pool is
/// unreachable — the app must then show `fallbackNumber` (the
/// restaurant's direct number) with a note that the call is NOT
/// recorded by SPG, per Section 5. `callId` is the call-log row the
/// backend created for this call, when the backend returns one.
class CallNumber {
  const CallNumber({
    required this.pooledNumber,
    required this.providerAvailable,
    this.fallbackNumber,
    this.callId,
  });

  factory CallNumber.fromJson(Map<String, dynamic> json) {
    final providerAvailable = _asBool(
      json['providerAvailable'] ?? json['provider_available'],
    );
    return CallNumber(
      pooledNumber: json['pooledNumber']?.toString() ??
          json['pooled_number']?.toString() ??
          '',
      providerAvailable: providerAvailable ?? true,
      // Merge fix: the backend sends `fallbackDirectNumber` (and the full
      // `call` row) — accept those spellings too, so the fallback number
      // is shown when the provider is down.
      fallbackNumber: json['fallbackNumber']?.toString() ??
          json['fallbackDirectNumber']?.toString() ??
          json['fallback_number']?.toString() ??
          json['fallback_direct_number']?.toString(),
      callId: json['callId']?.toString() ??
          json['call_id']?.toString() ??
          (json['call'] is Map<String, dynamic>
              ? json['call']['id']?.toString()
              : null),
    );
  }

  Map<String, dynamic> toJson() {
    return <String, dynamic>{
      'pooledNumber': pooledNumber,
      'providerAvailable': providerAvailable,
      'fallbackNumber': fallbackNumber,
      'callId': callId,
    };
  }

  final String pooledNumber;
  final bool providerAvailable;
  final String? fallbackNumber;
  final String? callId;

  /// The number the app actually dials: the pooled number when the
  /// provider is up, the direct fallback number when it is not.
  String get numberToDial =>
      providerAvailable ? pooledNumber : (fallbackNumber ?? pooledNumber);

  bool get hasFallback =>
      !providerAvailable &&
      fallbackNumber != null &&
      fallbackNumber!.isNotEmpty;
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
