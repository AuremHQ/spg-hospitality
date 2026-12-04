import 'package:spg_hospitality/models/hotel_model.dart';
import 'package:spg_hospitality/models/payment_model.dart';
import 'package:spg_hospitality/services/api_service.dart';
import 'package:spg_hospitality/services/hotel_api.dart';

/// In-memory fake of [HotelApi] for widget tests — no HTTP.
/// Seeds two Delhi hotels (one in Connaught Place, one in Karol Bagh)
/// with rooms and 30 days of availability from today, plus one
/// upcoming and one past hotel booking (dates are relative to today).
///
/// The price quote uses a 12% tax rule ONLY inside this fake, so
/// tests can assert the summary maths. Production tax comes from the
/// backend quote — the app never applies a tax rate of its own.
class FakeHotelApi implements HotelApi {
  FakeHotelApi({List<Hotel>? hotels, List<HotelBooking>? bookings})
      : hotels = hotels ?? _seedHotels(),
        bookings = bookings ?? _seedBookings();

  static String _dateKey(DateTime date) {
    final month = date.month.toString().padLeft(2, '0');
    final day = date.day.toString().padLeft(2, '0');
    return '${date.year}-$month-$day';
  }

  static List<Hotel> _seedHotels() {
    return <Hotel>[
      const Hotel(
        id: 'h-cp',
        name: 'The Grand CP',
        address: 'Connaught Place, New Delhi',
        starRating: 4.5,
        checkInTime: '14:00',
        checkOutTime: '11:00',
        amenities: <String>['Wi-Fi', 'Pool', 'Gym', 'Restaurant'],
        policies: <String>['ID required at check-in', 'No pets'],
        cancellationPolicy: 'Free until 2 days before check-in.',
        status: 'approved',
        priceFrom: 3500,
      ),
      const Hotel(
        id: 'h-kb',
        name: 'Karol Bagh Stay',
        address: 'Karol Bagh, New Delhi',
        starRating: 3.0,
        checkInTime: '12:00',
        checkOutTime: '10:00',
        amenities: <String>['Wi-Fi', 'Parking'],
        policies: <String>['ID required at check-in'],
        cancellationPolicy: 'Free until 1 day before check-in.',
        status: 'approved',
        priceFrom: 1800,
      ),
    ];
  }

  static List<Room> _seedRooms(String hotelId) {
    if (hotelId == 'h-cp') {
      return <Room>[
        const Room(
          id: 'r-deluxe',
          hotelId: 'h-cp',
          roomType: 'Deluxe Room',
          sizeSqft: 320,
          bedType: 'King',
          maxGuests: 2,
          pricePerNight: 3500,
        ),
        const Room(
          id: 'r-suite',
          hotelId: 'h-cp',
          roomType: 'Suite',
          sizeSqft: 600,
          bedType: 'King',
          maxGuests: 4,
          pricePerNight: 6500,
        ),
      ];
    }
    return <Room>[
      const Room(
        id: 'r-standard',
        hotelId: 'h-kb',
        roomType: 'Standard Room',
        sizeSqft: 220,
        bedType: 'Queen',
        maxGuests: 2,
        pricePerNight: 1800,
      ),
    ];
  }

  static List<HotelBooking> _seedBookings() {
    final now = DateTime.now();
    return <HotelBooking>[
      HotelBooking(
        id: 'hb-upcoming-1',
        hotelId: 'h-cp',
        hotelName: 'The Grand CP',
        roomId: 'r-deluxe',
        roomTypeLabel: 'Deluxe Room',
        checkIn: _dateKey(now.add(const Duration(days: 3))),
        checkOut: _dateKey(now.add(const Duration(days: 5))),
        guests: 2,
        rooms: 1,
        totalPrice: 7840,
        status: 'confirmed',
        paymentRoute: 'qr_direct',
        cancellationPolicy: 'Free until 2 days before check-in.',
      ),
      HotelBooking(
        id: 'hb-past-1',
        hotelId: 'h-kb',
        hotelName: 'Karol Bagh Stay',
        roomId: 'r-standard',
        roomTypeLabel: 'Standard Room',
        checkIn: _dateKey(now.subtract(const Duration(days: 5))),
        checkOut: _dateKey(now.subtract(const Duration(days: 3))),
        guests: 2,
        rooms: 1,
        totalPrice: 4032,
        status: 'completed',
        paymentRoute: 'qr_direct',
        cancellationPolicy: 'Free until 1 day before check-in.',
      ),
    ];
  }

  List<Hotel> hotels;
  List<HotelBooking> bookings;

  /// Last search query the list screen sent, for assertions.
  Map<String, dynamic> lastSearch = <String, dynamic>{};

  /// Last create request the booking screen sent, for assertions.
  CreateHotelBookingRequest? lastRequest;

  /// Last hotel payment recorded, for assertions.
  CreatePaymentRequest? lastPaymentRequest;
  String? lastPaymentBookingId;

  /// When set, the next call of that kind throws this message.
  String? throwOnSearch;
  String? throwOnDetail;
  String? throwOnPrice;
  String? throwOnCreate;
  String? throwOnMyHotelBookings;
  String? throwOnCancel;
  String? throwOnPayment;

  /// Rooms free per room per date. Defaults to 3 free every day for
  /// 30 days from today; tests can set 0 for a sold-out date.
  final Map<String, int> roomsFreeOverrides = <String, int>{};

  int _roomsFreeFor(String roomId, String date) {
    return roomsFreeOverrides['$roomId@$date'] ?? 3;
  }

  List<RoomAvailability> _availabilityFor(String hotelId) {
    final rows = <RoomAvailability>[];
    final now = DateTime.now();
    for (final room in _seedRooms(hotelId)) {
      for (var offset = 0; offset < 30; offset++) {
        final date = _dateKey(now.add(Duration(days: offset)));
        rows.add(
          RoomAvailability(
            id: 'av-${room.id}-$offset',
            roomId: room.id,
            date: date,
            roomsFree: _roomsFreeFor(room.id, date),
          ),
        );
      }
    }
    return rows;
  }

  @override
  Future<HotelPage> getHotels({
    String? city,
    String? checkIn,
    String? checkOut,
    int? guests,
    int page = 1,
    int limit = 20,
  }) async {
    lastSearch = <String, dynamic>{
      'city': city,
      'checkIn': checkIn,
      'checkOut': checkOut,
      'guests': guests,
      'page': page,
      'limit': limit,
    };
    if (throwOnSearch != null) {
      throw ApiException(throwOnSearch!);
    }
    var items = hotels;
    if (city != null && city.isNotEmpty) {
      final needle = city.toLowerCase();
      items = items
          .where(
            (hotel) =>
                hotel.name.toLowerCase().contains(needle) ||
                hotel.address.toLowerCase().contains(needle),
          )
          .toList();
    }
    return HotelPage(items: items, page: page, limit: limit, total: items.length);
  }

  @override
  Future<HotelDetail> getHotel(
    String id, {
    String? checkIn,
    String? checkOut,
  }) async {
    if (throwOnDetail != null) {
      throw ApiException(throwOnDetail!);
    }
    final hotel = hotels.where((item) => item.id == id).firstOrNull;
    if (hotel == null) {
      throw const ApiException('That hotel could not be found.');
    }
    return HotelDetail(
      hotel: hotel,
      rooms: _seedRooms(id),
      availability: _availabilityFor(id),
    );
  }

  @override
  Future<HotelPriceQuote> getRoomPrice({
    required String hotelId,
    required String roomId,
    required String checkIn,
    required String checkOut,
    int rooms = 1,
  }) async {
    if (throwOnPrice != null) {
      throw ApiException(throwOnPrice!);
    }
    final inDate = DateTime.tryParse(checkIn) ?? DateTime.now();
    final outDate = DateTime.tryParse(checkOut) ??
        DateTime.now().add(const Duration(days: 1));
    final nights = outDate.difference(inDate).inDays;
    final room = _seedRooms(hotelId)
        .where((item) => item.id == roomId)
        .firstOrNull;
    final rate = room?.pricePerNight ?? 0;
    final roomTotal = rate * nights * rooms;
    // Fake-only 12% tax rule, for test maths. Production tax comes
    // from the backend quote.
    final taxes = (roomTotal * 12 / 100).round();
    return HotelPriceQuote(
      nights: nights,
      ratePerNight: rate,
      rooms: rooms,
      roomTotal: roomTotal,
      taxes: taxes,
      totalPrice: roomTotal + taxes,
    );
  }

  @override
  Future<HotelBooking> createHotelBooking(
    CreateHotelBookingRequest request,
  ) async {
    lastRequest = request;
    if (throwOnCreate != null) {
      throw ApiException(throwOnCreate!);
    }
    final quote = await getRoomPrice(
      hotelId: request.hotelId,
      roomId: request.roomId,
      checkIn: request.checkIn,
      checkOut: request.checkOut,
      rooms: request.rooms,
    );
    final hotel = hotels
        .where((item) => item.id == request.hotelId)
        .firstOrNull;
    final room = _seedRooms(request.hotelId)
        .where((item) => item.id == request.roomId)
        .firstOrNull;
    final booking = HotelBooking(
      id: 'hb-new',
      hotelId: request.hotelId,
      hotelName: hotel?.name,
      roomId: request.roomId,
      roomTypeLabel: room?.roomType,
      checkIn: request.checkIn,
      checkOut: request.checkOut,
      guests: request.guests,
      rooms: request.rooms,
      totalPrice: quote.totalPrice,
      status: 'confirmed',
      paymentRoute: 'qr_direct',
      cancellationPolicy: hotel?.cancellationPolicy,
    );
    bookings = <HotelBooking>[booking, ...bookings];
    return booking;
  }

  @override
  Future<List<HotelBooking>> getMyHotelBookings() async {
    if (throwOnMyHotelBookings != null) {
      throw ApiException(throwOnMyHotelBookings!);
    }
    return List<HotelBooking>.from(bookings);
  }

  @override
  Future<HotelBooking> cancelHotelBooking(String id) async {
    if (throwOnCancel != null) {
      throw ApiException(throwOnCancel!);
    }
    final index = bookings.indexWhere((item) => item.id == id);
    if (index < 0) {
      throw const ApiException('That hotel booking could not be found.');
    }
    final cancelled = HotelBooking(
      id: bookings[index].id,
      customerId: bookings[index].customerId,
      hotelId: bookings[index].hotelId,
      hotelName: bookings[index].hotelName,
      roomId: bookings[index].roomId,
      roomTypeLabel: bookings[index].roomTypeLabel,
      checkIn: bookings[index].checkIn,
      checkOut: bookings[index].checkOut,
      guests: bookings[index].guests,
      rooms: bookings[index].rooms,
      totalPrice: bookings[index].totalPrice,
      status: 'cancelled',
      paymentRoute: bookings[index].paymentRoute,
      cancellationPolicy: bookings[index].cancellationPolicy,
    );
    bookings[index] = cancelled;
    return cancelled;
  }

  @override
  Future<Payment> recordHotelPayment(
    String hotelBookingId,
    CreatePaymentRequest request,
  ) async {
    lastPaymentBookingId = hotelBookingId;
    lastPaymentRequest = request;
    if (throwOnPayment != null) {
      throw ApiException(throwOnPayment!);
    }
    return Payment(
      id: 'p-hotel-1',
      bookingId: hotelBookingId,
      restaurantId: '',
      amount: request.amount,
      utr: request.utr,
      status: 'pending',
      recordedAt: DateTime.now().toIso8601String(),
    );
  }
}
