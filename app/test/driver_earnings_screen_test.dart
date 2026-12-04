import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:spg_hospitality/design_tokens.dart';
import 'package:spg_hospitality/screens/driver_earnings_screen.dart';

import 'fake_driver_api.dart';

void main() {
  group('DriverEarningsScreen', () {
    Future<void> pumpEarnings(WidgetTester tester, FakeDriverApi api) async {
      await tester.pumpWidget(
        MaterialApp(
          theme: SpgTokens.theme,
          home: DriverEarningsScreen(api: api),
        ),
      );
      await tester.pumpAndSettle();
    }

    testWidgets('summary: fees kept, commission due, commission received',
        (tester) async {
      final api = FakeDriverApi();
      await pumpEarnings(tester, api);

      expect(find.text('Fees you kept'), findsOneWidget);
      expect(find.text('₹2300'), findsOneWidget);
      expect(find.text('Commission due to SPG'), findsOneWidget);
      expect(find.text('₹150'), findsWidgets);
      expect(find.text('Commission received by SPG'), findsOneWidget);
      expect(find.text('₹80'), findsWidgets);
      expect(find.text('Record a remittance'), findsOneWidget);
      expect(find.text('Remittance history'), findsOneWidget);
      expect(find.text('Bank ref: UPI/123456789'), findsOneWidget);
      expect(find.text('Received by SPG'), findsOneWidget);
      expect(find.text('Commission history'), findsOneWidget);
    });

    testWidgets('submit a remittance: amount + bank ref recorded',
        (tester) async {
      final api = FakeDriverApi();
      await pumpEarnings(tester, api);

      // The due commission is pre-selected with its amount filled in.
      expect(find.text('Fee ₹1500 — commission due ₹150'), findsOneWidget);
      await tester.enterText(
        find.byType(TextFormField).last,
        'UPI/987654321',
      );
      await tester.tap(find.text('Record remittance'));
      await tester.pumpAndSettle();

      expect(api.lastRemittance, <String, Object?>{
        'commissionId': 'c-1',
        'amount': 150,
        'bankRef': 'UPI/987654321',
      });
      expect(
        find.text(
          'Remittance recorded — SPG will approve it after checking the '
          'bank reference.',
        ),
        findsOneWidget,
      );
      // The new remittance appears in the history.
      expect(find.text('Bank ref: UPI/987654321'), findsOneWidget);
    });

    testWidgets('no due commissions means no submit form', (tester) async {
      final api = FakeDriverApi(commissions: []);
      await pumpEarnings(tester, api);

      expect(find.text('Fees you kept'), findsOneWidget);
      expect(find.text('₹0'), findsWidgets);
      expect(find.text('Record a remittance'), findsNothing);
      expect(find.text('No trips recorded yet.'), findsOneWidget);
    });

    testWidgets('error state with retry', (tester) async {
      final api = FakeDriverApi()
        ..throwOnCommissions = 'Could not load your earnings.';
      await pumpEarnings(tester, api);

      expect(find.text('Something went wrong'), findsOneWidget);
      expect(find.text('Could not load your earnings.'), findsOneWidget);

      api.throwOnCommissions = null;
      await tester.tap(find.text('Retry'));
      await tester.pumpAndSettle();
      expect(find.text('Fees you kept'), findsOneWidget);
    });
  });
}
