import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:spg_hospitality/design_tokens.dart';
import 'package:spg_hospitality/screens/leave_review_screen.dart';

import 'fake_review_api.dart';

void main() {
  group('LeaveReviewScreen', () {
    Future<void> pumpForm(
      WidgetTester tester,
      FakeReviewApi api,
    ) async {
      await tester.pumpWidget(
        MaterialApp(
          theme: SpgTokens.theme,
          home: LeaveReviewScreen(
            restaurantId: 'r-moets',
            restaurantName: 'Moets Since 1965',
            api: api,
          ),
        ),
      );
      await tester.pumpAndSettle();
    }

    testWidgets('rating 5 stars and submitting shows the thank-you state',
        (tester) async {
      final api = FakeReviewApi();
      await pumpForm(tester, api);

      await tester.tap(find.byTooltip('Rate 5 stars'));
      await tester.pump();
      await tester.enterText(
        find.byType(TextFormField),
        'Lovely food and quick service.',
      );
      await tester.tap(find.text('Submit review'));
      await tester.pumpAndSettle();

      expect(find.text('Thank you for your review'), findsOneWidget);
      expect(api.lastRequest?.rating, 5);
      expect(
        api.lastRequest?.text,
        'Lovely food and quick service.',
      );
    });

    testWidgets('submitting without a rating asks for stars first',
        (tester) async {
      final api = FakeReviewApi();
      await pumpForm(tester, api);

      await tester.tap(find.text('Submit review'));
      await tester.pumpAndSettle();

      expect(find.text('Pick a star rating first'), findsOneWidget);
      expect(find.text('Thank you for your review'), findsNothing);
      expect(api.lastRequest, isNull);
    });

    testWidgets('already-reviewed visit shows the already-reviewed state',
        (tester) async {
      final api = FakeReviewApi()..alreadyReviewed = true;
      await pumpForm(tester, api);

      await tester.tap(find.byTooltip('Rate 4 stars'));
      await tester.pump();
      await tester.tap(find.text('Submit review'));
      await tester.pumpAndSettle();

      expect(
        find.text('You already reviewed this visit.'),
        findsOneWidget,
      );
      expect(find.text('Thank you for your review'), findsNothing);
    });

    testWidgets('submit error keeps the form so nothing typed is lost',
        (tester) async {
      final api = FakeReviewApi()..throwOnSubmit = 'Could not submit.';
      await pumpForm(tester, api);

      await tester.tap(find.byTooltip('Rate 3 stars'));
      await tester.pump();
      await tester.enterText(find.byType(TextFormField), 'It was fine.');
      await tester.tap(find.text('Submit review'));
      await tester.pumpAndSettle();

      expect(find.text('Could not submit.'), findsOneWidget);
      expect(find.text('It was fine.'), findsOneWidget);
    });
  });
}
