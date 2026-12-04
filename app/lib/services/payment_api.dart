import '../models/payment_model.dart';

/// QR-direct payment calls (Phase 3 API contract, blueprint Sections 6
/// and 11). Implemented by [ApiService] — screens depend on this
/// abstraction so widget tests can inject a fake instead of doing real
/// HTTP.
///
/// Endpoints live under the same `/api/v1` prefix as Phases 1–2 and use
/// the same `{success, data}` envelope (Phase 0 TransformInterceptor).
/// List endpoints return `data.{items, summary}`; detail endpoints
/// return `data` directly — the same split as the Phase 1 restaurant
/// list vs detail.
abstract class PaymentApi {
  /// POST /bookings/:id/payments { amount, utr, screenshotUrl? } —
  /// records one payment share on a booking. A bill split is N
  /// separate calls, one per share. Returns the created payment.
  Future<Payment> createPayment(
    String bookingId,
    CreatePaymentRequest request,
  );

  /// GET /bookings/:id/payments — the booking's payments plus the
  /// totals (recorded vs confirmed vs remaining against the bill).
  Future<BookingPayments> getBookingPayments(String bookingId);

  /// GET /payments/:id — one payment, the receipt data.
  Future<Payment> getPayment(String id);
}
