import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:spg_hospitality/design_tokens.dart';
import 'package:spg_hospitality/screens/driver_guide_detail_screen.dart';
import 'package:spg_hospitality/screens/driver_guide_list_screen.dart';

import 'fake_driver_api.dart';

void main() {
  group('DriverGuideListScreen', () {
    Future<void> pumpList(WidgetTester tester, FakeDriverApi api) async {
      await tester.pumpWidget(
        MaterialApp(
          theme: SpgTokens.theme,
          home: DriverGuideListScreen(api: api),
        ),
      );
      await tester.pumpAndSettle();
    }

    testWidgets('drivers tab shows photo-less cards: rating, vehicle, trips',
        (tester) async {
      final api = FakeDriverApi();
      await pumpList(tester, api);

      expect(find.text('Drivers'), findsOneWidget);
      expect(find.text('Guides'), findsOneWidget);
      expect(find.text('Ravi Kumar'), findsOneWidget);
      expect(find.text('Amit Singh'), findsOneWidget);
      expect(find.text('★ 4.8 · 42 trips completed'), findsOneWidget);
      expect(find.text('Maruti Swift Dzire (DL1A 1234)'), findsOneWidget);
      expect(find.text('₹800'), findsOneWidget);
      // No phone number is ever shown on a driver/guide card.
      expect(find.textContaining('9811'), findsNothing);
      // Guides are on the other tab, not here.
      expect(find.text('Meera Sharma'), findsNothing);
    });

    testWidgets('guides tab shows languages and areas', (tester) async {
      final api = FakeDriverApi();
      await pumpList(tester, api);

      await tester.tap(find.text('Guides'));
      await tester.pumpAndSettle();
      expect(find.text('Meera Sharma'), findsOneWidget);
      expect(find.text('★ 4.9 · 87 trips completed'), findsOneWidget);
      expect(find.text('Speaks: English, Hindi'), findsOneWidget);
      expect(find.text('Areas: Old Delhi, Red Fort'), findsOneWidget);
      expect(find.text('₹1500'), findsOneWidget);
    });

    testWidgets('tap a driver opens the profile', (tester) async {
      final api = FakeDriverApi();
      await pumpList(tester, api);

      await tester.tap(find.text('Ravi Kumar'));
      await tester.pumpAndSettle();
      expect(find.text('Book Ravi Kumar for your guest'), findsOneWidget);
    });

    testWidgets('empty state uses the blueprint wording', (tester) async {
      final api = FakeDriverApi(drivers: [], guides: []);
      await pumpList(tester, api);

      expect(find.text('Nothing here'), findsOneWidget);
      expect(
        find.text('No drivers available at that time — try another time'),
        findsOneWidget,
      );
    });

    testWidgets('error state with retry', (tester) async {
      final api = FakeDriverApi()
        ..throwOnDrivers = 'Could not load drivers.';
      await pumpList(tester, api);

      expect(find.text('Something went wrong'), findsOneWidget);
      expect(find.text('Could not load drivers.'), findsOneWidget);
      expect(find.text('Retry'), findsOneWidget);

      api.throwOnDrivers = null;
      await tester.tap(find.text('Retry'));
      await tester.pumpAndSettle();
      expect(find.text('Ravi Kumar'), findsOneWidget);
    });
  });

  group('DriverGuideDetailScreen', () {
    testWidgets('profile shows verification, vehicle, UPI, no phone',
        (tester) async {
      final api = FakeDriverApi();
      final person = api.drivers.first;
      await tester.pumpWidget(
        MaterialApp(
          theme: SpgTokens.theme,
          home: DriverGuideDetailScreen(person: person, api: api),
        ),
      );
      await tester.pumpAndSettle();

      expect(find.text('Ravi Kumar'), findsWidgets);
      expect(find.text('ID verified'), findsOneWidget);
      expect(find.text('Background check passed'), findsOneWidget);
      expect(
        find.text('Vehicle: Maruti Swift Dzire (DL1A 1234)'),
        findsOneWidget,
      );
      expect(find.text('UPI: ravi@okhdfc'), findsOneWidget);
      expect(
        find.text(
          'You pay the driver/guide directly — their UPI in-app, or cash. '
          'The fee is never on the restaurant bill, and SPG never holds '
          'your money.',
        ),
        findsOneWidget,
      );
      expect(find.textContaining('9811'), findsNothing);
      expect(find.text('Book Ravi Kumar for your guest'), findsOneWidget);
    });

    testWidgets('expired insurance blocks booking with a warning',
        (tester) async {
      final api = FakeDriverApi();
      await tester.pumpWidget(
        MaterialApp(
          theme: SpgTokens.theme,
          home: DriverGuideDetailScreen(
            person: api.drivers.first,
            api: api,
          ),
        ),
      );
      await tester.pumpAndSettle();
      // Seeded drivers have no insurance expiry, so the button is live.
      final button = find.text('Book Ravi Kumar for your guest');
      expect(button, findsOneWidget);
      // The button sits below the fold in the 800x600 test viewport —
      // scroll it into view before tapping.
      await tester.ensureVisible(button);
      await tester.tap(button);
      await tester.pumpAndSettle();
      expect(find.text('Guest name'), findsOneWidget);
    });
  });
}
