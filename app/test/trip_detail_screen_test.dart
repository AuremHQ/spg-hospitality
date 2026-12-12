import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:spg_hospitality/design_tokens.dart';
import 'package:spg_hospitality/screens/trip_detail_screen.dart';

import 'fake_driver_api.dart';

void main() {
  group('TripDetailScreen', () {
    Future<void> pumpTrip(
      WidgetTester tester,
      FakeDriverApi api,
      String tripId,
    ) async {
      final trip = api.trips.firstWhere((item) => item.id == tripId);
      await tester.pumpWidget(
        MaterialApp(
          theme: SpgTokens.theme,
          home: TripDetailScreen(booking: trip, api: api),
        ),
      );
      await tester.pumpAndSettle();
    }

    testWidgets('live trip shows consent note, latest point, SOS button',
        (tester) async {
      final api = FakeDriverApi();
      await pumpTrip(tester, api, 't-live');

      expect(find.text('Live location'), findsOneWidget);
      expect(
        find.text(
          'Your driver shares live location for this trip only, with your '
          'consent. It stops when the trip ends.',
        ),
        findsOneWidget,
      );
      expect(find.text('Lat 28.6129, Lng 77.2295'), findsOneWidget);
      expect(find.text('Open in Maps'), findsOneWidget);
      expect(find.text('SOS — I need help'), findsOneWidget);
      expect(find.text('En route'), findsWidgets);
    });

    testWidgets('SOS asks first, then records the alert', (tester) async {
      final api = FakeDriverApi();
      await pumpTrip(tester, api, 't-live');

      await tester.ensureVisible(find.text('SOS — I need help'));
      await tester.pumpAndSettle();
      await tester.tap(find.text('SOS — I need help'));
      await tester.pumpAndSettle();
      expect(find.text('Send SOS?'), findsOneWidget);
      expect(
        find.text(
          'This shares your live location with your chosen emergency '
          'contact and with SPG ops. Use it only if you need help.',
        ),
        findsOneWidget,
      );

      await tester.tap(find.text('Send SOS'));
      await tester.pumpAndSettle();
      expect(api.lastSosTripId, 't-live');
      expect(
        find.text(
          'SOS sent — your live location was shared with your emergency '
          'contact and SPG ops.',
        ),
        findsOneWidget,
      );
    });

    testWidgets('cancel an assigned trip from its detail', (tester) async {
      final api = FakeDriverApi();
      await pumpTrip(tester, api, 't-upcoming');

      expect(find.text('Cancel trip'), findsOneWidget);
      await tester.ensureVisible(find.text('Cancel trip'));
      await tester.pumpAndSettle();
      await tester.tap(find.text('Cancel trip'));
      await tester.pumpAndSettle();
      expect(find.text('Cancel this trip?'), findsOneWidget);
      await tester.tap(find.text('Cancel trip').last);
      await tester.pumpAndSettle();

      expect(find.text('Trip cancelled'), findsOneWidget);
      expect(find.text('Cancelled'), findsWidgets);
    });

    testWidgets('completed trip offers rating, no SOS, no cancel',
        (tester) async {
      final api = FakeDriverApi();
      await pumpTrip(tester, api, 't-past');

      expect(find.text('Rate Meera Sharma'), findsOneWidget);
      expect(find.text('SOS — I need help'), findsNothing);
      expect(find.text('Cancel trip'), findsNothing);
      expect(find.text('Live location'), findsNothing);

      await tester.tap(find.text('Rate Meera Sharma'));
      await tester.pumpAndSettle();
      expect(find.text('How was your trip with Meera Sharma?'), findsOneWidget);
    });

    testWidgets('status steps show the trip machine', (tester) async {
      final api = FakeDriverApi();
      await pumpTrip(tester, api, 't-live');

      expect(find.text('Pending'), findsOneWidget);
      expect(find.text('Assigned'), findsOneWidget);
      expect(find.text('En route'), findsWidgets);
      expect(find.text('Arrived'), findsOneWidget);
      expect(find.text('Completed'), findsOneWidget);
    });
  });
}
