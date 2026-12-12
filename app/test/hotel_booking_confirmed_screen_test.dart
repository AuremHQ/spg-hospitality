import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:spg_hospitality/design_tokens.dart';
import 'package:spg_hospitality/models/hotel_model.dart';
import 'package:spg_hospitality/screens/hotel_booking_confirmed_screen.dart';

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
  group('HotelBookingConfirmedScreen', () {
    testWidgets('shows the booking ID, stay and policy', (tester) async {
      final now = DateTime.now();
      final booking = HotelBooking(
        id: 'hb-new',
        hotelId: 'h-cp',
        hotelName: 'The Grand CP',
        roomId: 'r-deluxe',
        roomTypeLabel: 'Deluxe Room',
        checkIn: _dateKey(now.add(const Duration(days: 1))),
        checkOut: _dateKey(now.add(const Duration(days: 3))),
        guests: 2,
        rooms: 1,
        totalPrice: 7840,
        status: 'confirmed',
        paymentRoute: 'qr_direct',
        cancellationPolicy: 'Free until 2 days before check-in.',
      );
      await tester.pumpWidget(
        _wrap(
          HotelBookingConfirmedScreen(
            booking: booking,
            api: FakeHotelApi(),
          ),
        ),
      );
      await tester.pumpAndSettle();

      expect(find.text('Your stay is booked'), findsOneWidget);
      expect(find.text('hb-new'), findsOneWidget);
      expect(find.text('The Grand CP'), findsOneWidget);
      expect(find.text('Deluxe Room'), findsOneWidget);
      expect(find.text('2 nights'), findsOneWidget);
      expect(find.text('₹7840'), findsOneWidget);
      expect(find.text('Confirmed'), findsOneWidget);
      expect(
        find.text('Free until 2 days before check-in.'),
        findsOneWidget,
      );
      expect(find.text('I paid'), findsOneWidget);
      expect(find.text('Cancel booking'), findsOneWidget);
    });

    testWidgets('cancel per policy marks the booking cancelled',
        (tester) async {
      final now = DateTime.now();
      final api = FakeHotelApi();
      final booking = api.bookings.first;
      await tester.pumpWidget(
        _wrap(
          HotelBookingConfirmedScreen(
            booking: booking,
            api: api,
          ),
        ),
      );
      await tester.pumpAndSettle();

      await tester.ensureVisible(find.text('Cancel booking'));
      await tester.pumpAndSettle();
      await tester.tap(find.text('Cancel booking'));
      await tester.pumpAndSettle();

      // The dialog shows the hotel's policy.
      expect(
        find.text('Free until 2 days before check-in.'),
        findsNWidgets(2),
      );
      await tester.tap(find.text('Cancel booking').last);
      await tester.pumpAndSettle();

      expect(find.text('Hotel booking cancelled'), findsOneWidget);
      expect(find.text('Cancelled'), findsOneWidget);
    });

    testWidgets('I paid opens the hotel I-paid flow', (tester) async {
      final now = DateTime.now();
      final booking = HotelBooking(
        id: 'hb-new',
        hotelId: 'h-cp',
        hotelName: 'The Grand CP',
        roomId: 'r-deluxe',
        roomTypeLabel: 'Deluxe Room',
        checkIn: _dateKey(now.add(const Duration(days: 1))),
        checkOut: _dateKey(now.add(const Duration(days: 3))),
        guests: 2,
        rooms: 1,
        totalPrice: 7840,
        status: 'confirmed',
        paymentRoute: 'qr_direct',
      );
      await tester.pumpWidget(
        _wrap(
          HotelBookingConfirmedScreen(
            booking: booking,
            api: FakeHotelApi(),
          ),
        ),
      );
      await tester.pumpAndSettle();

      await tester.ensureVisible(find.text('I paid'));
      await tester.pumpAndSettle();
      await tester.tap(find.text('I paid'));
      await tester.pumpAndSettle();

      expect(find.text('I paid'), findsOneWidget);
      expect(find.text('Total for your stay'), findsOneWidget);
      expect(find.text('₹7840'), findsOneWidget);
      expect(
        find.textContaining('scanning the hotel\'s own QR code'),
        findsOneWidget,
      );
    });
  });
}
