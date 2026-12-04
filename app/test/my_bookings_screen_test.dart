import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:spg_hospitality/design_tokens.dart';
import 'package:spg_hospitality/screens/my_bookings_screen.dart';

import 'fake_booking_api.dart';

void main() {
  group('MyBookingsScreen', () {
    Future<void> pumpBookings(
      WidgetTester tester,
      FakeBookingApi api,
    ) async {
      await tester.pumpWidget(
        MaterialApp(
          theme: SpgTokens.theme,
          home: MyBookingsScreen(api: api),
        ),
      );
      await tester.pumpAndSettle();
    }

    testWidgets('upcoming list shows cards with type badge and status',
        (tester) async {
      final api = FakeBookingApi();
      await pumpBookings(tester, api);

      expect(find.text('Upcoming'), findsOneWidget);
      expect(find.text('Past'), findsOneWidget);
      expect(find.text('Moets Since 1965'), findsOneWidget);
      expect(find.text('Dramz Delhi'), findsOneWidget);
      expect(find.text('FIT'), findsOneWidget);
      expect(find.text('GROUP'), findsOneWidget);
      expect(find.text('Confirmed'), findsOneWidget);
      expect(find.text('Pending approval'), findsOneWidget);
      expect(find.text('2 guests'), findsOneWidget);
      expect(find.text('12 guests'), findsOneWidget);
      // Past booking is on the Past tab, not here.
      expect(find.text('Brewtally Honest Brewery'), findsNothing);
    });

    testWidgets('past tab shows the completed booking', (tester) async {
      final api = FakeBookingApi();
      await pumpBookings(tester, api);

      await tester.tap(find.text('Past'));
      await tester.pumpAndSettle();
      expect(find.text('Brewtally Honest Brewery'), findsOneWidget);
      expect(find.text('Completed'), findsOneWidget);
      expect(find.text('4 guests'), findsOneWidget);
    });

    testWidgets('tap a booking opens its detail', (tester) async {
      final api = FakeBookingApi();
      await pumpBookings(tester, api);

      await tester.tap(find.text('Moets Since 1965'));
      await tester.pumpAndSettle();
      expect(find.text('b-fit-1'), findsOneWidget);
      expect(find.text('Your table is booked'), findsOneWidget);
    });

    testWidgets('cancel an upcoming booking from its card',
        (tester) async {
      final api = FakeBookingApi();
      await pumpBookings(tester, api);

      await tester.tap(find.text('Cancel booking').first);
      await tester.pumpAndSettle();
      expect(find.text('Cancel this booking?'), findsOneWidget);
      await tester.tap(find.text('Cancel booking').last);
      await tester.pumpAndSettle();

      expect(find.text('Booking cancelled'), findsOneWidget);
      // Cancelled booking leaves Upcoming; the GROUP booking stays.
      expect(find.text('Moets Since 1965'), findsNothing);
      expect(find.text('Dramz Delhi'), findsOneWidget);
    });

    testWidgets('empty state uses the blueprint wording', (tester) async {
      final api = FakeBookingApi(bookings: []);
      await pumpBookings(tester, api);

      expect(find.text('No bookings yet'), findsOneWidget);
      expect(
        find.text(
          'No bookings yet — find a restaurant and book your first table',
        ),
        findsOneWidget,
      );
      expect(find.text('Find a restaurant'), findsOneWidget);
    });

    testWidgets('error state with retry', (tester) async {
      final api = FakeBookingApi()
        ..throwOnMyBookings = 'Could not load your bookings.';
      await pumpBookings(tester, api);

      expect(find.text('Something went wrong'), findsOneWidget);
      expect(find.text('Could not load your bookings.'), findsOneWidget);
      expect(find.text('Retry'), findsOneWidget);

      api.throwOnMyBookings = null;
      await tester.tap(find.text('Retry'));
      await tester.pumpAndSettle();
      expect(find.text('Moets Since 1965'), findsOneWidget);
    });
  });
}
