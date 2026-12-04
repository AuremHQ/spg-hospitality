import '../models/booking_model.dart';

/// Table-booking calls (Phase 2 API contract, blueprint Sections 4 and
/// 11). Implemented by [ApiService] — screens depend on this abstraction
/// so widget tests can inject a fake instead of doing real HTTP.
///
/// Endpoints live under the same `/api/v1` prefix as Phase 1 and use the
/// same `{success, data}` envelope (Phase 0 TransformInterceptor).
abstract class BookingApi {
  /// POST /bookings — creates a GROUP or FIT booking. Returns the
  /// created booking. A 409 means the slot was just taken:
  /// "That time just got booked. Pick another time."
  Future<Booking> createBooking(CreateBookingRequest request);

  /// GET /bookings/availability?restaurantId=&date= — slots for one
  /// restaurant on one date ("yyyy-MM-dd"). Unavailable slots are the
  /// ones that just got booked.
  Future<List<TimeSlotAvailability>> getAvailability({
    required String restaurantId,
    required String date,
  });

  /// GET /bookings/me — the signed-in customer's bookings, newest first.
  Future<List<Booking>> getMyBookings();

  /// POST /bookings/:id/cancel — cancels an upcoming booking. Returns
  /// the updated booking.
  Future<Booking> cancelBooking(String id);
}

/// Body for POST /bookings. Only the fields the customer actually fills
/// in are sent; the backend derives the rest (source = "app", status,
/// booked_price snapshot).
class CreateBookingRequest {
  const CreateBookingRequest({
    required this.restaurantId,
    required this.date,
    required this.timeSlot,
    required this.partySize,
    required this.bookingChannel,
    required this.bookingType,
    this.areaPreference,
    this.specialRequests,
    this.menuMode,
    this.groupContactPerson,
    this.groupSize,
    this.guestName,
    this.guestPhone,
    this.driverId,
    this.guideId,
    this.companyId,
  });

  final String restaurantId;

  /// "yyyy-MM-dd".
  final String date;

  /// "HH:mm".
  final String timeSlot;
  final int partySize;
  final String bookingChannel;
  final String bookingType;
  final String? areaPreference;
  final String? specialRequests;

  /// FIT only: "fixed_price" or "a_la_carte" (Section 19 item 5).
  final String? menuMode;

  /// GROUP only.
  final String? groupContactPerson;
  final int? groupSize;

  /// Guest name + phone for channels with_driver / with_guide / company.
  final String? guestName;
  final String? guestPhone;
  final String? driverId;
  final String? guideId;
  final String? companyId;

  Map<String, dynamic> toJson() {
    return <String, dynamic>{
      'restaurantId': restaurantId,
      'date': date,
      'timeSlot': timeSlot,
      'partySize': partySize,
      'bookingChannel': bookingChannel,
      'bookingType': bookingType,
      'areaPreference': areaPreference,
      'specialRequests': specialRequests,
      'menuMode': menuMode,
      'groupContactPerson': groupContactPerson,
      'groupSize': groupSize,
      'guestName': guestName,
      'guestPhone': guestPhone,
      'driverId': driverId,
      'guideId': guideId,
      'companyId': companyId,
    };
  }
}
