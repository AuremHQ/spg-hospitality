/// Payment models for Phase 3 QR-direct payments (blueprint Sections 6
/// and 11).
///
/// The rule: the customer pays by scanning the restaurant's own UPI QR.
/// The money goes straight to the restaurant — the app never holds it.
/// The app only stores a payment RECORD: amount, 12-digit UTR, time,
/// booking, status. A typed UTR proves nothing by itself (anyone can
/// type 12 digits); only the restaurant confirming receipt makes a
/// payment "confirmed". Nothing here checks a UTR against NPCI/UPI.
///
/// Field names match the `Payments` table (Section 11) in camelCase,
/// like the Phase 2 booking model. `fromJson` also accepts the Gemini
/// spec's `upi_ref_number` / `gross_amount` spellings, in case the
/// backend returns those.
class Payment {
  const Payment({
    required this.id,
    required this.bookingId,
    required this.restaurantId,
    this.restaurantName,
    required this.amount,
    this.method = 'UPI',
    required this.utr,
    this.screenshotUrl,
    required this.status,
    required this.recordedAt,
    this.confirmedAt,
    this.receiptNumber,
  });

  factory Payment.fromJson(Map<String, dynamic> json) {
    return Payment(
      id: json['id']?.toString() ??
          json['paymentId']?.toString() ??
          json['transactionId']?.toString() ??
          json['transaction_id']?.toString() ??
          '',
      bookingId: json['bookingId']?.toString() ??
          json['booking_id']?.toString() ??
          '',
      restaurantId: json['restaurantId']?.toString() ??
          json['restaurant_id']?.toString() ??
          json['partnerId']?.toString() ??
          json['partner_id']?.toString() ??
          '',
      restaurantName: json['restaurantName'] as String?,
      amount: _asInt(
            json['amount'] ?? json['grossAmount'] ?? json['gross_amount'],
          ) ??
          0,
      method: json['method'] as String? ?? 'UPI',
      utr: json['utr']?.toString() ??
          json['upiRefNumber']?.toString() ??
          json['upi_ref_number']?.toString() ??
          '',
      screenshotUrl: json['screenshotUrl'] as String?,
      status: (json['status'] as String? ??
              json['settlementStatus'] as String? ??
              json['settlement_status'] as String? ??
              'pending')
          .toLowerCase(),
      recordedAt: json['recordedAt'] as String? ??
          json['createdAt'] as String? ??
          '',
      confirmedAt: json['confirmedAt'] as String?,
      receiptNumber: json['receiptNumber']?.toString(),
    );
  }

  Map<String, dynamic> toJson() {
    return <String, dynamic>{
      'id': id,
      'bookingId': bookingId,
      'restaurantId': restaurantId,
      'restaurantName': restaurantName,
      'amount': amount,
      'method': method,
      'utr': utr,
      'screenshotUrl': screenshotUrl,
      'status': status,
      'recordedAt': recordedAt,
      'confirmedAt': confirmedAt,
      'receiptNumber': receiptNumber,
    };
  }

  final String id;
  final String bookingId;
  final String restaurantId;

  /// Display name from the payment payload; null when the payload
  /// carries only the restaurant id.
  final String? restaurantName;

  /// Whole rupees, like `bookedPrice` on a booking.
  final int amount;

  /// Always "UPI" at launch — QR-direct only, no gateway, no cards.
  final String method;

  /// 12-digit UPI reference number, digits only.
  final String utr;
  final String? screenshotUrl;

  /// One of `pending` / `confirmed` / `disputed` / `refunded`
  /// (Section 11). Stored lower-case; the Gemini spec's PENDING /
  /// CONFIRMED / RECONCILED spellings are lower-cased on parse.
  final String status;

  /// ISO timestamp of when the customer recorded the payment.
  final String recordedAt;
  final String? confirmedAt;
  final String? receiptNumber;

  bool get isConfirmed => status == 'confirmed';
  bool get isPending => status == 'pending';
  bool get isDisputed => status == 'disputed';

  String get amountLabel => '₹$amount';

  String get statusLabel {
    switch (status) {
      case 'pending':
        return 'Pending — restaurant to confirm';
      case 'confirmed':
        return 'Confirmed';
      case 'disputed':
        return 'Disputed';
      case 'refunded':
        return 'Refunded';
      default:
        return status;
    }
  }

  String get restaurantLabel =>
      restaurantName != null && restaurantName!.isNotEmpty
          ? restaurantName!
          : 'Restaurant';

  /// "2026-12-05T19:32:00.000Z" -> "5 Dec 2026, 7:32 PM". Returns the
  /// raw value when it does not parse.
  String get recordedLabel => formatDateTimeLabel(recordedAt);

  String get confirmedLabel =>
      confirmedAt == null ? '' : formatDateTimeLabel(confirmedAt!);
}

/// "2026-12-05T19:32:00.000Z" -> "5 Dec 2026, 7:32 PM". Shared by the
/// payment and call models. Returns the input unchanged if unparseable.
String formatDateTimeLabel(String value) {
  final parsed = DateTime.tryParse(value);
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
  final local = parsed.toLocal();
  final hour = local.hour;
  final suffix = hour >= 12 ? 'PM' : 'AM';
  final hour12 = hour % 12 == 0 ? 12 : hour % 12;
  return '${local.day} ${months[local.month - 1]} ${local.year}, '
      '$hour12:${local.minute.toString().padLeft(2, '0')} $suffix';
}

/// Totals for one booking's payments (GET /bookings/:id/payments).
///
/// `billAmount` is the restaurant's bill total when the backend knows
/// it — the paper bill on the table is the real bill, and the backend
/// may not know it, so it is nullable. `remaining` is only set when
/// the bill is known: bill minus confirmed payments. The restaurant
/// confirms receipt when confirmed payments reach the bill amount.
class PaymentSummary {
  const PaymentSummary({
    this.billAmount,
    required this.totalRecorded,
    required this.totalConfirmed,
    required this.totalPending,
    required this.totalDisputed,
    this.remaining,
  });

  /// Parses the `summary` object of GET /bookings/:id/payments.
  /// Accepts both `totalRecorded` and `recorded` style keys.
  factory PaymentSummary.fromJson(Map<String, dynamic> json) {
    final bill = _asInt(json['billAmount'] ?? json['grossAmount']);
    final recorded =
        _asInt(json['totalRecorded'] ?? json['recorded']) ?? 0;
    final confirmed =
        _asInt(json['totalConfirmed'] ?? json['confirmed']) ?? 0;
    final pending = _asInt(json['totalPending'] ?? json['pending']) ?? 0;
    final disputed =
        _asInt(json['totalDisputed'] ?? json['disputed']) ?? 0;
    final remaining = _asInt(json['remaining']) ??
        (bill != null ? bill - confirmed : null);
    return PaymentSummary(
      billAmount: bill,
      totalRecorded: recorded,
      totalConfirmed: confirmed,
      totalPending: pending,
      totalDisputed: disputed,
      remaining: remaining,
    );
  }

  /// Computes the totals from the payment rows themselves — used when
  /// the backend returns a bare list with no `summary` object.
  factory PaymentSummary.fromItems(
    List<Payment> items, {
    int? billAmount,
  }) {
    var recorded = 0;
    var confirmed = 0;
    var pending = 0;
    var disputed = 0;
    for (final payment in items) {
      recorded += payment.amount;
      switch (payment.status) {
        case 'confirmed':
          confirmed += payment.amount;
        case 'pending':
          pending += payment.amount;
        case 'disputed':
          disputed += payment.amount;
      }
    }
    return PaymentSummary(
      billAmount: billAmount,
      totalRecorded: recorded,
      totalConfirmed: confirmed,
      totalPending: pending,
      totalDisputed: disputed,
      remaining: billAmount != null ? billAmount - confirmed : null,
    );
  }

  final int? billAmount;
  final int totalRecorded;
  final int totalConfirmed;
  final int totalPending;
  final int totalDisputed;
  final int? remaining;

  bool get billKnown => billAmount != null;

  /// True when confirmed payments cover the bill (when the bill is
  /// known). This is the restaurant's rule from Section 4: "the
  /// restaurant confirms receipt when the sum of confirmed payments
  /// is at least the bill amount".
  bool get isFullyPaid =>
      billAmount != null && totalConfirmed >= billAmount!;
}

/// One page of GET /bookings/:id/payments: the rows plus the totals.
class BookingPayments {
  const BookingPayments({required this.payments, required this.summary});

  final List<Payment> payments;
  final PaymentSummary summary;
}

/// Body for POST /bookings/:id/payments. Only the fields the customer
/// actually fills in are sent. `screenshotUrl` is NOT sent by the app
/// yet — there is no upload endpoint (see `IPaidScreen`); the field
/// stays here so the request shape matches the contract when the
/// upload endpoint lands.
class CreatePaymentRequest {
  const CreatePaymentRequest({
    required this.amount,
    required this.utr,
    this.screenshotUrl,
  });

  /// Whole rupees, must be > 0.
  final int amount;

  /// 12 digits, digits only.
  final String utr;
  final String? screenshotUrl;

  Map<String, dynamic> toJson() {
    return <String, dynamic>{
      'amount': amount,
      'utr': utr,
      'screenshotUrl': screenshotUrl,
    };
  }
}

/// Amount field validator for the "I paid" form. Returns the error
/// text, or null when the value is a whole-rupee amount above zero.
String? validatePaymentAmount(String? value) {
  if (value == null || value.trim().isEmpty) {
    return 'Enter the amount you paid';
  }
  final amount = int.tryParse(value.trim());
  if (amount == null) return 'Enter the amount in whole rupees';
  if (amount <= 0) return 'Amount must be more than ₹0';
  return null;
}

/// UTR field validator for the "I paid" form. The UTR is the 12-digit
/// UPI reference number from the customer's UPI app — digits only.
String? validateUtr(String? value) {
  if (value == null || value.trim().isEmpty) {
    return 'Enter the 12-digit UTR from your UPI app';
  }
  final utr = value.trim();
  if (utr.length != 12) {
    return 'UTR is 12 digits long';
  }
  if (int.tryParse(utr) == null) {
    return 'UTR is digits only';
  }
  return null;
}

int? _asInt(Object? value) {
  if (value is int) return value;
  if (value is num) return value.toInt();
  if (value is String) return int.tryParse(value);
  return null;
}
