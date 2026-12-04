import '../models/driver_guide_model.dart';

/// Driver/guide calls (Phase 6 API contract, blueprint Sections 7 and
/// 11). Implemented by [ApiService] — screens depend on this
/// abstraction so widget tests can inject a fake instead of doing
/// real HTTP.
///
/// Endpoints live under the same `/api/v1` prefix as Phases 1–5 and
/// use the same `{success, data}` envelope (Phase 0
/// TransformInterceptor). Customer-facing list endpoints return
/// `data: {items, meta}`; a bare array is also accepted.
///
/// The paths below are the verified backend paths (coordinator
/// merge check, Dec 4 2026): `/drivers`, `/guides`, `/trips`,
/// `/commissions`, `/commissions/remittances`. The parsers accept
/// both the `{items, meta}` list shape and a bare array, and both
/// `bankRef` / `bank_ref` key spellings.
abstract class DriverApi {
  /// GET /drivers — available drivers (photo, rating, languages,
  /// vehicle, areas, trips completed). Phone is never returned.
  Future<List<DriverGuide>> getDrivers({int page = 1, int limit = 20});

  /// GET /guides — available guides.
  Future<List<DriverGuide>> getGuides({int page = 1, int limit = 20});

  /// GET /drivers/:id or /guides/:id — one profile.
  Future<DriverGuide> getDriverGuide(String type, String id);

  /// POST /trips — book a driver/guide for a guest. The price is
  /// the driver/guide's fee, shown in full before the customer
  /// confirms; it is paid direct (UPI in-app, or cash). When the
  /// request sends no price, the server derives it from the
  /// profile's rate.
  Future<DriverGuideBooking> createDriverGuideBooking(
    CreateDriverGuideBookingRequest request,
  );

  /// GET /trips — role-scoped: the signed-in customer's trips,
  /// newest first.
  Future<List<DriverGuideBooking>> getMyTrips();

  /// GET /trips/:id — one trip.
  Future<DriverGuideBooking> getTrip(String id);

  /// POST /trips/:id/cancel — cancels an upcoming trip. Returns the
  /// updated trip.
  Future<DriverGuideBooking> cancelTrip(String id);

  /// GET /trips/:id/location — the latest live
  /// location point the driver shared for this trip (consent-gated,
  /// trip only). The app reads it; it never tracks in the background.
  Future<LiveLocationPoint?> getTripLocation(String id);

  /// POST /trips/:id/sos — records an in-trip SOS.
  /// The backend shares the live location with the customer's chosen
  /// emergency contact and with SPG ops. The app builds no separate
  /// alert channel.
  Future<SosAlert> sendSos(String id);

  /// POST /trips/:id/rate {rating, text} — rate the driver/guide
  /// after a completed trip (one rating per trip).
  Future<void> rateTrip(String id, {required int rating, String? text});

  /// GET /commissions — role-scoped: the signed-in driver/guide's
  /// own commission rows (fees kept, commission due / received /
  /// waived).
  Future<List<CommissionRow>> getMyCommissions();

  /// GET /commissions/remittances — the signed-in driver/guide's
  /// remittance history.
  Future<List<RemittanceRow>> getMyRemittances();

  /// POST /commissions/remittances {commissionId, amount, bankRef}
  /// — the driver/guide records a commission payment to SPG
  /// (Model A).
  /// A super admin approves it; the app never decides.
  Future<RemittanceRow> submitRemittance({
    required String commissionId,
    required int amount,
    required String bankRef,
  });
}

/// Body for POST /trips. Only the fields the customer
/// actually fills in are sent; the backend derives the price,
/// commission and status.
class CreateDriverGuideBookingRequest {
  const CreateDriverGuideBookingRequest({
    required this.type,
    this.driverId,
    this.guideId,
    required this.date,
    this.timeSlot,
    required this.guestName,
    required this.guestPhone,
    this.pickupPoint,
    this.dropPoint,
    this.area,
    this.durationMinutes,
  });

  /// `driver` or `guide`.
  final String type;
  final String? driverId;
  final String? guideId;

  /// "yyyy-MM-dd".
  final String date;

  /// "HH:mm".
  final String? timeSlot;

  /// The guest the driver/guide is booking for.
  final String guestName;
  final String guestPhone;

  /// Driver trips: pickup + drop. Guide trips: area (+ duration).
  final String? pickupPoint;
  final String? dropPoint;
  final String? area;
  final int? durationMinutes;

  Map<String, dynamic> toJson() {
    return <String, dynamic>{
      'type': type,
      'driverId': driverId,
      'guideId': guideId,
      'date': date,
      'timeSlot': timeSlot,
      'guestName': guestName,
      'guestPhone': guestPhone,
      'pickupPoint': pickupPoint,
      'dropPoint': dropPoint,
      'area': area,
      'durationMinutes': durationMinutes,
    };
  }
}
