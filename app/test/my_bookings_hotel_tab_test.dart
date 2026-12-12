import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:spg_hospitality/design_tokens.dart';
import 'package:spg_hospitality/screens/my_bookings_screen.dart';

import 'fake_booking_api.dart';
import 'fake_hotel_api.dart';

Widget _wrap(Widget child) {
  return MaterialApp(theme: SpgTokens.theme, home: child);
}

void main() {
  group('MyBookingsScreen — Hotels tab', () {
    testWidgets('shows hotel bookings with a HOTEL badge',
        (tester) async {
      await tester.pumpWidget(
        _wrap(
          MyBookingsScreen(
            api: FakeBookingApi(),
            hotelApi: FakeHotelApi(),
          ),
        ),
      );
      await tester.pumpAndSettle();

      expect(find.text('Hotels'), findsOneWidget);
      await tester.tap(find.text('Hotels'));
      await tester.pumpAndSettle();

      expect(find.text('The Grand CP'), findsOneWidget);
      expect(find.text('Deluxe Room'), findsOneWidget);
      expect(find.text('HOTEL'), findsNWidgets(2)); // one badge per hotel booking (upcoming + past)
      expect(find.text('₹7840'), findsOneWidget);
      expect(find.text('Confirmed'), findsOneWidget);
      // The past hotel booking is in the same list (no Upcoming/Past
      // split for hotels).
      expect(find.text('Karol Bagh Stay'), findsOneWidget);
    });

    testWidgets('cancel a hotel booking from the Hotels tab',
        (tester) async {
      final hotelApi = FakeHotelApi();
      await tester.pumpWidget(
        _wrap(
          MyBookingsScreen(
            api: FakeBookingApi(),
            hotelApi: hotelApi,
          ),
        ),
      );
      await tester.pumpAndSettle();

      await tester.tap(find.text('Hotels'));
      await tester.pumpAndSettle();
      await tester.tap(find.text('Cancel booking').first);
      await tester.pumpAndSettle();

      expect(
        find.text('Free until 2 days before check-in.'),
        findsOneWidget,
      );
      await tester.tap(find.text('Cancel booking').last);
      await tester.pumpAndSettle();

      expect(find.text('Hotel booking cancelled'), findsOneWidget);
      expect(
        hotelApi.bookings
            .where((booking) => booking.id == 'hb-upcoming-1')
            .first
            .status,
        'cancelled',
      );
    });

    testWidgets('hotel load failure shows an error only on the Hotels tab',
        (tester) async {
      final hotelApi = FakeHotelApi()
        ..throwOnMyHotelBookings = 'Hotels are down.';
      await tester.pumpWidget(
        _wrap(
          MyBookingsScreen(
            api: FakeBookingApi(),
            hotelApi: hotelApi,
          ),
        ),
      );
      await tester.pumpAndSettle();

      // Table bookings still load fine on the Upcoming tab.
      expect(find.text('Moets Since 1965'), findsOneWidget);

      await tester.tap(find.text('Hotels'));
      await tester.pumpAndSettle();
      expect(find.text('Hotels are down.'), findsOneWidget);
      expect(find.text('Retry'), findsOneWidget);
    });

    testWidgets('no hotel api means an empty Hotels tab, no network call',
        (tester) async {
      await tester.pumpWidget(
        _wrap(MyBookingsScreen(api: FakeBookingApi())),
      );
      await tester.pumpAndSettle();

      await tester.tap(find.text('Hotels'));
      await tester.pumpAndSettle();
      expect(find.text('No hotel bookings yet'), findsOneWidget);
    });
  });
}
