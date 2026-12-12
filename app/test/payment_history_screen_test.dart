import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:spg_hospitality/design_tokens.dart';
import 'package:spg_hospitality/models/booking_model.dart';
import 'package:spg_hospitality/models/payment_model.dart';
import 'package:spg_hospitality/screens/payment_history_screen.dart';
import 'package:spg_hospitality/screens/receipt_screen.dart';

import 'fake_payment_api.dart';

void main() {
  group('PaymentHistoryScreen', () {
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

    Future<void> pumpHistory(
      WidgetTester tester,
      FakePaymentApi api,
    ) async {
      await tester.pumpWidget(
        MaterialApp(
          theme: SpgTokens.theme,
          home: PaymentHistoryScreen(booking: booking, api: api),
        ),
      );
      await tester.pumpAndSettle();
    }

    testWidgets('totals card shows recorded vs confirmed vs remaining',
        (tester) async {
      final api = FakePaymentApi();
      await pumpHistory(tester, api);

      expect(find.text('Moets Since 1965'), findsOneWidget);
      expect(find.text('Recorded'), findsOneWidget);
      expect(find.text('₹2000'), findsOneWidget);
      expect(find.text('Confirmed'), findsNWidgets(2));
      expect(find.text('₹1200'), findsNWidgets(2));
      expect(find.text('Bill total'), findsOneWidget);
      expect(find.text('₹2500'), findsOneWidget);
      expect(find.text('Still to pay'), findsOneWidget);
      expect(find.text('₹1300'), findsOneWidget);
      expect(find.text('Waiting to confirm'), findsOneWidget);
      expect(find.text('₹800'), findsWidgets);
    });

    testWidgets('rows show amount, UTR and status', (tester) async {
      final api = FakePaymentApi();
      await pumpHistory(tester, api);

      expect(find.text('₹800'), findsNWidgets(2));
      expect(find.text('UTR 111122223333'), findsOneWidget);
      expect(find.text('₹1200'), findsNWidgets(2));
      expect(find.text('UTR 444455556666'), findsOneWidget);
      expect(find.text('Pending'), findsOneWidget);
      expect(find.text('Confirmed'), findsNWidgets(2));
      expect(find.text('I paid'), findsOneWidget);
    });

    testWidgets('tapping a row opens its receipt', (tester) async {
      final api = FakePaymentApi();
      await pumpHistory(tester, api);

      await tester.ensureVisible(find.text('₹1200').last);
      await tester.pumpAndSettle();
      await tester.tap(find.text('₹1200').last);
      await tester.pumpAndSettle();

      expect(find.byType(ReceiptScreen), findsOneWidget);
      expect(find.text('₹1200'), findsWidgets);
      expect(find.text('444455556666'), findsOneWidget);
      expect(find.text('Moets Since 1965'), findsWidgets);
      expect(find.text('b-fit-1'), findsOneWidget);
    });

    testWidgets('empty booking shows the empty state', (tester) async {
      final api = FakePaymentApi(payments: const <Payment>[]);
      await pumpHistory(tester, api);

      expect(find.text('No payments yet'), findsOneWidget);
    });
  });

  group('ReceiptScreen', () {
    Future<void> pumpReceipt(
      WidgetTester tester,
      FakePaymentApi api,
      String paymentId,
    ) async {
      await tester.pumpWidget(
        MaterialApp(
          theme: SpgTokens.theme,
          home: ReceiptScreen(paymentId: paymentId, api: api),
        ),
      );
      await tester.pumpAndSettle();
    }

    testWidgets('shows amount, UTR, restaurant, booking and status',
        (tester) async {
      final api = FakePaymentApi();
      await pumpReceipt(tester, api, 'p-2');

      expect(find.text('₹1200'), findsOneWidget);
      // Status chip + the "Confirmed" detail row (confirmed time).
      expect(find.text('Confirmed'), findsNWidgets(2));
      expect(find.text('Moets Since 1965'), findsOneWidget);
      expect(find.text('b-fit-1'), findsOneWidget);
      expect(find.text('444455556666'), findsOneWidget);
      expect(find.text('UPI'), findsOneWidget);
      expect(
        find.textContaining('restaurant\'s own bill remains the real bill'),
        findsOneWidget,
      );
    });

    testWidgets('pending payment shows no confirmed time', (tester) async {
      final api = FakePaymentApi();
      await pumpReceipt(tester, api, 'p-1');

      expect(find.text('₹800'), findsOneWidget);
      expect(find.text('Pending'), findsOneWidget);
      // No "Confirmed" detail row (the receipt note mentions the word
      // inside a longer sentence, so an exact-text find stays empty).
      expect(find.text('Confirmed'), findsNothing);
    });

    testWidgets('unknown payment shows the error view', (tester) async {
      final api = FakePaymentApi();
      await pumpReceipt(tester, api, 'p-missing');

      expect(find.textContaining('could not be found'), findsOneWidget);
    });
  });
}
