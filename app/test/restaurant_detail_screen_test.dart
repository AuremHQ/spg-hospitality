import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:spg_hospitality/design_tokens.dart';
import 'package:spg_hospitality/screens/restaurant_detail_screen.dart';

import 'fake_restaurant_api.dart';

void main() {
  group('RestaurantDetailScreen', () {
    testWidgets('shows info, hours, offers and menu sections',
        (tester) async {
      final api = FakeRestaurantApi();
      await tester.pumpWidget(
        MaterialApp(
          theme: SpgTokens.theme,
          home: RestaurantDetailScreen(restaurantId: 'r-moets', api: api),
        ),
      );
      await tester.pumpAndSettle();

      // Info card.
      expect(find.text('Moets Since 1965'), findsWidgets);
      expect(find.text('North Indian, Mughlai, Kebab, Seafood'),
          findsOneWidget);
      expect(find.text('Moets, Connaught Place, New Delhi'), findsOneWidget);
      expect(find.text('₹2000 for two'), findsOneWidget);
      expect(find.text('Open now'), findsOneWidget);
      expect(find.text('7 of 10 tables free'), findsOneWidget);
      // Item 2: the real verified photo replaces the placeholder.
      final photo = tester.widget<Image>(find.byType(Image).first);
      expect(
        (photo.image as AssetImage).assetName,
        'assets/restaurants/moets-cp.webp',
      );
      expect(find.text('Photos coming soon'), findsNothing);

      // Weekly hours: all 7 days, 11:00 AM – 11:00 PM.
      expect(find.text('Opening hours'), findsOneWidget);
      for (final day in <String>[
        'Sunday',
        'Monday',
        'Tuesday',
        'Wednesday',
        'Thursday',
        'Friday',
        'Saturday',
      ]) {
        expect(find.text(day), findsOneWidget);
      }
      expect(find.text('11:00 AM – 11:00 PM'), findsNWidgets(7));

      // Active offers.
      expect(find.text('Active offers'), findsOneWidget);
      expect(find.text('15% off'), findsOneWidget);
      expect(
        find.text('Pre-book offer — flat 15% off, booking required.'),
        findsOneWidget,
      );

      // Menu sections.
      expect(find.text('Menu'), findsOneWidget);
      expect(
        find.text(
          'Sample menu — dish names and prices are placeholders '
          'to be confirmed by the restaurant.',
        ),
        findsOneWidget,
      );
      expect(find.text('Set menu'), findsOneWidget);
      expect(find.text('PLACEHOLDER — Set Menu'), findsOneWidget);
      // Set-menu dishes shown verbatim, in menu order.
      expect(find.text('PLACEHOLDER — Butter Chicken'), findsNWidgets(2));
      expect(find.text('PLACEHOLDER — Paneer Tikka'), findsNWidgets(2));
      expect(find.text('PLACEHOLDER — Dal Makhani'), findsOneWidget);

      // A-la-carte grouped by category.
      expect(find.text('A la carte'), findsOneWidget);
      expect(find.text('Food'), findsOneWidget);
      expect(find.text('Beverages'), findsOneWidget);
      expect(find.text('PLACEHOLDER — Fresh Lime Soda'), findsOneWidget);
      expect(find.text('Not available'), findsOneWidget);

      // Null prices are never invented.
      expect(find.text('Price to be confirmed'), findsNWidgets(4));
    });

    testWidgets('shows the closed badge for a closed restaurant',
        (tester) async {
      final api = FakeRestaurantApi();
      await tester.pumpWidget(
        MaterialApp(
          theme: SpgTokens.theme,
          home: RestaurantDetailScreen(restaurantId: 'r-dramz', api: api),
        ),
      );
      await tester.pumpAndSettle();

      expect(find.text('Closed now'), findsOneWidget);
      expect(find.text('Open now'), findsNothing);
    });
  });
}
