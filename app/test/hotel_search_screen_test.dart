import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:spg_hospitality/design_tokens.dart';
import 'package:spg_hospitality/screens/hotel_search_screen.dart';

import 'fake_hotel_api.dart';

Widget _wrap(Widget child) {
  return MaterialApp(theme: SpgTokens.theme, home: child);
}

void main() {
  group('HotelSearchScreen', () {
    testWidgets('search without dates shows an error', (tester) async {
      await tester.pumpWidget(_wrap(HotelSearchScreen(api: FakeHotelApi())));
      await tester.pumpAndSettle();

      expect(find.text('Find a stay in Delhi'), findsOneWidget);
      expect(find.text('City or area'), findsOneWidget);
      expect(find.text('Check-in date'), findsOneWidget);
      expect(find.text('Check-out date'), findsOneWidget);

      await tester.tap(find.text('Search hotels'));
      await tester.pumpAndSettle();

      expect(find.text('Pick a check-in date first.'), findsOneWidget);
    });

    testWidgets('guests stepper changes the guest count', (tester) async {
      await tester.pumpWidget(_wrap(HotelSearchScreen(api: FakeHotelApi())));
      await tester.pumpAndSettle();

      expect(find.text('2'), findsOneWidget);
      await tester.tap(find.byKey(const Key('guests-increase')));
      await tester.pump();
      expect(find.text('3'), findsOneWidget);
      await tester.tap(find.byKey(const Key('guests-decrease')));
      await tester.pump();
      expect(find.text('2'), findsOneWidget);
    });

    testWidgets('picking dates and searching opens the hotel list',
        (tester) async {
      final api = FakeHotelApi();
      await tester.pumpWidget(_wrap(HotelSearchScreen(api: api)));
      await tester.pumpAndSettle();

      await tester.enterText(find.byType(TextField), 'Connaught');
      await tester.tap(find.byKey(const Key('check-in-picker')));
      await tester.pumpAndSettle();
      await tester.tap(find.text('OK'));
      await tester.pumpAndSettle();

      await tester.tap(find.byKey(const Key('check-out-picker')));
      await tester.pumpAndSettle();
      await tester.tap(find.text('OK'));
      await tester.pumpAndSettle();

      await tester.tap(find.text('Search hotels'));
      await tester.pumpAndSettle();

      expect(api.lastSearch['city'], 'Connaught');
      expect(api.lastSearch['guests'], 2);
      expect(api.lastSearch['checkIn'], isNotNull);
      expect(api.lastSearch['checkOut'], isNotNull);
      // The list screen ran the search against the fake.
      expect(find.text('The Grand CP'), findsOneWidget);
      expect(find.text('Karol Bagh Stay'), findsNothing);
    });
  });
}
