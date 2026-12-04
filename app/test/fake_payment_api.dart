import 'package:spg_hospitality/models/payment_model.dart';
import 'package:spg_hospitality/services/api_service.dart';
import 'package:spg_hospitality/services/payment_api.dart';

/// In-memory fake of [PaymentApi] for widget tests — no HTTP.
/// Seeds one booking (b-fit-1) with two payments: ₹800 pending and
/// ₹1200 confirmed against a ₹2500 bill, so the totals are Recorded
/// ₹2000 / Confirmed ₹1200 / Still to pay ₹1300.
class FakePaymentApi implements PaymentApi {
  FakePaymentApi({List<Payment>? payments, Map<String, int>? bills})
    : payments = payments ?? _seedPayments(),
      bills = bills ?? const <String, int>{'b-fit-1': 2500};

  static List<Payment> _seedPayments() {
    return const <Payment>[
      Payment(
        id: 'p-1',
        bookingId: 'b-fit-1',
        restaurantId: 'r-moets',
        restaurantName: 'Moets Since 1965',
        amount: 800,
        utr: '111122223333',
        status: 'pending',
        recordedAt: '2026-12-06T14:32:00.000Z',
      ),
      Payment(
        id: 'p-2',
        bookingId: 'b-fit-1',
        restaurantId: 'r-moets',
        restaurantName: 'Moets Since 1965',
        amount: 1200,
        utr: '444455556666',
        status: 'confirmed',
        recordedAt: '2026-12-06T14:35:00.000Z',
        confirmedAt: '2026-12-06T14:40:00.000Z',
      ),
    ];
  }

  List<Payment> payments;
  Map<String, int> bills;

  /// Last create request the screen sent, for assertions.
  CreatePaymentRequest? lastRequest;
  String? lastBookingId;

  /// When set, the next call of that kind throws this message.
  String? throwOnCreate;
  String? throwOnList;
  String? throwOnGet;

  @override
  Future<Payment> createPayment(
    String bookingId,
    CreatePaymentRequest request,
  ) async {
    lastRequest = request;
    lastBookingId = bookingId;
    if (throwOnCreate != null) {
      throw ApiException(throwOnCreate!);
    }
    final payment = Payment(
      id: 'p-new-${payments.length + 1}',
      bookingId: bookingId,
      restaurantId: 'r-moets',
      restaurantName: 'Moets Since 1965',
      amount: request.amount,
      utr: request.utr,
      screenshotUrl: request.screenshotUrl,
      status: 'pending',
      recordedAt: DateTime.now().toUtc().toIso8601String(),
    );
    payments = <Payment>[...payments, payment];
    return payment;
  }

  @override
  Future<BookingPayments> getBookingPayments(String bookingId) async {
    if (throwOnList != null) {
      throw ApiException(throwOnList!);
    }
    final rows = payments
        .where((item) => item.bookingId == bookingId)
        .toList();
    return BookingPayments(
      payments: rows,
      summary: PaymentSummary.fromItems(
        rows,
        billAmount: bills[bookingId],
      ),
    );
  }

  @override
  Future<Payment> getPayment(String id) async {
    if (throwOnGet != null) {
      throw ApiException(throwOnGet!);
    }
    final payment = payments.where((item) => item.id == id).firstOrNull;
    if (payment == null) {
      throw const ApiException('That payment could not be found.');
    }
    return payment;
  }
}
