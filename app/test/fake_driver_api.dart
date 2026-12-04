import 'package:spg_hospitality/models/driver_guide_model.dart';
import 'package:spg_hospitality/services/api_service.dart';
import 'package:spg_hospitality/services/driver_api.dart';

/// In-memory fake of [DriverApi] for widget tests — no HTTP.
/// Seeds one driver and one guide, one upcoming trip and one
/// completed trip (dates are relative to today so Upcoming / Past
/// split works whenever the test runs). No phone is ever stored —
/// the model has no phone field, matching the blueprint rule.
class FakeDriverApi implements DriverApi {
  FakeDriverApi({
    List<DriverGuide>? drivers,
    List<DriverGuide>? guides,
    List<DriverGuideBooking>? trips,
    List<CommissionRow>? commissions,
    List<RemittanceRow>? remittances,
  })  : drivers = drivers ?? _seedDrivers(),
        guides = guides ?? _seedGuides(),
        trips = trips ?? _seedTrips(),
        commissions = commissions ?? _seedCommissions(),
        remittances = remittances ?? _seedRemittances();

  static String _dateKey(DateTime date) {
    final month = date.month.toString().padLeft(2, '0');
    final day = date.day.toString().padLeft(2, '0');
    return '${date.year}-$month-$day';
  }

  static List<DriverGuide> _seedDrivers() {
    return const <DriverGuide>[
      DriverGuide(
        id: 'd-1',
        type: 'driver',
        name: 'Ravi Kumar',
        rating: 4.8,
        tripsCompleted: 42,
        vehicleMake: 'Maruti',
        vehicleModel: 'Swift Dzire',
        vehicleNumber: 'DL1A 1234',
        areas: <String>['Connaught Place', 'Karol Bagh'],
        rate: 800,
        idVerified: true,
        backgroundCheck: 'yes',
        upiId: 'ravi@okhdfc',
      ),
      DriverGuide(
        id: 'd-2',
        type: 'driver',
        name: 'Amit Singh',
        rating: 4.2,
        tripsCompleted: 15,
        vehicleMake: 'Hyundai',
        vehicleModel: 'i20',
        areas: <String>['South Delhi'],
        rate: 600,
        idVerified: true,
        backgroundCheck: 'pending',
      ),
    ];
  }

  static List<DriverGuide> _seedGuides() {
    return const <DriverGuide>[
      DriverGuide(
        id: 'g-1',
        type: 'guide',
        name: 'Meera Sharma',
        rating: 4.9,
        tripsCompleted: 87,
        languages: <String>['English', 'Hindi'],
        areas: <String>['Old Delhi', 'Red Fort'],
        themes: <String>['Heritage walk', 'Food walk'],
        rate: 1500,
        idVerified: true,
        backgroundCheck: 'yes',
      ),
    ];
  }

  static List<DriverGuideBooking> _seedTrips() {
    final now = DateTime.now();
    return <DriverGuideBooking>[
      DriverGuideBooking(
        id: 't-upcoming',
        type: 'driver',
        driverId: 'd-1',
        date: _dateKey(now.add(const Duration(days: 2))),
        timeSlot: '10:00',
        pickupPoint: 'Hotel lobby',
        dropPoint: 'Connaught Place',
        price: 800,
        status: 'assigned',
        driverName: 'Ravi Kumar',
        guestName: 'Asha Mehta',
        guestPhone: '9811000000',
      ),
      DriverGuideBooking(
        id: 't-past',
        type: 'guide',
        guideId: 'g-1',
        date: _dateKey(now.subtract(const Duration(days: 3))),
        timeSlot: '09:00',
        area: 'Old Delhi',
        durationMinutes: 180,
        price: 1500,
        status: 'completed',
        guideName: 'Meera Sharma',
        guestName: 'Asha Mehta',
        guestPhone: '9811000000',
      ),
      DriverGuideBooking(
        id: 't-live',
        type: 'driver',
        driverId: 'd-1',
        date: _dateKey(now),
        timeSlot: '10:00',
        pickupPoint: 'Hotel lobby',
        dropPoint: 'India Gate',
        price: 800,
        status: 'en_route',
        driverName: 'Ravi Kumar',
        guestName: 'Asha Mehta',
        guestPhone: '9811000000',
      ),
    ];
  }

  static List<CommissionRow> _seedCommissions() {
    return const <CommissionRow>[
      CommissionRow(
        id: 'c-1',
        tripId: 't-past',
        fee: 1500,
        commissionRate: 10,
        commissionDue: 150,
        status: 'due',
      ),
      CommissionRow(
        id: 'c-2',
        tripId: 't-older',
        fee: 800,
        commissionRate: 10,
        commissionDue: 80,
        status: 'received',
      ),
    ];
  }

  static List<RemittanceRow> _seedRemittances() {
    return const <RemittanceRow>[
      RemittanceRow(
        id: 'r-1',
        commissionId: 'c-2',
        amount: 80,
        bankRef: 'UPI/123456789',
        status: 'received',
        remittedAt: '2026-11-28',
      ),
    ];
  }

  List<DriverGuide> drivers;
  List<DriverGuide> guides;
  List<DriverGuideBooking> trips;
  List<CommissionRow> commissions;
  List<RemittanceRow> remittances;

  /// Last book-for-guest request the flow sent, for assertions.
  CreateDriverGuideBookingRequest? lastBookingRequest;

  /// Last SOS trip id, for assertions.
  String? lastSosTripId;

  /// Last rating the flow sent, for assertions.
  Map<String, Object?>? lastRating;

  /// Last remittance the flow sent, for assertions.
  Map<String, Object?>? lastRemittance;

  /// When set, the next call of that kind throws this message.
  String? throwOnDrivers;
  String? throwOnTrips;
  String? throwOnCommissions;
  String? throwOnLocation;
  String? throwOnSos;
  String? throwOnRate;
  String? throwOnRemittance;

  /// Latest point the fake returns for live trips.
  LiveLocationPoint? locationPoint = const LiveLocationPoint(
    latitude: 28.6129,
    longitude: 77.2295,
    updatedAt: '2026-12-04T10:00:00Z',
    sharingConsent: true,
  );

  @override
  Future<List<DriverGuide>> getDrivers({int page = 1, int limit = 20}) async {
    if (throwOnDrivers != null) throw ApiException(throwOnDrivers!);
    return List<DriverGuide>.from(drivers);
  }

  @override
  Future<List<DriverGuide>> getGuides({int page = 1, int limit = 20}) async {
    if (throwOnDrivers != null) throw ApiException(throwOnDrivers!);
    return List<DriverGuide>.from(guides);
  }

  @override
  Future<DriverGuide> getDriverGuide(String type, String id) async {
    final all = <DriverGuide>[...drivers, ...guides];
    return all.firstWhere(
      (person) => person.id == id,
      orElse: () => throw const ApiException('Could not load this profile.'),
    );
  }

  @override
  Future<DriverGuideBooking> createDriverGuideBooking(
    CreateDriverGuideBookingRequest request,
  ) async {
    lastBookingRequest = request;
    final person = request.type == 'guide'
        ? guides.firstWhere((item) => item.id == request.guideId)
        : drivers.firstWhere((item) => item.id == request.driverId);
    final booking = DriverGuideBooking(
      id: 't-new',
      type: request.type,
      driverId: request.driverId,
      guideId: request.guideId,
      date: request.date,
      timeSlot: request.timeSlot,
      pickupPoint: request.pickupPoint,
      dropPoint: request.dropPoint,
      area: request.area,
      durationMinutes: request.durationMinutes,
      price: person.rate,
      status: 'pending',
      driverName: request.type == 'driver' ? person.name : null,
      guideName: request.type == 'guide' ? person.name : null,
      guestName: request.guestName,
      guestPhone: request.guestPhone,
    );
    trips = <DriverGuideBooking>[booking, ...trips];
    return booking;
  }

  @override
  Future<List<DriverGuideBooking>> getMyTrips() async {
    if (throwOnTrips != null) throw ApiException(throwOnTrips!);
    return List<DriverGuideBooking>.from(trips);
  }

  @override
  Future<DriverGuideBooking> getTrip(String id) async {
    return trips.firstWhere(
      (trip) => trip.id == id,
      orElse: () => throw const ApiException('Could not load this trip.'),
    );
  }

  @override
  Future<DriverGuideBooking> cancelTrip(String id) async {
    final index = trips.indexWhere((trip) => trip.id == id);
    if (index == -1) {
      throw const ApiException('That trip could not be found.');
    }
    final updated = trips[index].copyWith(status: 'cancelled');
    trips[index] = updated;
    return updated;
  }

  @override
  Future<LiveLocationPoint?> getTripLocation(String id) async {
    if (throwOnLocation != null) throw ApiException(throwOnLocation!);
    return locationPoint;
  }

  @override
  Future<SosAlert> sendSos(String id) async {
    lastSosTripId = id;
    if (throwOnSos != null) throw ApiException(throwOnSos!);
    return SosAlert(id: 'sos-1', bookingId: id, status: 'sent');
  }

  @override
  Future<void> rateTrip(
    String id, {
    required int rating,
    String? text,
  }) async {
    lastRating = <String, Object?>{'id': id, 'rating': rating, 'text': text};
    if (throwOnRate != null) throw ApiException(throwOnRate!);
  }

  @override
  Future<List<CommissionRow>> getMyCommissions() async {
    if (throwOnCommissions != null) {
      throw ApiException(throwOnCommissions!);
    }
    return List<CommissionRow>.from(commissions);
  }

  @override
  Future<List<RemittanceRow>> getMyRemittances() async {
    if (throwOnCommissions != null) {
      throw ApiException(throwOnCommissions!);
    }
    return List<RemittanceRow>.from(remittances);
  }

  @override
  Future<RemittanceRow> submitRemittance({
    required String commissionId,
    required int amount,
    required String bankRef,
  }) async {
    lastRemittance = <String, Object?>{
      'commissionId': commissionId,
      'amount': amount,
      'bankRef': bankRef,
    };
    if (throwOnRemittance != null) {
      throw ApiException(throwOnRemittance!);
    }
    final row = RemittanceRow(
      id: 'r-new',
      commissionId: commissionId,
      amount: amount,
      bankRef: bankRef,
      status: 'due',
    );
    remittances = <RemittanceRow>[row, ...remittances];
    return row;
  }
}
