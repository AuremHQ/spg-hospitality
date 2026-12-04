import 'package:flutter_test/flutter_test.dart';
import 'package:spg_hospitality/models/offer_loyalty_model.dart';

void main() {
  group('Offer', () {
    test('type labels for every offer type', () {
      expect(
        const Offer(id: 'o-1', type: 'flat_pct', value: 20).typeLabel,
        '20% off',
      );
      expect(
        const Offer(id: 'o-2', type: 'flat_amt', value: 500).typeLabel,
        '₹500 off',
      );
      expect(
        const Offer(id: 'o-3', type: 'happy_hour', value: 15).typeLabel,
        'Happy hour — 15% off',
      );
      expect(
        const Offer(id: 'o-4', type: 'prebook', value: 10).typeLabel,
        'Pre-book offer — 10% off',
      );
    });

    test('isCurrentlyValid respects the valid window, never invents one', () {
      const noDates = Offer(id: 'o-1', type: 'flat_pct', value: 20);
      expect(noDates.isCurrentlyValid, isTrue);
      const expired = Offer(
        id: 'o-2',
        type: 'flat_pct',
        value: 20,
        validTo: '2020-01-01',
      );
      expect(expired.isCurrentlyValid, isFalse);
      const future = Offer(
        id: 'o-3',
        type: 'flat_pct',
        value: 20,
        validFrom: '2030-01-01',
      );
      expect(future.isCurrentlyValid, isFalse);
      const inactive = Offer(
        id: 'o-4',
        type: 'flat_pct',
        value: 20,
        status: 'inactive',
      );
      expect(inactive.isCurrentlyValid, isFalse);
    });

    test('repeatCustomer flag parses from either key spelling', () {
      final fromCamel = Offer.fromJson(<String, dynamic>{
        'id': 'o-1',
        'type': 'flat_pct',
        'value': 20,
        'repeatCustomer': true,
      });
      expect(fromCamel.repeatCustomer, isTrue);
      final fromSnake = Offer.fromJson(<String, dynamic>{
        'id': 'o-2',
        'type': 'flat_pct',
        'value': 20,
        'repeat_customer': true,
      });
      expect(fromSnake.repeatCustomer, isTrue);
    });
  });

  group('ReferralInfo', () {
    test('counts rewarded vs pending referrals', () {
      const info = ReferralInfo(
        code: 'SPG-RAVI-42',
        referrals: <ReferralRow>[
          ReferralRow(id: 'r-1', status: 'rewarded'),
          ReferralRow(id: 'r-2', status: 'pending'),
          ReferralRow(id: 'r-3', status: 'pending'),
        ],
      );
      expect(info.rewardedCount, 1);
      expect(info.pendingCount, 2);
      expect(info.referrals.first.statusLabel, 'Reward given');
      expect(info.referrals[1].statusLabel, 'Reward pending');
    });
  });
}
