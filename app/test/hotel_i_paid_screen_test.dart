import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:spg_hospitality/design_tokens.dart';
import 'package:spg_hospitality/models/hotel_model.dart';
import 'package:spg_hospitality/screens/i_paid_screen.dart';

import 'fake_hotel_api.dart';

Widget _wrap(Widget child) {
  return MaterialApp(theme: SpgTokens.theme, home: child);
}

String _dateKey(DateTime date) {
  final month = date.month.toString().padLeft(2, '0');
  final day = date.day.toString().padLeft(2, '0');
  return '${date.year}-$month-$day';
}

HotelBooking _booking() {
  final now = DateTime.now();
  return HotelBooking(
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
}

void main() {
  group('IPaidScreen — hotel mode', () {
    testWidgets('shows the stay total and hotel QR instructions',
        (tester) async {
      await tester.pumpWidget(
        _wrap(
          IPaidScreen(
            hotelBooking: _booking(),
            hotelName: 'The Grand CP',
            hotelApi: FakeHotelApi(),
          ),
        ),
      );
      await tester.pumpAndSettle();

      expect(find.text('The Grand CP'), findsOneWidget);
      expect(find.text('Total for your stay'), findsOneWidget);
      expect(find.text('₹7840'), findsOneWidget);
      expect(
        find.textContaining('scanning the hotel\'s own QR code'),
        findsOneWidget,
      );
      // No restaurant payment history in hotel mode.
      expect(find.text('Payments on this booking'), findsNothing);
    });

    testWidgets('records amount + UTR on the hotel booking',
        (tester) async {
      final api = FakeHotelApi();
      await tester.pumpWidget(
        _wrap(
          IPaidScreen(
            hotelBooking: _booking(),
            hotelName: 'The Grand CP',
            hotelApi: api,
          ),
        ),
      );
      await tester.pumpAndSettle();

      await tester.enterText(
        find.byType(TextFormField).first,
        '7840',
      );
      await tester.enterText(
        find.byType(TextFormField).last,
        '123456789012',
      );
      await tester.ensureVisible(find.text('Record payment'));
      await tester.pumpAndSettle();
      await tester.ensureVisible(find.text('Record payment'));
      await tester.pumpAndSettle();
      await tester.tap(find.text('Record payment'));
      await tester.pumpAndSettle();

      expect(api.lastPaymentBookingId, 'hb-new');
      expect(api.lastPaymentRequest!.amount, 7840);
      expect(api.lastPaymentRequest!.utr, '123456789012');
      expect(find.text('Payment recorded — ₹7840'), findsOneWidget);
      expect(
        find.textContaining('The hotel will confirm receipt'),
        findsOneWidget,
      );
      // No payment-history route for hotels yet.
      expect(find.text('View payment history'), findsNothing);
    });

    testWidgets('a short UTR is rejected', (tester) async {
      await tester.pumpWidget(
        _wrap(
          IPaidScreen(
            hotelBooking: _booking(),
            hotelName: 'The Grand CP',
            hotelApi: FakeHotelApi(),
          ),
        ),
      );
      await tester.pumpAndSettle();

      await tester.enterText(
        find.byType(TextFormField).first,
        '7840',
      );
      await tester.enterText(find.byType(TextFormField).last, '123');
      await tester.ensureVisible(find.text('Record payment'));
      await tester.pumpAndSettle();
      await tester.tap(find.text('Record payment'));
      await tester.pump();

      expect(find.text('UTR is 12 digits long'), findsOneWidget);
    });
  });
}
