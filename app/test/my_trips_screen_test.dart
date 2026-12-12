import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:spg_hospitality/design_tokens.dart';
import 'package:spg_hospitality/screens/my_trips_screen.dart';

import 'fake_driver_api.dart';

void main() {
  group('MyTripsScreen', () {
    Future<void> pumpTrips(WidgetTester tester, FakeDriverApi api) async {
      await tester.pumpWidget(
        MaterialApp(
          theme: SpgTokens.theme,
          home: MyTripsScreen(api: api),
        ),
      );
      await tester.pumpAndSettle();
    }

    testWidgets('upcoming tab shows assigned trip, past tab the completed one',
        (tester) async {
      final api = FakeDriverApi();
      await pumpTrips(tester, api);

      expect(find.text('Upcoming'), findsOneWidget);
      expect(find.text('Past'), findsOneWidget);
      expect(find.text('Ravi Kumar'), findsNWidgets(2));
      expect(find.text('Hotel lobby → Connaught Place'), findsOneWidget);
      expect(find.text('₹800'), findsNWidgets(2));
      expect(find.text('Assigned'), findsOneWidget);
      expect(find.text('DRIVER'), findsNWidgets(2));
      // Completed guide trip is on the Past tab, not here.
      expect(find.text('Meera Sharma'), findsNothing);

      await tester.tap(find.text('Past'));
      await tester.pumpAndSettle();
      expect(find.text('Meera Sharma'), findsOneWidget);
      expect(find.text('Completed'), findsOneWidget);
      expect(find.text('₹1500'), findsOneWidget);
      expect(find.text('GUIDE'), findsOneWidget);
    });

    testWidgets('tap a trip opens its detail', (tester) async {
      final api = FakeDriverApi();
      await pumpTrips(tester, api);

      await tester.tap(find.text('Ravi Kumar').first);
      await tester.pumpAndSettle();
      expect(find.text('Driver trip'), findsOneWidget);
      expect(find.text('Assigned'), findsWidgets);
    });

    testWidgets('empty state', (tester) async {
      final api = FakeDriverApi(trips: []);
      await pumpTrips(tester, api);

      expect(find.text('No trips yet'), findsOneWidget);
      expect(
        find.text('No trips yet — book a driver or guide for your guest'),
        findsOneWidget,
      );
    });

    testWidgets('error state with retry', (tester) async {
      final api = FakeDriverApi()..throwOnTrips = 'Could not load your trips.';
      await pumpTrips(tester, api);

      expect(find.text('Something went wrong'), findsOneWidget);
      expect(find.text('Could not load your trips.'), findsOneWidget);

      api.throwOnTrips = null;
      await tester.tap(find.text('Retry'));
      await tester.pumpAndSettle();
      expect(find.text('Ravi Kumar'), findsNWidgets(2));
    });
  });
}
