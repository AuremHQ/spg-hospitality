import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:spg_hospitality/design_tokens.dart';
import 'package:spg_hospitality/screens/rate_driver_guide_screen.dart';

import 'fake_driver_api.dart';

void main() {
  group('RateDriverGuideScreen', () {
    Future<void> pumpRate(WidgetTester tester, FakeDriverApi api) async {
      final trip = api.trips.firstWhere((item) => item.id == 't-past');
      await tester.pumpWidget(
        MaterialApp(
          theme: SpgTokens.theme,
          home: RateDriverGuideScreen(booking: trip, api: api),
        ),
      );
      await tester.pumpAndSettle();
    }

    testWidgets('default 5 stars, submit records the rating', (tester) async {
      final api = FakeDriverApi();
      await pumpRate(tester, api);

      expect(find.text('How was your trip with Meera Sharma?'), findsOneWidget);
      expect(find.text('Submit rating'), findsOneWidget);

      await tester.enterText(
        find.byType(TextField),
        'Lovely heritage walk.',
      );
      await tester.tap(find.text('Submit rating'));
      await tester.pumpAndSettle();

      expect(api.lastRating, <String, Object?>{
        'id': 't-past',
        'rating': 5,
        'text': 'Lovely heritage walk.',
      });
      expect(find.text('Thanks for rating'), findsOneWidget);
      expect(find.text('Your rating was saved.'), findsOneWidget);
    });

    testWidgets('tapping the 4th star sends 4 stars', (tester) async {
      final api = FakeDriverApi();
      await pumpRate(tester, api);

      await tester.tap(find.byTooltip('4 stars'));
      await tester.pump();
      await tester.tap(find.text('Submit rating'));
      await tester.pumpAndSettle();

      expect(api.lastRating?['rating'], 4);
      expect(find.text('Thanks for rating'), findsOneWidget);
    });

    testWidgets('error state shows the message and keeps the form',
        (tester) async {
      final api = FakeDriverApi()
        ..throwOnRate = 'Could not save your rating.';
      await pumpRate(tester, api);

      await tester.tap(find.text('Submit rating'));
      await tester.pumpAndSettle();
      expect(find.text('Could not save your rating.'), findsOneWidget);
      expect(find.text('Submit rating'), findsOneWidget);
      expect(api.lastRating, isNotNull);
    });
  });
}
