import 'package:spg_hospitality/models/booking_model.dart';
import 'package:spg_hospitality/services/api_service.dart';
import 'package:spg_hospitality/services/booking_api.dart';

/// In-memory fake of [BookingApi] for widget tests — no HTTP.
/// Records the last create request so tests can assert what the flow
/// sent, and seeds one upcoming FIT booking, one upcoming GROUP booking
/// awaiting approval, and one past completed booking (dates are relative
/// to today so Upcoming / Past split works whenever the test runs).
class FakeBookingApi implements BookingApi {
  FakeBookingApi({List<Booking>? bookings, List<TimeSlotAvailability>? slots})
    : bookings = bookings ?? _seedBookings(),
      slots = slots ?? _defaultSlots();

  static String _dateKey(DateTime date) {
    final month = date.month.toString().padLeft(2, '0');
    final day = date.day.toString().padLeft(2, '0');
    return '${date.year}-$month-$day';
  }

  static List<Booking> _seedBookings() {
    final now = DateTime.now();
    return <Booking>[
      Booking(
        id: 'b-fit-1',
        restaurantId: 'r-moets',
        restaurantName: 'Moets Since 1965',
        date: _dateKey(now.add(const Duration(days: 2))),
        timeSlot: '20:00',
        partySize: 2,
        areaPreference: 'indoor',
        specialRequests: 'Window seat',
        status: 'confirmed',
        bookingChannel: 'direct',
        bookingType: 'FIT',
        bookedPrice: 2000,
        cancellationRule: 'Free until 2 hours before your booking time.',
      ),
      Booking(
        id: 'b-group-1',
        restaurantId: 'r-dramz',
        restaurantName: 'Dramz Delhi',
        date: _dateKey(now.add(const Duration(days: 5))),
        timeSlot: '19:00',
        partySize: 12,
        status: 'pending',
        bookingChannel: 'company',
        bookingType: 'GROUP',
        groupContactPerson: 'Asha Mehta',
        groupSize: 12,
        groupRate: 1500,
        depositAmount: 5000,
        depositStatus: 'pending',
        approvalNeeded: true,
        companyId: 'c-1',
        guestName: 'Asha Mehta',
        guestPhone: '9811000000',
        cancellationRule: 'Free until 24 hours before your booking time.',
      ),
      Booking(
        id: 'b-past-1',
        restaurantId: 'r-brewtally',
        restaurantName: 'Brewtally Honest Brewery',
        date: _dateKey(now.subtract(const Duration(days: 3))),
        timeSlot: '13:00',
        partySize: 4,
        status: 'completed',
        bookingChannel: 'direct',
        bookingType: 'FIT',
      ),
    ];
  }

  static List<TimeSlotAvailability> _defaultSlots() {
    return const <TimeSlotAvailability>[
      TimeSlotAvailability(timeSlot: '12:00', available: true),
      TimeSlotAvailability(timeSlot: '13:00', available: true),
      TimeSlotAvailability(timeSlot: '19:00', available: false),
      TimeSlotAvailability(timeSlot: '20:00', available: true),
      TimeSlotAvailability(timeSlot: '21:00', available: true),
    ];
  }

  List<Booking> bookings;
  List<TimeSlotAvailability> slots;

  /// Last create request the flow sent, for assertions.
  CreateBookingRequest? lastRequest;

  /// Last availability query the flow sent, for assertions.
  Map<String, String> lastAvailabilityQuery = <String, String>{};

  /// When set, the next call of that kind throws this message.
  String? throwOnAvailability;
  String? throwOnMyBookings;
  String? throwOnCreate;
  String? throwOnCancel;

  @override
  Future<Booking> createBooking(CreateBookingRequest request) async {
    lastRequest = request;
    if (throwOnCreate != null) {
      throw ApiException(throwOnCreate!);
    }
    final slot = slots
        .where((item) => item.timeSlot == request.timeSlot)
        .firstOrNull;
    if (slot != null && !slot.available) {
      throw const ApiException(
        'That time just got booked. Pick another time.',
      );
    }
    final isGroup = request.bookingType == 'GROUP';
    final booking = Booking(
      id: 'b-new',
      restaurantId: request.restaurantId,
      restaurantName: 'Moets Since 1965',
      date: request.date,
      timeSlot: request.timeSlot,
      partySize: request.partySize,
      areaPreference: request.areaPreference,
      specialRequests: request.specialRequests,
      status: isGroup ? 'pending' : 'confirmed',
      bookingChannel: request.bookingChannel,
      bookingType: request.bookingType,
      groupContactPerson: request.groupContactPerson,
      groupSize: request.groupSize,
      approvalNeeded: isGroup,
      guestName: request.guestName,
      guestPhone: request.guestPhone,
      cancellationRule: 'Free until 2 hours before your booking time.',
    );
    bookings = <Booking>[booking, ...bookings];
    return booking;
  }

  @override
  Future<List<TimeSlotAvailability>> getAvailability({
    required String restaurantId,
    required String date,
  }) async {
    lastAvailabilityQuery = <String, String>{
      'restaurantId': restaurantId,
      'date': date,
    };
    if (throwOnAvailability != null) {
      throw ApiException(throwOnAvailability!);
    }
    return List<TimeSlotAvailability>.from(slots);
  }

  @override
  Future<List<Booking>> getMyBookings() async {
    if (throwOnMyBookings != null) {
      throw ApiException(throwOnMyBookings!);
    }
    return List<Booking>.from(bookings);
  }

  @override
  Future<Booking> cancelBooking(String id) async {
    if (throwOnCancel != null) {
      throw ApiException(throwOnCancel!);
    }
    final index = bookings.indexWhere((item) => item.id == id);
    if (index == -1) {
      throw const ApiException('That booking could not be found.');
    }
    final updated = bookings[index].copyWith(status: 'cancelled');
    bookings[index] = updated;
    return updated;
  }
}
