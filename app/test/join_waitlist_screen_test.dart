import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:spg_hospitality/design_tokens.dart';
import 'package:spg_hospitality/screens/join_waitlist_screen.dart';

import 'fake_walkin_api.dart';

void main() {
  group('JoinWaitlistScreen', () {
    Future<void> pumpJoin(
      WidgetTester tester,
      FakeWalkinApi api,
    ) async {
      await tester.pumpWidget(
        MaterialApp(
          theme: SpgTokens.theme,
          home: JoinWaitlistScreen(
            restaurantId: 'r-moets',
            restaurantName: 'Moets Since 1965',
            api: api,
          ),
        ),
      );
      await tester.pumpAndSettle();
    }

    testWidgets('joining shows the waitlist number and estimated wait',
        (tester) async {
      final api = FakeWalkinApi();
      await pumpJoin(tester, api);

      final fields = find.byType(TextFormField);
      await tester.enterText(fields.at(0), 'Teji Sandhu');
      await tester.enterText(fields.at(1), '9811000000');
      await tester.enterText(fields.at(2), '4');
      await tester.tap(find.text('Join waitlist'));
      await tester.pumpAndSettle();

      expect(find.text('You are on the waitlist'), findsOneWidget);
      expect(find.text('3'), findsOneWidget);
      expect(find.text('Estimated wait: 25 min'), findsOneWidget);
      expect(find.text('Party of 4 · Moets Since 1965'), findsOneWidget);
      expect(api.lastRequest?.guestName, 'Teji Sandhu');
      expect(api.lastRequest?.guestPhone, '9811000000');
      expect(api.lastRequest?.partySize, 4);
    });

    testWidgets('a short phone number shows a validation error',
        (tester) async {
      final api = FakeWalkinApi();
      await pumpJoin(tester, api);

      final fields = find.byType(TextFormField);
      await tester.enterText(fields.at(0), 'Teji Sandhu');
      await tester.enterText(fields.at(1), '98110');
      await tester.tap(find.text('Join waitlist'));
      await tester.pumpAndSettle();

      expect(
        find.text('Mobile number is 10 digits long'),
        findsOneWidget,
      );
      expect(find.text('You are on the waitlist'), findsNothing);
      expect(api.lastRequest, isNull);
    });

    testWidgets('join error shows a snackbar and keeps the form',
        (tester) async {
      final api = FakeWalkinApi()..throwOnJoin = 'Could not join.';
      await pumpJoin(tester, api);

      final fields = find.byType(TextFormField);
      await tester.enterText(fields.at(0), 'Teji Sandhu');
      await tester.enterText(fields.at(1), '9811000000');
      await tester.tap(find.text('Join waitlist'));
      await tester.pumpAndSettle();

      expect(find.text('Could not join.'), findsOneWidget);
      expect(find.text('Teji Sandhu'), findsOneWidget);
    });
  });
}
