import 'package:spg_hospitality/models/offer_loyalty_model.dart';
import 'package:spg_hospitality/services/api_service.dart';
import 'package:spg_hospitality/services/offers_api.dart';

/// In-memory fake of [OffersApi] for widget tests — no HTTP.
class FakeOffersApi implements OffersApi {
  FakeOffersApi({List<Offer>? offers, ReferralInfo? referrals})
      : offers = offers ?? _seedOffers(),
        referrals = referrals ?? _seedReferrals();

  static List<Offer> _seedOffers() {
    return const <Offer>[
      Offer(
        id: 'o-1',
        restaurantId: 'r-moets',
        restaurantName: 'Moets Since 1965',
        type: 'flat_pct',
        value: 20,
        terms: 'On food only, dine-in.',
      ),
      Offer(
        id: 'o-2',
        restaurantId: 'r-dramz',
        restaurantName: 'Dramz Delhi',
        type: 'flat_amt',
        value: 500,
        terms: 'On bills above ₹2,000.',
        repeatCustomer: true,
      ),
      Offer(
        id: 'o-3',
        restaurantId: 'r-brewtally',
        restaurantName: 'Brewtally Honest Brewery',
        type: 'happy_hour',
        value: 15,
        terms: '4–7 PM, every day.',
      ),
    ];
  }

  static ReferralInfo _seedReferrals() {
    return const ReferralInfo(
      code: 'SPG-RAVI-42',
      referrals: <ReferralRow>[
        ReferralRow(
          id: 'ref-1',
          referredName: 'Asha Mehta',
          status: 'rewarded',
        ),
        ReferralRow(
          id: 'ref-2',
          referredName: 'Karan Verma',
          status: 'pending',
        ),
      ],
    );
  }

  List<Offer> offers;
  ReferralInfo referrals;

  /// When set, the next call of that kind throws this message.
  String? throwOnOffers;
  String? throwOnReferrals;

  @override
  Future<List<Offer>> getOffers({bool? repeatCustomer}) async {
    if (throwOnOffers != null) throw ApiException(throwOnOffers!);
    if (repeatCustomer == true) {
      return offers.where((offer) => offer.repeatCustomer).toList();
    }
    return List<Offer>.from(offers);
  }

  @override
  Future<ReferralInfo> getMyReferrals() async {
    if (throwOnReferrals != null) {
      throw ApiException(throwOnReferrals!);
    }
    return referrals;
  }
}
