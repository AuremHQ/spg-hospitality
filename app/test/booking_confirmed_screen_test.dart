import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:spg_hospitality/design_tokens.dart';
import 'package:spg_hospitality/models/booking_model.dart';
import 'package:spg_hospitality/screens/booking_confirmed_screen.dart';

import 'fake_booking_api.dart';
import 'fake_call_api.dart';
import 'fake_payment_api.dart';

void main() {
  group('BookingConfirmedScreen', () {
    const confirmed = Booking(
      id: 'b-fit-1',
      restaurantId: 'r-moets',
      restaurantName: 'Moets Since 1965',
      date: '2026-12-06',
      timeSlot: '20:00',
      partySize: 2,
      areaPreference: 'indoor',
      specialRequests: 'Window seat',
      status: 'confirmed',
      bookingChannel: 'direct',
      bookingType: 'FIT',
      bookedPrice: 2000,
      cancellationRule: 'Free until 2 hours before your booking time.',
    );

    Future<void> pumpConfirmed(
      WidgetTester tester,
      FakeBookingApi api, {
      Booking booking = confirmed,
      FakeCallApi? callApi,
      FakePaymentApi? paymentApi,
      void Function(String number)? onDial,
    }) async {
      await tester.pumpWidget(
        MaterialApp(
          theme: SpgTokens.theme,
          home: BookingConfirmedScreen(
            booking: booking,
            api: api,
            callApi: callApi,
            paymentApi: paymentApi,
            onDial: onDial,
          ),
        ),
      );
      await tester.pumpAndSettle();
    }

    testWidgets('shows booking id, details and cancellation rule',
        (tester) async {
      final api = FakeBookingApi();
      await pumpConfirmed(tester, api);

      expect(find.text('Your table is booked'), findsOneWidget);
      expect(find.text('b-fit-1'), findsOneWidget);
      expect(find.byIcon(Icons.copy_outlined), findsOneWidget);
      expect(find.text('Moets Since 1965'), findsOneWidget);
      expect(find.text('Sun, 6 Dec 2026'), findsOneWidget);
      expect(find.text('8:00 PM'), findsOneWidget);
      expect(find.text('2 guests'), findsOneWidget);
      expect(find.text('FIT'), findsOneWidget);
      expect(find.text('Direct'), findsOneWidget);
      expect(
        find.text('Free until 2 hours before your booking time.'),
        findsOneWidget,
      );
      expect(find.text('₹2000'), findsOneWidget);
    });

    testWidgets('has call, directions, payment and cancel buttons',
        (tester) async {
      final api = FakeBookingApi();
      await pumpConfirmed(tester, api);

      expect(find.text('Call restaurant'), findsOneWidget);
      expect(find.text('Get directions'), findsOneWidget);
      expect(find.text('I paid'), findsOneWidget);
      expect(find.text('Payment history'), findsOneWidget);
      expect(find.text('Cancel booking'), findsOneWidget);
      // Deliberately left out: no calendar dependency exists.
      expect(find.text('Add to calendar'), findsNothing);
    });

    testWidgets('call button asks consent first, then dials the pool number',
        (tester) async {
      final api = FakeBookingApi();
      final callApi = FakeCallApi();
      final dialled = <String>[];
      await pumpConfirmed(
        tester,
        api,
        callApi: callApi,
        onDial: dialled.add,
      );

      await tester.ensureVisible(find.text('Call restaurant'));
      await tester.pumpAndSettle();
      await tester.tap(find.text('Call restaurant'));
      await tester.pumpAndSettle();
      expect(
        find.textContaining(
          'This call is being recorded for SPG Hospitality quality '
          '& booking confirmation',
        ),
        findsOneWidget,
      );
      expect(dialled, isEmpty);

      await tester.tap(find.text('Call now'));
      await tester.pumpAndSettle();
      expect(dialled, <String>['+91-11-4000-0001']);
      expect(callApi.lastBookingId, 'b-fit-1');
    });

    testWidgets('I paid opens the payment form', (tester) async {
      final api = FakeBookingApi();
      final paymentApi = FakePaymentApi();
      await pumpConfirmed(tester, api, paymentApi: paymentApi);

      await tester.ensureVisible(find.text('I paid'));
      await tester.pumpAndSettle();
      await tester.tap(find.text('I paid'));
      await tester.pumpAndSettle();

      expect(find.text('Amount paid (₹)'), findsOneWidget);
      expect(find.text('UTR — 12-digit UPI reference'), findsOneWidget);
    });

    testWidgets('payment history opens the payments list', (tester) async {
      final api = FakeBookingApi();
      final paymentApi = FakePaymentApi();
      await pumpConfirmed(tester, api, paymentApi: paymentApi);

      await tester.ensureVisible(find.text('Payment history'));
      await tester.pumpAndSettle();
      await tester.tap(find.text('Payment history'));
      await tester.pumpAndSettle();

      expect(find.text('Payments'), findsOneWidget);
      // ₹1200 appears twice: the Confirmed total and the payment row.
      expect(find.text('₹1200'), findsWidgets);
    });

    testWidgets('cancel shows the rule first, then cancels', (tester) async {
      final api = FakeBookingApi();
      await pumpConfirmed(tester, api);

      await tester.ensureVisible(find.text('Cancel booking'));
      await tester.pumpAndSettle();
      await tester.tap(find.text('Cancel booking'));
      await tester.pumpAndSettle();
      // Confirm dialog shows the cancellation rule.
      expect(find.text('Cancel this booking?'), findsOneWidget);
      expect(
        find.text('Free until 2 hours before your booking time.'),
        findsWidgets,
      );

      await tester.tap(find.text('Cancel booking').last);
      await tester.pumpAndSettle();
      expect(find.text('Booking cancelled'), findsWidgets);
      expect(api.bookings.firstWhere((item) => item.id == 'b-fit-1').status,
          'cancelled');
    });

    testWidgets('pending GROUP booking shows approval wording',
        (tester) async {
      final api = FakeBookingApi();
      final group = api.bookings.firstWhere(
        (item) => item.id == 'b-group-1',
      );
      await pumpConfirmed(tester, api, booking: group);

      expect(find.text('Booking received — pending approval'),
          findsOneWidget);
      expect(find.text('GROUP'), findsOneWidget);
      expect(find.text('12 guests'), findsOneWidget);
      expect(find.text('Asha Mehta'), findsOneWidget);
      expect(find.text('₹5000 deposit (pending)'), findsOneWidget);
    });
  });
}
