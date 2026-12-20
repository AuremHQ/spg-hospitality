import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:spg_hospitality/design_tokens.dart';
import 'package:spg_hospitality/models/offer_loyalty_model.dart';
import 'package:spg_hospitality/screens/offers_screen.dart';
import 'package:spg_hospitality/screens/referral_screen.dart';

import 'fake_offers_api.dart';

void main() {
  group('OffersScreen', () {
    Future<void> pumpOffers(WidgetTester tester, FakeOffersApi api) async {
      await tester.pumpWidget(
        MaterialApp(
          theme: SpgTokens.theme,
          home: OffersScreen(api: api),
        ),
      );
      await tester.pumpAndSettle();
    }

    testWidgets('all offers tab shows every offer with its restaurant',
        (tester) async {
      final api = FakeOffersApi();
      await pumpOffers(tester, api);

      expect(find.text('All offers'), findsOneWidget);
      expect(find.text('For repeat customers'), findsOneWidget);
      expect(find.text('20% off'), findsOneWidget);
      expect(find.text('₹500 off'), findsOneWidget);
      expect(find.text('Happy hour — 15% off'), findsOneWidget);
      expect(find.text('Moets Since 1965'), findsOneWidget);
      expect(find.text('Dramz Delhi'), findsOneWidget);
      expect(find.text('On food only, dine-in.'), findsOneWidget);
      expect(find.text('REPEAT'), findsOneWidget);
    });

    testWidgets('repeat tab shows only the repeat-customer offer',
        (tester) async {
      final api = FakeOffersApi();
      await pumpOffers(tester, api);

      await tester.tap(find.text('For repeat customers'));
      await tester.pumpAndSettle();
      expect(find.text('Dramz Delhi'), findsOneWidget);
      expect(find.text('Moets Since 1965'), findsNothing);
      expect(find.text('20% off'), findsNothing);
    });

    testWidgets('empty state', (tester) async {
      final api = FakeOffersApi(offers: []);
      await pumpOffers(tester, api);

      expect(find.text('No offers'), findsOneWidget);
      expect(find.text('No offers right now — check back soon'), findsOneWidget);
    });

    testWidgets('error state with retry', (tester) async {
      final api = FakeOffersApi()..throwOnOffers = 'Could not load offers.';
      await pumpOffers(tester, api);

      expect(find.text('Something went wrong'), findsOneWidget);
      expect(find.text('Could not load offers.'), findsOneWidget);

      api.throwOnOffers = null;
      await tester.tap(find.text('Retry'));
      await tester.pumpAndSettle();
      expect(find.text('20% off'), findsOneWidget);
    });
  });

  group('ReferralScreen', () {
    Future<void> pumpReferrals(WidgetTester tester, FakeOffersApi api) async {
      await tester.pumpWidget(
        MaterialApp(
          theme: SpgTokens.theme,
          home: ReferralScreen(api: api),
        ),
      );
      await tester.pumpAndSettle();
    }

    testWidgets('code, counts and referral rows with reward status',
        (tester) async {
      final api = FakeOffersApi();
      await pumpReferrals(tester, api);

      expect(find.text('Your referral code'), findsOneWidget);
      expect(find.text('SPG-RAVI-42'), findsOneWidget);
      expect(find.text('Copy code'), findsOneWidget);
      expect(find.text('Friends joined'), findsOneWidget);
      expect(find.text('2'), findsOneWidget);
      expect(find.text('Rewards given'), findsOneWidget);
      expect(find.text('1'), findsOneWidget);
      expect(find.text('Asha Mehta'), findsOneWidget);
      expect(find.text('Reward given'), findsOneWidget);
      expect(find.text('Karan Verma'), findsOneWidget);
      expect(find.text('Reward pending'), findsOneWidget);
    });

    testWidgets('copy code confirms with a snackbar', (tester) async {
      final api = FakeOffersApi();
      await pumpReferrals(tester, api);

      // The headless test browser has no real clipboard, so the
      // platform channel is answered here; the screen's own logic
      // (copy, then confirm) is what is under test.
      tester.binding.defaultBinaryMessenger.setMockMethodCallHandler(
        SystemChannels.platform,
        (MethodCall call) async => null,
      );
      await tester.tap(find.text('Copy code'));
      await tester.pumpAndSettle();
      expect(find.text('Code copied'), findsOneWidget);
      expect(
        find.text('Referral code copied — share it with a friend'),
        findsOneWidget,
      );
    });

    testWidgets('empty referrals state', (tester) async {
      final api = FakeOffersApi(
        referrals: const ReferralInfo(code: 'SPG-NEW-1'),
      );
      await pumpReferrals(tester, api);

      expect(find.text('SPG-NEW-1'), findsOneWidget);
      expect(find.text('0'), findsWidgets);
      expect(
        find.text('No referrals yet — share your code to get started.'),
        findsOneWidget,
      );
    });

    testWidgets('error state with retry', (tester) async {
      final api = FakeOffersApi()
        ..throwOnReferrals = 'Could not load your referrals.';
      await pumpReferrals(tester, api);

      expect(find.text('Something went wrong'), findsOneWidget);
      expect(find.text('Could not load your referrals.'), findsOneWidget);

      api.throwOnReferrals = null;
      await tester.tap(find.text('Retry'));
      await tester.pumpAndSettle();
      expect(find.text('SPG-RAVI-42'), findsOneWidget);
    });
  });
}
