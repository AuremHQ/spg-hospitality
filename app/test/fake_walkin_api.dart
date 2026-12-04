import 'package:spg_hospitality/models/walkin_model.dart';
import 'package:spg_hospitality/services/api_service.dart';
import 'package:spg_hospitality/services/walkin_api.dart';

/// In-memory fake of [WalkinApi] for widget tests — no HTTP.
class FakeWalkinApi implements WalkinApi {
  FakeWalkinApi({Walkin? current}) : current = current ?? _seedWalkin();

  static Walkin _seedWalkin() {
    return const Walkin(
      id: 'w-1',
      restaurantId: 'r-moets',
      restaurantName: 'Moets Since 1965',
      partySize: 2,
      waitlistNumber: 3,
      estimatedWaitMinutes: 25,
      status: 'waiting',
      joinedAt: '2026-12-05T18:00:00.000Z',
      position: 2,
    );
  }

  /// The customer's active waitlist entry, or null when not on one.
  Walkin? current;

  /// When set, the next call of that kind throws this message.
  String? throwOnJoin;
  String? throwOnLoad;
  String? throwOnLeave;

  /// Last join request the form submitted.
  JoinWalkinRequest? lastRequest;
  String? lastRestaurantId;

  Walkin _copyWithStatus(Walkin walkin, String status) {
    return Walkin(
      id: walkin.id,
      restaurantId: walkin.restaurantId,
      restaurantName: walkin.restaurantName,
      partySize: walkin.partySize,
      waitlistNumber: walkin.waitlistNumber,
      estimatedWaitMinutes: walkin.estimatedWaitMinutes,
      status: status,
      joinedAt: walkin.joinedAt,
      calledAt: walkin.calledAt,
      seatedAt: walkin.seatedAt,
      position: walkin.position,
    );
  }

  @override
  Future<Walkin> joinWalkin(
    String restaurantId,
    JoinWalkinRequest request,
  ) async {
    lastRestaurantId = restaurantId;
    lastRequest = request;
    if (throwOnJoin != null) {
      throw ApiException(throwOnJoin!);
    }
    final walkin = Walkin(
      id: 'w-new',
      restaurantId: restaurantId,
      restaurantName: 'Moets Since 1965',
      partySize: request.partySize,
      waitlistNumber: 3,
      estimatedWaitMinutes: 25,
      status: 'waiting',
      joinedAt: '2026-12-06T12:00:00.000Z',
      position: 2,
    );
    current = walkin;
    return walkin;
  }

  @override
  Future<Walkin> getWalkinStatus(String id) async {
    if (throwOnLoad != null) {
      throw ApiException(throwOnLoad!);
    }
    final walkin = current;
    if (walkin == null || walkin.id != id) {
      throw const ApiException('That waitlist entry could not be found.');
    }
    return walkin;
  }

  @override
  Future<Walkin> leaveWalkin(String id) async {
    if (throwOnLeave != null) {
      throw ApiException(throwOnLeave!);
    }
    final walkin = current;
    if (walkin == null || walkin.id != id) {
      throw const ApiException('That waitlist entry could not be found.');
    }
    final updated = _copyWithStatus(walkin, 'left');
    current = updated;
    return updated;
  }
}
