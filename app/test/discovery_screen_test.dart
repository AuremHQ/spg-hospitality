import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:spg_hospitality/design_tokens.dart';
import 'package:spg_hospitality/screens/discovery_screen.dart';

import 'fake_restaurant_api.dart';

Widget _wrap(Widget child) {
  return MaterialApp(theme: SpgTokens.theme, home: child);
}

void main() {
  group('DiscoveryScreen', () {
    // Cards are taller since Item 2 added a photo to each card, so
    // the 800x600 test surface only builds the first cards. A taller
    // surface keeps all three seed restaurants in the tree.
    Future<void> pumpDiscovery(
      WidgetTester tester,
      FakeRestaurantApi api,
    ) async {
      tester.view.physicalSize = const Size(800, 1400);
      tester.view.devicePixelRatio = 1.0;
      addTearDown(tester.view.resetPhysicalSize);
      addTearDown(tester.view.resetDevicePixelRatio);
      await tester.pumpWidget(_wrap(DiscoveryScreen(api: api)));
      await tester.pumpAndSettle();
    }

    testWidgets('renders the restaurant list with badges and distance',
        (tester) async {
      final api = FakeRestaurantApi();
      await pumpDiscovery(tester, api);

      // Default sort is rating: Brewtally 4.5, Moets 4.3, Dramz 4.1.
      expect(find.text('Brewtally Honest Brewery'), findsOneWidget);
      expect(find.text('Moets Since 1965'), findsOneWidget);
      expect(find.text('Dramz Delhi'), findsOneWidget);

      // Open-now badges: two open, one closed. The count of 3 also
      // includes the "Open now" filter chip label at the top.
      expect(find.text('Open now'), findsNWidgets(3));
      expect(find.text('Closed now'), findsOneWidget);

      // Distance only where the restaurant has a location.
      expect(find.text('1.2 km away'), findsOneWidget);
      expect(find.text('400 m away'), findsOneWidget);

      // Offer badges and price labels.
      expect(find.text('Offer available'), findsNWidgets(3));
      expect(find.text('₹2000 for two'), findsOneWidget);
    });

    testWidgets('Veg filter chip filters the list and queries veg=true',
        (tester) async {
      final api = FakeRestaurantApi();
      await pumpDiscovery(tester, api);

      await tester.tap(find.byKey(const Key('filter-veg')));
      await tester.pumpAndSettle();

      expect(api.lastQuery['veg'], isTrue);
      // Only Moets serves veg in the seed data.
      expect(find.text('Moets Since 1965'), findsOneWidget);
      expect(find.text('Dramz Delhi'), findsNothing);
      expect(find.text('Brewtally Honest Brewery'), findsNothing);
    });

    testWidgets('Open now filter chip filters to open restaurants',
        (tester) async {
      final api = FakeRestaurantApi();
      await pumpDiscovery(tester, api);

      await tester.tap(find.byKey(const Key('filter-open-now')));
      await tester.pumpAndSettle();

      expect(api.lastQuery['openNow'], isTrue);
      expect(find.text('Moets Since 1965'), findsOneWidget);
      expect(find.text('Brewtally Honest Brewery'), findsOneWidget);
      expect(find.text('Dramz Delhi'), findsNothing);
    });

    testWidgets('search narrows the list by name', (tester) async {
      final api = FakeRestaurantApi();
      await pumpDiscovery(tester, api);

      await tester.enterText(
        find.byType(TextField),
        'brewtally',
      );
      // Debounce is 400ms.
      await tester.pump(const Duration(milliseconds: 500));
      await tester.pumpAndSettle();

      expect(api.lastQuery['q'], 'brewtally');
      expect(find.text('Brewtally Honest Brewery'), findsOneWidget);
      expect(find.text('Moets Since 1965'), findsNothing);
    });

    testWidgets('sort control reorders by name', (tester) async {
      final api = FakeRestaurantApi();
      await pumpDiscovery(tester, api);

      await tester.tap(find.byKey(const Key('sort-picker')));
      await tester.pumpAndSettle();
      await tester.tap(find.text('Name A–Z').last);
      await tester.pumpAndSettle();

      expect(api.lastQuery['sort'], 'name');
      // Name order: Brewtally, Dramz, Moets.
      final brewtallyTop = tester.getTopLeft(
        find.text('Brewtally Honest Brewery'),
      );
      final moetsTop = tester.getTopLeft(find.text('Moets Since 1965'));
      expect(brewtallyTop.dy, lessThan(moetsTop.dy));
    });

    testWidgets('empty state with a clear-filters action', (tester) async {
      final api = FakeRestaurantApi(restaurants: []);
      await pumpDiscovery(tester, api);

      expect(find.text('No restaurants found'), findsOneWidget);
      expect(find.text('No restaurants are listed yet. Check back soon.'),
          findsOneWidget);
    });

    testWidgets('tapping a card opens the detail screen', (tester) async {
      final api = FakeRestaurantApi();
      await pumpDiscovery(tester, api);

      await tester.tap(find.text('Moets Since 1965'));
      await tester.pumpAndSettle();

      // Detail screen shows the info card and the hours section.
      expect(find.text('Opening hours'), findsOneWidget);
      expect(find.text('Active offers'), findsOneWidget);
      expect(find.text('Menu'), findsOneWidget);
    });
  });
}
