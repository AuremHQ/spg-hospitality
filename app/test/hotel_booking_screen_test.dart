import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:spg_hospitality/design_tokens.dart';
import 'package:spg_hospitality/models/hotel_model.dart';
import 'package:spg_hospitality/screens/hotel_booking_screen.dart';

import 'fake_hotel_api.dart';

Widget _wrap(Widget child) {
  return MaterialApp(theme: SpgTokens.theme, home: child);
}

String _dateKey(DateTime date) {
  final month = date.month.toString().padLeft(2, '0');
  final day = date.day.toString().padLeft(2, '0');
  return '${date.year}-$month-$day';
}

const _hotel = Hotel(
  id: 'h-cp',
  name: 'The Grand CP',
  address: 'Connaught Place, New Delhi',
  starRating: 4.5,
  checkInTime: '14:00',
  checkOutTime: '11:00',
  amenities: <String>['Wi-Fi', 'Pool'],
  cancellationPolicy: 'Free until 2 days before check-in.',
  status: 'approved',
  priceFrom: 3500,
);

const _room = Room(
  id: 'r-deluxe',
  hotelId: 'h-cp',
  roomType: 'Deluxe Room',
  sizeSqft: 320,
  bedType: 'King',
  maxGuests: 2,
  pricePerNight: 3500,
);

void main() {
  group('HotelBookingScreen', () {
    testWidgets('shows nights x rate + taxes = total and the policy',
        (tester) async {
      final now = DateTime.now();
      await tester.pumpWidget(
        _wrap(
          HotelBookingScreen(
            hotel: _hotel,
            room: _room,
            checkIn: _dateKey(now.add(const Duration(days: 1))),
            checkOut: _dateKey(now.add(const Duration(days: 3))),
            guests: 2,
            api: FakeHotelApi(),
          ),
        ),
      );
      await tester.pumpAndSettle();

      expect(find.text('The Grand CP'), findsOneWidget);
      expect(find.text('Deluxe Room'), findsOneWidget);
      expect(find.text('2 nights'), findsOneWidget);
      // Fake quote: 3500 x 2 nights = 7000, 12% tax = 840.
      expect(find.text('₹3500 × 2 nights'), findsOneWidget);
      expect(find.text('₹7000'), findsOneWidget);
      expect(find.text('₹840'), findsOneWidget);
      expect(find.text('₹7840'), findsOneWidget);
      expect(
        find.text('Free until 2 days before check-in.'),
        findsOneWidget,
      );
      expect(find.text('Confirm booking — ₹7840'), findsOneWidget);
    });

    testWidgets('more rooms re-quotes the total', (tester) async {
      final now = DateTime.now();
      await tester.pumpWidget(
        _wrap(
          HotelBookingScreen(
            hotel: _hotel,
            room: _room,
            checkIn: _dateKey(now.add(const Duration(days: 1))),
            checkOut: _dateKey(now.add(const Duration(days: 3))),
            guests: 2,
            api: FakeHotelApi(),
          ),
        ),
      );
      await tester.pumpAndSettle();

      await tester.tap(find.byKey(const Key('rooms-increase')));
      await tester.pumpAndSettle();

      // 3500 x 2 nights x 2 rooms = 14000, 12% tax = 1680.
      expect(find.text('₹14000'), findsOneWidget);
      expect(find.text('₹1680'), findsOneWidget);
      expect(find.text('Confirm booking — ₹15680'), findsOneWidget);
    });

    testWidgets('confirm creates the booking and shows its ID',
        (tester) async {
      final now = DateTime.now();
      final api = FakeHotelApi();
      await tester.pumpWidget(
        _wrap(
          HotelBookingScreen(
            hotel: _hotel,
            room: _room,
            checkIn: _dateKey(now.add(const Duration(days: 1))),
            checkOut: _dateKey(now.add(const Duration(days: 3))),
            guests: 2,
            api: api,
          ),
        ),
      );
      await tester.pumpAndSettle();

      await tester.ensureVisible(find.text('Confirm booking — ₹7840'));
      await tester.pumpAndSettle();
      await tester.tap(find.text('Confirm booking — ₹7840'));
      await tester.pumpAndSettle();

      expect(api.lastRequest, isNotNull);
      expect(api.lastRequest!.hotelId, 'h-cp');
      expect(api.lastRequest!.roomId, 'r-deluxe');
      expect(api.lastRequest!.guests, 2);
      expect(api.lastRequest!.rooms, 1);
      expect(find.text('Your stay is booked'), findsOneWidget);
      expect(find.text('hb-new'), findsOneWidget);
    });

    testWidgets('price failure shows an error, not a guessed total',
        (tester) async {
      final now = DateTime.now();
      final api = FakeHotelApi()..throwOnPrice = 'Price is down.';
      await tester.pumpWidget(
        _wrap(
          HotelBookingScreen(
            hotel: _hotel,
            room: _room,
            checkIn: _dateKey(now.add(const Duration(days: 1))),
            checkOut: _dateKey(now.add(const Duration(days: 3))),
            guests: 2,
            api: api,
          ),
        ),
      );
      await tester.pumpAndSettle();

      expect(find.text('Price is down.'), findsOneWidget);
      expect(find.textContaining('Confirm booking'), findsNothing);
    });
  });
}
