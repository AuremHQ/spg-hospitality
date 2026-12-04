import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:spg_hospitality/design_tokens.dart';
import 'package:spg_hospitality/models/walkin_model.dart';
import 'package:spg_hospitality/screens/my_waitlist_screen.dart';

import 'fake_walkin_api.dart';

void main() {
  group('MyWaitlistScreen', () {
    Future<void> pumpStatus(
      WidgetTester tester,
      FakeWalkinApi api, {
      String? walkinId = 'w-1',
    }) async {
      await tester.pumpWidget(
        MaterialApp(
          theme: SpgTokens.theme,
          home: MyWaitlistScreen(
            restaurantId: 'r-moets',
            restaurantName: 'Moets Since 1965',
            // The app tracks its entry by the id returned at join
            // (merge fix, Phase 4) — no walkinId means "not on a
            // waitlist", the entry is never looked up by restaurant.
            walkinId: walkinId,
            api: api,
          ),
        ),
      );
      await tester.pumpAndSettle();
    }

    testWidgets('waiting shows number, position, party and estimate',
        (tester) async {
      final api = FakeWalkinApi();
      await pumpStatus(tester, api);

      expect(find.text('3'), findsOneWidget);
      expect(find.text('Position 2 in the queue'), findsOneWidget);
      expect(find.text('2 people'), findsOneWidget);
      expect(find.text('25 min'), findsOneWidget);
      expect(find.text('Waiting'), findsOneWidget);
      expect(find.text('Leave waitlist'), findsOneWidget);
      expect(
        find.text('Your table is ready — arrive in 10 minutes'),
        findsNothing,
      );
    });

    testWidgets('ready shows the table-ready banner and I\'m on my way',
        (tester) async {
      const ready = Walkin(
        id: 'w-1',
        restaurantId: 'r-moets',
        restaurantName: 'Moets Since 1965',
        partySize: 2,
        waitlistNumber: 3,
        estimatedWaitMinutes: 0,
        status: 'ready',
        joinedAt: '2026-12-05T18:00:00.000Z',
        position: 1,
      );
      final api = FakeWalkinApi(current: ready);
      await pumpStatus(tester, api);

      expect(
        find.text('Your table is ready — arrive in 10 minutes'),
        findsOneWidget,
      );
      await tester.tap(find.text('I\'m on my way'));
      await tester.pumpAndSettle();

      expect(find.text('On your way — see you soon'), findsOneWidget);
    });

    testWidgets('not on a waitlist shows the empty state', (tester) async {
      final api = FakeWalkinApi(current: null);
      await pumpStatus(tester, api, walkinId: null);

      expect(find.text('Not on a waitlist'), findsOneWidget);
      expect(find.text('Join waitlist'), findsOneWidget);
    });

    testWidgets('leaving the waitlist shows the left state',
        (tester) async {
      final api = FakeWalkinApi();
      await pumpStatus(tester, api);

      await tester.tap(find.text('Leave waitlist'));
      await tester.pumpAndSettle();
      // Confirm in the dialog.
      await tester.tap(find.text('Leave waitlist').last);
      await tester.pumpAndSettle();

      expect(find.text('No longer waiting'), findsOneWidget);
    });
  });
}
