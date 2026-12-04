import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:spg_hospitality/design_tokens.dart';
import 'package:spg_hospitality/screens/hotel_list_screen.dart';

import 'fake_hotel_api.dart';

Widget _wrap(Widget child) {
  return MaterialApp(theme: SpgTokens.theme, home: child);
}

String _dateKey(DateTime date) {
  final month = date.month.toString().padLeft(2, '0');
  final day = date.day.toString().padLeft(2, '0');
  return '${date.year}-$month-$day';
}

void main() {
  group('HotelListScreen', () {
    testWidgets('renders hotels with rating, price and amenities',
        (tester) async {
      final now = DateTime.now();
      await tester.pumpWidget(
        _wrap(
          HotelListScreen(
            checkIn: _dateKey(now.add(const Duration(days: 1))),
            checkOut: _dateKey(now.add(const Duration(days: 3))),
            guests: 2,
            api: FakeHotelApi(),
          ),
        ),
      );
      await tester.pumpAndSettle();

      expect(find.text('The Grand CP'), findsOneWidget);
      expect(find.text('Karol Bagh Stay'), findsOneWidget);
      expect(find.text('4.5 ★'), findsOneWidget);
      expect(find.text('3.0 ★'), findsOneWidget);
      expect(find.text('₹3500 / night'), findsOneWidget);
      expect(find.text('₹1800 / night'), findsOneWidget);
      expect(
        find.text('Wi-Fi · Pool · Gym · Restaurant'),
        findsOneWidget,
      );
    });

    testWidgets('empty state uses the blueprint wording', (tester) async {
      final now = DateTime.now();
      await tester.pumpWidget(
        _wrap(
          HotelListScreen(
            checkIn: _dateKey(now.add(const Duration(days: 1))),
            checkOut: _dateKey(now.add(const Duration(days: 3))),
            guests: 2,
            api: FakeHotelApi(hotels: []),
          ),
        ),
      );
      await tester.pumpAndSettle();

      expect(
        find.text('No rooms available on those dates'),
        findsOneWidget,
      );
    });

    testWidgets('error state with retry', (tester) async {
      final now = DateTime.now();
      final api = FakeHotelApi()..throwOnSearch = 'Hotels are down.';
      await tester.pumpWidget(
        _wrap(
          HotelListScreen(
            checkIn: _dateKey(now.add(const Duration(days: 1))),
            checkOut: _dateKey(now.add(const Duration(days: 3))),
            guests: 2,
            api: api,
          ),
        ),
      );
      await tester.pumpAndSettle();

      expect(find.text('Something went wrong'), findsOneWidget);
      expect(find.text('Hotels are down.'), findsOneWidget);

      api.throwOnSearch = null;
      await tester.tap(find.text('Retry'));
      await tester.pumpAndSettle();
      expect(find.text('The Grand CP'), findsOneWidget);
    });

    testWidgets('tapping a hotel opens its page', (tester) async {
      final now = DateTime.now();
      await tester.pumpWidget(
        _wrap(
          HotelListScreen(
            checkIn: _dateKey(now.add(const Duration(days: 1))),
            checkOut: _dateKey(now.add(const Duration(days: 3))),
            guests: 2,
            api: FakeHotelApi(),
          ),
        ),
      );
      await tester.pumpAndSettle();

      await tester.tap(find.text('The Grand CP'));
      await tester.pumpAndSettle();

      expect(find.text('Deluxe Room'), findsOneWidget);
      expect(find.text('Suite'), findsOneWidget);
    });
  });
}
