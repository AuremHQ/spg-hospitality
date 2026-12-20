import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:spg_hospitality/design_tokens.dart';
import 'package:spg_hospitality/models/review_model.dart';
import 'package:spg_hospitality/screens/reviews_screen.dart';

import 'fake_review_api.dart';

void main() {
  group('ReviewsScreen', () {
    Future<void> pumpReviews(
      WidgetTester tester,
      FakeReviewApi api,
    ) async {
      await tester.pumpWidget(
        MaterialApp(
          theme: SpgTokens.theme,
          home: ReviewsScreen(
            restaurantId: 'r-moets',
            restaurantName: 'Moets Since 1965',
            api: api,
          ),
        ),
      );
      await tester.pumpAndSettle();
    }

    testWidgets('shows average header, reviews and restaurant reply',
        (tester) async {
      final api = FakeReviewApi();
      await pumpReviews(tester, api);

      expect(find.text('4.5'), findsOneWidget);
      expect(find.text('2 reviews'), findsOneWidget);
      expect(find.text('Asha'), findsOneWidget);
      expect(find.text('Lovely food and quick service.'), findsOneWidget);
      expect(find.text('Reply from the restaurant'), findsOneWidget);
      expect(
        find.text('Thank you, Asha! Hope to see you again soon.'),
        findsOneWidget,
      );
      expect(find.text('Rohan'), findsOneWidget);
    });

    testWidgets('empty reviews show the empty state', (tester) async {
      final api = FakeReviewApi(reviews: const []);
      await pumpReviews(tester, api);

      expect(find.text('No reviews yet'), findsOneWidget);
    });

    testWidgets('error state offers a retry', (tester) async {
      final api = FakeReviewApi()..throwOnList = 'Could not load.';
      await pumpReviews(tester, api);

      expect(find.text('Something went wrong'), findsOneWidget);
      expect(find.text('Could not load.'), findsOneWidget);
      expect(find.text('Retry'), findsOneWidget);
    });

    testWidgets('load more fetches the next page', (tester) async {
      final many = List<Review>.generate(
        21,
        (index) => Review(
          id: 'r-$index',
          restaurantId: 'r-moets',
          customerName: 'Guest $index',
          rating: 5,
          text: 'Review $index',
          createdAt: '2026-12-05T20:15:00.000Z',
        ),
      );
      final api = FakeReviewApi(reviews: many);
      await pumpReviews(tester, api);

      expect(find.text('Guest 0'), findsOneWidget);
      expect(find.text('Guest 20'), findsNothing);
      // The button is the last item of the lazy list, so it only
      // exists in the tree once scrolled to.
      await tester.scrollUntilVisible(
        find.text('Load more reviews'),
        300,
      );
      await tester.pumpAndSettle();
      expect(find.text('Load more reviews'), findsOneWidget);

      await tester.tap(find.text('Load more reviews'));
      await tester.pumpAndSettle();

      await tester.scrollUntilVisible(find.text('Guest 20'), 300);
      await tester.pumpAndSettle();
      expect(find.text('Guest 20'), findsOneWidget);
      expect(find.text('Load more reviews'), findsNothing);
    });
  });
}
