import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:spg_hospitality/design_tokens.dart';
import 'package:spg_hospitality/screens/hotel_detail_screen.dart';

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
  group('HotelDetailScreen', () {
    testWidgets('shows hotel info and rooms with availability',
        (tester) async {
      final now = DateTime.now();
      await tester.pumpWidget(
        _wrap(
          HotelDetailScreen(
            hotelId: 'h-cp',
            checkIn: _dateKey(now.add(const Duration(days: 1))),
            checkOut: _dateKey(now.add(const Duration(days: 3))),
            guests: 2,
            api: FakeHotelApi(),
          ),
        ),
      );
      await tester.pumpAndSettle();

      expect(find.text('The Grand CP'), findsNWidgets(2)); // AppBar title + body heading, same as restaurant detail
      expect(find.text('4.5 ★'), findsOneWidget);
      expect(find.text('Check-in 2:00 PM · Check-out 11:00 AM'),
          findsOneWidget);
      expect(find.text('Deluxe Room'), findsOneWidget);
      expect(find.text('320 sq ft · King · 2 guests max'), findsOneWidget);
      expect(find.text('₹3500 / night'), findsOneWidget);
      expect(find.text('Suite'), findsOneWidget);
      expect(find.text('3 rooms free on your dates'), findsNWidgets(2));
    });

    testWidgets('selecting a room shows its availability calendar',
        (tester) async {
      final now = DateTime.now();
      await tester.pumpWidget(
        _wrap(
          HotelDetailScreen(
            hotelId: 'h-cp',
            checkIn: _dateKey(now.add(const Duration(days: 1))),
            checkOut: _dateKey(now.add(const Duration(days: 3))),
            guests: 2,
            api: FakeHotelApi(),
          ),
        ),
      );
      await tester.pumpAndSettle();

      await tester.tap(find.text('Deluxe Room'));
      await tester.pumpAndSettle();

      expect(find.text('Availability — Deluxe Room'), findsOneWidget);
      expect(find.text('3 free'), findsNWidgets(2));
      expect(
        find.text('Book this room — ₹3500 / night'),
        findsOneWidget,
      );
    });

    testWidgets('a sold-out room cannot be booked', (tester) async {
      final now = DateTime.now();
      final checkIn = now.add(const Duration(days: 1));
      final checkOut = now.add(const Duration(days: 3));
      final api = FakeHotelApi();
      // No rooms free on either stay date for the Deluxe room.
      api.roomsFreeOverrides['r-deluxe@${_dateKey(checkIn)}'] = 0;
      api.roomsFreeOverrides['r-deluxe@${_dateKey(checkOut)}'] = 0;
      api.roomsFreeOverrides[
              'r-deluxe@${_dateKey(now.add(const Duration(days: 2)))}'] =
          0;
      await tester.pumpWidget(
        _wrap(
          HotelDetailScreen(
            hotelId: 'h-cp',
            checkIn: _dateKey(checkIn),
            checkOut: _dateKey(checkOut),
            guests: 2,
            api: api,
          ),
        ),
      );
      await tester.pumpAndSettle();

      expect(
        find.text('No rooms free on those dates'),
        findsOneWidget,
      );
      await tester.tap(find.text('Deluxe Room'));
      await tester.pumpAndSettle();
      expect(find.text('Full'), findsNWidgets(2));
      expect(find.textContaining('Book this room'), findsNothing);
    });

    testWidgets('a room too small for the party cannot be booked',
        (tester) async {
      final now = DateTime.now();
      await tester.pumpWidget(
        _wrap(
          HotelDetailScreen(
            hotelId: 'h-cp',
            checkIn: _dateKey(now.add(const Duration(days: 1))),
            checkOut: _dateKey(now.add(const Duration(days: 3))),
            guests: 5,
            api: FakeHotelApi(),
          ),
        ),
      );
      await tester.pumpAndSettle();

      expect(find.textContaining('too small for your party'), findsNWidgets(2));
      await tester.tap(find.text('Deluxe Room'));
      await tester.pumpAndSettle();
      expect(
        find.text('This room fits fewer guests than your party — '
            'pick a bigger room.'),
        findsOneWidget,
      );
      expect(find.textContaining('Book this room'), findsNothing);
    });

    testWidgets('error state with retry', (tester) async {
      final now = DateTime.now();
      final api = FakeHotelApi()..throwOnDetail = 'Hotel is down.';
      await tester.pumpWidget(
        _wrap(
          HotelDetailScreen(
            hotelId: 'h-cp',
            checkIn: _dateKey(now.add(const Duration(days: 1))),
            checkOut: _dateKey(now.add(const Duration(days: 3))),
            guests: 2,
            api: api,
          ),
        ),
      );
      await tester.pumpAndSettle();

      expect(find.text('Hotel is down.'), findsOneWidget);
      api.throwOnDetail = null;
      await tester.tap(find.text('Retry'));
      await tester.pumpAndSettle();
      expect(find.text('The Grand CP'), findsNWidgets(2)); // AppBar title + body heading, same as restaurant detail
    });
  });
}
