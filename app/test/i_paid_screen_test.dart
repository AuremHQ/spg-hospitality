import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:spg_hospitality/design_tokens.dart';
import 'package:spg_hospitality/models/booking_model.dart';
import 'package:spg_hospitality/screens/i_paid_screen.dart';

import 'fake_payment_api.dart';

void main() {
  group('IPaidScreen', () {
    const booking = Booking(
      id: 'b-fit-1',
      restaurantId: 'r-moets',
      restaurantName: 'Moets Since 1965',
      date: '2026-12-06',
      timeSlot: '20:00',
      partySize: 2,
      status: 'confirmed',
      bookingChannel: 'direct',
      bookingType: 'FIT',
    );

    Future<void> pumpIPaid(
      WidgetTester tester,
      FakePaymentApi api, {
      Future<String?> Function()? pickScreenshot,
    }) async {
      await tester.pumpWidget(
        MaterialApp(
          theme: SpgTokens.theme,
          home: IPaidScreen(
            booking: booking,
            api: api,
            pickScreenshot: pickScreenshot,
          ),
        ),
      );
      await tester.pumpAndSettle();
    }

    Future<void> tapVisible(WidgetTester tester, Finder finder) async {
      // The form is taller than the 800x600 test viewport, so buttons
      // below the fold must be scrolled into view before tapping —
      // a real user scrolls the same way.
      await tester.ensureVisible(finder);
      await tester.pumpAndSettle();
      await tester.tap(finder);
    }

    Future<void> fillForm(
      WidgetTester tester, {
      String amount = '500',
      String utr = '123456789012',
    }) async {
      await tester.enterText(
        find.byWidgetPredicate(
          (widget) =>
              widget is TextField &&
              widget.decoration?.labelText == 'Amount paid (₹)',
        ),
        amount,
      );
      await tester.enterText(
        find.byWidgetPredicate(
          (widget) =>
              widget is TextField &&
              widget.decoration?.labelText ==
                  'UTR — 12-digit UPI reference',
        ),
        utr,
      );
      await tester.pump();
    }

    testWidgets('shows the summary totals for the booking', (tester) async {
      final api = FakePaymentApi();
      await pumpIPaid(tester, api);

      expect(find.text('Moets Since 1965'), findsOneWidget);
      expect(find.text('Recorded'), findsOneWidget);
      expect(find.text('₹2000'), findsOneWidget);
      expect(find.text('Confirmed'), findsOneWidget);
      expect(find.text('₹1200'), findsOneWidget);
      expect(find.text('Still to pay'), findsOneWidget);
      expect(find.text('₹1300'), findsOneWidget);
      expect(
        find.textContaining('Splitting the bill?'),
        findsOneWidget,
      );
    });

    testWidgets('amount of zero and short UTR fail validation',
        (tester) async {
      final api = FakePaymentApi();
      await pumpIPaid(tester, api);

      await fillForm(tester, amount: '0', utr: '12345');
      await tapVisible(tester, find.text('Record payment'));
      await tester.pumpAndSettle();

      expect(find.text('Amount must be more than ₹0'), findsOneWidget);
      expect(find.text('UTR is 12 digits long'), findsOneWidget);
      expect(api.lastRequest, isNull);
    });

    testWidgets('valid payment is recorded and offers another share',
        (tester) async {
      final api = FakePaymentApi();
      await pumpIPaid(tester, api);

      await fillForm(tester, amount: '500', utr: '123456789012');
      await tapVisible(tester, find.text('Record payment'));
      await tester.pumpAndSettle();

      expect(api.lastRequest?.amount, 500);
      expect(api.lastRequest?.utr, '123456789012');
      expect(api.lastBookingId, 'b-fit-1');
      expect(find.text('Payment recorded — ₹500'), findsOneWidget);
      expect(find.text('Add another share'), findsOneWidget);
      expect(find.text('View payment history'), findsOneWidget);
    });

    testWidgets('add another share resets the form', (tester) async {
      final api = FakePaymentApi();
      await pumpIPaid(tester, api);

      await fillForm(tester, amount: '500', utr: '123456789012');
      await tapVisible(tester, find.text('Record payment'));
      await tester.pumpAndSettle();
      await tapVisible(tester, find.text('Add another share'));
      await tester.pumpAndSettle();

      expect(find.text('Record payment'), findsOneWidget);
      expect(find.text('Payment recorded — ₹500'), findsNothing);
      // Totals now include the new ₹500 share: Recorded ₹2500 and
      // Bill total ₹2500.
      expect(find.text('₹2500'), findsWidgets);
    });

    testWidgets('screenshot is kept local and never sent to the backend',
        (tester) async {
      final api = FakePaymentApi();
      await pumpIPaid(
        tester,
        api,
        pickScreenshot: () async => '/device/photos/payment-proof.jpg',
      );

      await tapVisible(tester, find.text('Attach payment screenshot (optional)'));
      await tester.pumpAndSettle();
      expect(find.textContaining('payment-proof.jpg'), findsOneWidget);
      expect(
        find.textContaining('saved on this device only'),
        findsOneWidget,
      );

      await fillForm(tester, amount: '500', utr: '123456789012');
      await tapVisible(tester, find.text('Record payment'));
      await tester.pumpAndSettle();

      // No upload endpoint exists, so the request carries no screenshot.
      expect(api.lastRequest?.screenshotUrl, isNull);
    });
  });
}
