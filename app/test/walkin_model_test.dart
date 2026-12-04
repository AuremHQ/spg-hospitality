import 'package:flutter_test/flutter_test.dart';
import 'package:spg_hospitality/models/walkin_model.dart';

void main() {
  group('Walkin.fromJson', () {
    test('parses the Section 11 fields', () {
      final walkin = Walkin.fromJson(<String, dynamic>{
        'id': 'w-1',
        'restaurantId': 'r-moets',
        'partySize': 4,
        'waitlistNumber': 7,
        'estimatedWaitMinutes': 25,
        'status': 'waiting',
        'joinedAt': '2026-12-05T18:00:00.000Z',
        'position': 2,
      });

      expect(walkin.waitlistNumber, 7);
      expect(walkin.partySize, 4);
      expect(walkin.estimatedWaitLabel, '25 min');
      expect(walkin.statusLabel, 'Waiting');
      expect(walkin.positionLabel, 'Position 2 in the queue');
      expect(walkin.isActive, isTrue);
      expect(walkin.isReady, isFalse);
    });

    test('ready status and missing estimate', () {
      final walkin = Walkin.fromJson(<String, dynamic>{
        'id': 'w-2',
        'restaurantId': 'r-moets',
        'partySize': 2,
        'waitlistNumber': 3,
        'status': 'ready',
        'joinedAt': '2026-12-05T18:00:00.000Z',
      });

      expect(walkin.isReady, isTrue);
      expect(walkin.statusLabel, 'Table ready');
      expect(walkin.estimatedWaitLabel, 'No estimate yet');
      // No position from the backend: the waitlist number is shown
      // on its own and never used as a position.
      expect(walkin.positionLabel, '');
    });

    test('accepts snake_case keys from a raw entity row', () {
      final walkin = Walkin.fromJson(<String, dynamic>{
        'id': 'w-3',
        'restaurant_id': 'r-moets',
        'party_size': 2,
        'waitlist_number': 5,
        'estimated_wait_minutes': 10,
        'status': 'called',
        'joined_at': '2026-12-05T18:00:00.000Z',
      });

      expect(walkin.waitlistNumber, 5);
      expect(walkin.statusLabel, 'Called — get ready');
    });

    test('left and expired are done states', () {
      const left = Walkin(
        id: 'w-4',
        restaurantId: 'r-moets',
        partySize: 2,
        waitlistNumber: 1,
        status: 'left',
        joinedAt: '2026-12-05T18:00:00.000Z',
      );

      expect(left.isActive, isFalse);
      expect(left.isDone, isTrue);
      expect(left.statusLabel, 'Left the waitlist');
    });
  });

  group('join-waitlist validators', () {
    test('party size must be 1–20', () {
      expect(validatePartySize(null), isNotNull);
      expect(validatePartySize(''), isNotNull);
      expect(validatePartySize('0'), isNotNull);
      expect(validatePartySize('4'), isNull);
      expect(validatePartySize('21'), contains('GROUP'));
    });

    test('guest name is required', () {
      expect(validateGuestName(null), isNotNull);
      expect(validateGuestName('  '), isNotNull);
      expect(validateGuestName('Teji'), isNull);
    });

    test('guest phone must be 10 digits', () {
      expect(validateGuestPhone(null), isNotNull);
      expect(validateGuestPhone('98110000'), isNotNull);
      expect(validateGuestPhone('9811000000'), isNull);
      expect(validateGuestPhone('981100000a'), isNotNull);
    });
  });

  group('JoinWalkinRequest.toJson', () {
    test('sends party size, guest name and guest phone', () {
      const request = JoinWalkinRequest(
        partySize: 2,
        guestName: 'Teji Sandhu',
        guestPhone: '9811000000',
      );

      expect(request.toJson(), <String, dynamic>{
        'partySize': 2,
        'guestName': 'Teji Sandhu',
        'guestPhone': '9811000000',
      });
    });
  });
}
