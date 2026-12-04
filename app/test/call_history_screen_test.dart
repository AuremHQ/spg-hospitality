import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:spg_hospitality/design_tokens.dart';
import 'package:spg_hospitality/screens/call_history_screen.dart';

import 'fake_call_api.dart';

void main() {
  group('CallHistoryScreen', () {
    Future<void> pumpHistory(
      WidgetTester tester,
      FakeCallApi api,
    ) async {
      await tester.pumpWidget(
        MaterialApp(
          theme: SpgTokens.theme,
          home: CallHistoryScreen(
            restaurantId: 'r-moets',
            restaurantName: 'Moets Since 1965',
            api: api,
          ),
        ),
      );
      await tester.pumpAndSettle();
    }

    testWidgets('lists restaurant, time, duration and outcome',
        (tester) async {
      final api = FakeCallApi();
      await pumpHistory(tester, api);

      expect(find.text('Moets Since 1965'), findsWidgets);
      expect(find.text('Connected'), findsOneWidget);
      expect(find.text('Missed'), findsOneWidget);
      expect(find.text('Duration: 2 min 5 sec'), findsOneWidget);
      expect(find.text('Duration: Did not connect'), findsOneWidget);
    });

    testWidgets('tapping a call shows its detail with the recording',
        (tester) async {
      final api = FakeCallApi();
      await pumpHistory(tester, api);

      await tester.tap(find.text('Connected'));
      await tester.pumpAndSettle();

      expect(find.text('Moets Since 1965'), findsWidgets);
      expect(find.text('2 min 5 sec'), findsOneWidget);
      expect(find.text('b-fit-1'), findsOneWidget);
      expect(
        find.text('https://example.com/recordings/c-1.mp3'),
        findsOneWidget,
      );
    });

    testWidgets('empty history shows the empty state', (tester) async {
      final api = FakeCallApi(calls: const []);
      await pumpHistory(tester, api);

      expect(find.text('No calls yet'), findsOneWidget);
    });

    testWidgets('shows the masked caller phone, never a full number',
        (tester) async {
      final api = FakeCallApi();
      await pumpHistory(tester, api);

      expect(find.text('Caller: 981******42'), findsOneWidget);
      expect(find.textContaining('9811000000'), findsNothing);
    });

    testWidgets('tapping Listen to recording opens the recording URL',
        (tester) async {
      final opened = <String>[];
      final api = FakeCallApi();
      await tester.pumpWidget(
        MaterialApp(
          theme: SpgTokens.theme,
          home: CallHistoryScreen(
            restaurantId: 'r-moets',
            restaurantName: 'Moets Since 1965',
            api: api,
            onOpenRecording: opened.add,
          ),
        ),
      );
      await tester.pumpAndSettle();

      await tester.tap(find.text('Listen to recording').first);
      await tester.pumpAndSettle();

      expect(
        opened,
        <String>['https://example.com/recordings/c-1.mp3'],
      );
    });
  });
}
