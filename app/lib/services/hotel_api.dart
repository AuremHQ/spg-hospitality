import '../models/hotel_model.dart';
import '../models/payment_model.dart';

/// One page of the GET /hotels list.
class HotelPage {
  const HotelPage({
    required this.items,
    required this.page,
    required this.limit,
    required this.total,
  });

  final List<Hotel> items;
  final int page;
  final int limit;
  final int total;

  bool get hasMore => (page - 1) * limit + items.length < total;
}

/// Hotel search + booking calls (Phase 5 API contract, blueprint
/// Sections 8 and 11, Section 19.11). Implemented by [ApiService] —
/// screens depend on this abstraction so widget tests can inject a
/// fake instead of doing real HTTP.
///
/// Endpoints live under the same `/api/v1` prefix as Phases 1–4 and
/// use the same `{success, data}` envelope (Phase 0
/// TransformInterceptor). List endpoints return
/// `data.{items, meta}`; detail endpoints return the object in
/// `data` directly — the same split as the Phase 1 restaurant list
/// vs detail. A bare list is also accepted on list endpoints, the
/// same fallback Phase 1 uses.
///
/// Wire shapes (assumptions for the Lane 1 backend — the hotel
/// module does not exist in the base yet; the merge must check these
/// field-by-field against the real endpoints):
/// - GET /hotels?city=&checkIn=&checkOut=&guests=&page=&limit= —
///   only `approved` hotels with rooms free on the searched dates.
///   `checkIn` / `checkOut` are "yyyy-MM-dd". Each item is a [Hotel]
///   plus `priceFrom` (lowest room price per night for the dates).
/// - GET /hotels/:id — the hotel plus `rooms` and `availability`
///   (per-date [RoomAvailability] rows for the searched dates, or
///   for the next 30 days when no dates were searched).
/// - GET /hotels/:hotelId/rooms/:roomId/price?checkIn=&checkOut=&rooms=
///   — a [HotelPriceQuote]: nights, ratePerNight, rooms, roomTotal,
///   taxes, totalPrice. The backend computes taxes; the app never
///   applies a tax rate of its own.
/// - POST /hotel-bookings — creates a hotel booking. A 409 means the
///   rooms were just taken: "Those rooms just got booked. Pick other
///   dates or another room."
/// - GET /hotel-bookings/me — the signed-in customer's hotel
///   bookings, newest first.
/// - POST /hotel-bookings/:id/cancel — cancels an upcoming hotel
///   booking per the hotel's policy. Returns the updated booking.
/// - POST /hotel-bookings/:id/payments { amount, utr,
///   screenshotUrl? } — records one QR-direct payment share on a
///   hotel booking (Option A, blueprint Section 8: the customer pays
///   the hotel's own QR at check-in/check-out; the app only records
///   it). Same body and [Payment] response as POST
///   /bookings/:id/payments.
abstract class HotelApi {
  /// GET /hotels — only `approved` hotels with rooms free on the
  /// searched dates are listed.
  Future<HotelPage> getHotels({
    String? city,
    String? checkIn,
    String? checkOut,
    int? guests,
    int page,
    int limit,
  });

  /// GET /hotels/:id — hotel + rooms + availability. Pass the searched
  /// dates so the backend includes per-date availability rows (without
  /// them the detail carries no availability at all).
  Future<HotelDetail> getHotel(
    String id, {
    String? checkIn,
    String? checkOut,
  });

  /// GET /hotels/:hotelId/rooms/:roomId/price — the exact price for
  /// a stay (nights × rate + taxes = total), computed by the backend.
  Future<HotelPriceQuote> getRoomPrice({
    required String hotelId,
    required String roomId,
    required String checkIn,
    required String checkOut,
    int rooms,
  });

  /// POST /hotel-bookings — creates a hotel booking. Returns the
  /// created booking (with its booking ID).
  Future<HotelBooking> createHotelBooking(CreateHotelBookingRequest request);

  /// GET /hotel-bookings/me — the signed-in customer's hotel
  /// bookings, newest first.
  Future<List<HotelBooking>> getMyHotelBookings();

  /// POST /hotel-bookings/:id/cancel — cancels an upcoming hotel
  /// booking. Returns the updated booking.
  Future<HotelBooking> cancelHotelBooking(String id);

  /// POST /hotel-bookings/:id/payments — records one QR-direct
  /// payment share on a hotel booking. Same body as the restaurant
  /// I-paid flow.
  Future<Payment> recordHotelPayment(
    String hotelBookingId,
    CreatePaymentRequest request,
  );
}

/// Body for POST /hotel-bookings. Only the fields the customer
/// actually fills in are sent; the backend derives the rest (status,
/// totalPrice snapshot, paymentRoute).
class CreateHotelBookingRequest {
  const CreateHotelBookingRequest({
    required this.hotelId,
    required this.roomId,
    required this.checkIn,
    required this.checkOut,
    required this.guests,
    required this.rooms,
  });

  final String hotelId;
  final String roomId;

  /// "yyyy-MM-dd".
  final String checkIn;

  /// "yyyy-MM-dd".
  final String checkOut;
  final int guests;
  final int rooms;

  Map<String, dynamic> toJson() {
    return <String, dynamic>{
      'hotelId': hotelId,
      'roomId': roomId,
      'checkIn': checkIn,
      'checkOut': checkOut,
      'guests': guests,
      'rooms': rooms,
    };
  }
}
