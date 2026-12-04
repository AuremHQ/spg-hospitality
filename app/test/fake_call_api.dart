import 'package:spg_hospitality/models/call_model.dart';
import 'package:spg_hospitality/services/api_service.dart';
import 'package:spg_hospitality/services/call_api.dart';

/// In-memory fake of [CallApi] for widget tests — no HTTP.
/// The pooled number is up by default; set [providerDown] to make
/// POST /restaurants/:id/call return the direct fallback number.
class FakeCallApi implements CallApi {
  FakeCallApi({List<RestaurantCall>? calls})
    : calls = calls ?? _seedCalls();

  static List<RestaurantCall> _seedCalls() {
    return const <RestaurantCall>[
      RestaurantCall(
        id: 'c-1',
        restaurantId: 'r-moets',
        restaurantName: 'Moets Since 1965',
        bookingId: 'b-fit-1',
        startTime: '2026-12-05T13:05:00.000Z',
        durationSeconds: 125,
        outcome: 'connected',
        recordingUrl: 'https://example.com/recordings/c-1.mp3',
        pooledNumber: '+91-11-4000-0001',
        callerPhoneMasked: '981******42',
      ),
      RestaurantCall(
        id: 'c-2',
        restaurantId: 'r-moets',
        restaurantName: 'Moets Since 1965',
        startTime: '2026-12-04T18:20:00.000Z',
        durationSeconds: null,
        outcome: 'missed',
        pooledNumber: '+91-11-4000-0001',
      ),
    ];
  }

  List<RestaurantCall> calls;

  /// Set to make the provider unavailable (fallback path).
  bool providerDown = false;

  /// Last restaurant / booking the button asked a number for.
  String? lastRestaurantId;
  String? lastBookingId;

  /// When set, the next call of that kind throws this message.
  String? throwOnRequest;
  String? throwOnList;
  String? throwOnGet;

  @override
  Future<CallNumber> requestCallNumber(
    String restaurantId, {
    String? bookingId,
  }) async {
    lastRestaurantId = restaurantId;
    lastBookingId = bookingId;
    if (throwOnRequest != null) {
      throw ApiException(throwOnRequest!);
    }
    if (providerDown) {
      return const CallNumber(
        pooledNumber: '+91-11-4000-0001',
        providerAvailable: false,
        fallbackNumber: '+91-9811000000',
      );
    }
    return const CallNumber(
      pooledNumber: '+91-11-4000-0001',
      providerAvailable: true,
      callId: 'c-new',
    );
  }

  @override
  Future<List<RestaurantCall>> getRestaurantCalls(
    String restaurantId,
  ) async {
    if (throwOnList != null) {
      throw ApiException(throwOnList!);
    }
    return calls
        .where((item) => item.restaurantId == restaurantId)
        .toList();
  }

  @override
  Future<RestaurantCall> getCall(String id) async {
    if (throwOnGet != null) {
      throw ApiException(throwOnGet!);
    }
    final call = calls.where((item) => item.id == id).firstOrNull;
    if (call == null) {
      throw const ApiException('That call could not be found.');
    }
    return call;
  }
}
