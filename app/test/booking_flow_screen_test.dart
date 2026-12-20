import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:spg_hospitality/design_tokens.dart';
import 'package:spg_hospitality/screens/booking_flow_screen.dart';

import 'fake_booking_api.dart';

void main() {
  group('BookingFlowScreen', () {
    Future<void> pumpFlow(
      WidgetTester tester,
      FakeBookingApi api,
    ) async {
      await tester.pumpWidget(
        MaterialApp(
          theme: SpgTokens.theme,
          home: BookingFlowScreen(
            restaurantId: 'r-moets',
            restaurantName: 'Moets Since 1965',
            api: api,
          ),
        ),
      );
      await tester.pumpAndSettle();
    }

    /// Picks the default date (tomorrow) in the date-picker dialog.
    Future<void> pickDefaultDate(WidgetTester tester) async {
      await tester.tap(find.text('Pick a date'));
      await tester.pumpAndSettle();
      await tester.tap(find.text('OK'));
      await tester.pumpAndSettle();
    }

    testWidgets('channel picker is shown first', (tester) async {
      final api = FakeBookingApi();
      await pumpFlow(tester, api);

      expect(find.text('Step 1 of 3 — How is the guest coming?'),
          findsOneWidget);
      expect(find.text('Direct'), findsOneWidget);
      expect(find.text('With driver'), findsOneWidget);
      expect(find.text('With guide'), findsOneWidget);
      expect(find.text('Company books for its guest'), findsOneWidget);
      // No type cards yet — the channel question comes first.
      expect(find.text('GROUP'), findsNothing);
      expect(find.text('FIT'), findsNothing);

      // Direct needs no guest details: Continue goes to step 2.
      await tester.ensureVisible(find.text('Continue'));
      await tester.pumpAndSettle();
      await tester.tap(find.text('Continue'));
      await tester.pumpAndSettle();
      expect(find.text('Step 2 of 3 — Pick type, date and time'),
          findsOneWidget);
      expect(find.text('GROUP'), findsOneWidget);
      expect(find.text('FIT'), findsOneWidget);
    });

    testWidgets('with-driver channel requires guest name and phone',
        (tester) async {
      final api = FakeBookingApi();
      await pumpFlow(tester, api);

      await tester.tap(find.text('With driver'));
      await tester.pumpAndSettle();
      expect(find.text('Guest name'), findsOneWidget);
      expect(find.text('Guest phone number'), findsOneWidget);

      await tester.ensureVisible(find.text('Continue'));
      await tester.pumpAndSettle();
      await tester.tap(find.text('Continue'));
      await tester.pump();
      expect(find.text('Enter the guest name.'), findsOneWidget);

      await tester.enterText(find.byType(TextField).first, 'Ravi Kumar');
      await tester.ensureVisible(find.text('Continue'));
      await tester.pumpAndSettle();
      await tester.tap(find.text('Continue'));
      await tester.pump();
      expect(
        find.text('Enter the guest phone number (10 digits).'),
        findsOneWidget,
      );

      await tester.enterText(find.byType(TextField).last, '9811000000');
      await tester.ensureVisible(find.text('Continue'));
      await tester.pumpAndSettle();
      await tester.tap(find.text('Continue'));
      await tester.pumpAndSettle();
      expect(find.text('Step 2 of 3 — Pick type, date and time'),
          findsOneWidget);
    });

    testWidgets('booked slot is greyed out and cannot be picked',
        (tester) async {
      final api = FakeBookingApi();
      await pumpFlow(tester, api);
      await tester.ensureVisible(find.text('Continue'));
      await tester.pumpAndSettle();
      await tester.tap(find.text('Continue'));
      await tester.pumpAndSettle();

      await tester.tap(find.text('FIT'));
      await tester.pumpAndSettle();
      await pickDefaultDate(tester);

      // 7:00 PM is booked in the fake; 8:00 PM is free.
      expect(find.text('7:00 PM'), findsOneWidget);
      expect(find.text('8:00 PM'), findsOneWidget);

      await tester.ensureVisible(find.text('7:00 PM'));
      await tester.pumpAndSettle();
      await tester.tap(find.text('7:00 PM'));
      await tester.pump();
      // Nothing selected: Continue still asks for a slot.
      await tester.ensureVisible(find.text('Continue'));
      await tester.pumpAndSettle();
      await tester.tap(find.text('Continue'));
      await tester.pump();
      expect(find.text('Pick a time slot first.'), findsOneWidget);

      await tester.ensureVisible(find.text('8:00 PM'));
      await tester.pumpAndSettle();
      await tester.tap(find.text('8:00 PM'));
      await tester.pump();
      await tester.ensureVisible(find.text('Continue'));
      await tester.pumpAndSettle();
      await tester.tap(find.text('Continue'));
      await tester.pumpAndSettle();
      expect(find.text('Step 3 of 3 — Confirm your booking'),
          findsOneWidget);
    });

    testWidgets('GROUP shows group fields and the large-group warning',
        (tester) async {
      final api = FakeBookingApi();
      await pumpFlow(tester, api);
      await tester.ensureVisible(find.text('Continue'));
      await tester.pumpAndSettle();
      await tester.tap(find.text('Continue'));
      await tester.pumpAndSettle();

      await tester.tap(find.text('GROUP'));
      await tester.pumpAndSettle();
      expect(find.text('Group size'), findsOneWidget);
      expect(find.text('Group contact person'), findsOneWidget);
      expect(find.text('Group contact phone'), findsOneWidget);
      expect(find.textContaining('may need restaurant approval'),
          findsOneWidget);
      // No large-group warning at the default size of 10.
      expect(
        find.textContaining('Large party — more than 10 guests'),
        findsNothing,
      );

      await tester.tap(find.byTooltip('More guests'));
      await tester.pump();
      expect(find.textContaining('Large party — more than 10 guests'),
          findsOneWidget);
    });

    testWidgets('FIT shows area, menu mode and party size',
        (tester) async {
      final api = FakeBookingApi();
      await pumpFlow(tester, api);
      await tester.ensureVisible(find.text('Continue'));
      await tester.pumpAndSettle();
      await tester.tap(find.text('Continue'));
      await tester.pumpAndSettle();

      await tester.tap(find.text('FIT'));
      await tester.pumpAndSettle();
      expect(find.text('Party size'), findsOneWidget);
      expect(find.text('Table area'), findsOneWidget);
      expect(find.text('Menu mode'), findsOneWidget);
      expect(find.text('Set menu'), findsOneWidget);
      expect(find.text('A la carte'), findsOneWidget);
      expect(find.textContaining('Birthday, window seat'), findsOneWidget);
    });

    testWidgets('confirm summary then creates the booking', (tester) async {
      final api = FakeBookingApi();
      await pumpFlow(tester, api);
      await tester.ensureVisible(find.text('Continue'));
      await tester.pumpAndSettle();
      await tester.tap(find.text('Continue'));
      await tester.pumpAndSettle();

      await tester.tap(find.text('FIT'));
      await tester.pumpAndSettle();
      await pickDefaultDate(tester);
      await tester.ensureVisible(find.text('8:00 PM'));
      await tester.pumpAndSettle();
      await tester.tap(find.text('8:00 PM'));
      await tester.pump();
      await tester.ensureVisible(find.text('Continue'));
      await tester.pumpAndSettle();
      await tester.tap(find.text('Continue'));
      await tester.pumpAndSettle();

      // Step 3 summary.
      expect(find.text('Moets Since 1965'), findsWidgets);
      expect(find.text('FIT'), findsOneWidget);
      expect(find.text('8:00 PM'), findsOneWidget);
      expect(find.text('2 guests'), findsOneWidget);
      expect(find.text('A la carte'), findsOneWidget);
      expect(find.text('Confirm booking'), findsOneWidget);

      await tester.ensureVisible(find.text('Confirm booking'));
      await tester.pumpAndSettle();
      await tester.tap(find.text('Confirm booking'));
      await tester.pumpAndSettle();

      // Confirmed screen with the new booking id.
      expect(find.text('b-new'), findsOneWidget);
      expect(find.text('Your table is booked'), findsOneWidget);

      // What the flow sent.
      final request = api.lastRequest!;
      expect(request.restaurantId, 'r-moets');
      expect(request.bookingType, 'FIT');
      expect(request.bookingChannel, 'direct');
      expect(request.timeSlot, '20:00');
      expect(request.partySize, 2);
      expect(request.menuMode, 'a_la_carte');
      expect(request.areaPreference, 'indoor');
    });

    testWidgets('a slot taken mid-flow shows the 409 error and re-checks',
        (tester) async {
      final api = FakeBookingApi()
        ..throwOnCreate = 'That time just got booked. Pick another time.';
      await pumpFlow(tester, api);
      await tester.ensureVisible(find.text('Continue'));
      await tester.pumpAndSettle();
      await tester.tap(find.text('Continue'));
      await tester.pumpAndSettle();

      await tester.tap(find.text('FIT'));
      await tester.pumpAndSettle();
      await pickDefaultDate(tester);
      await tester.ensureVisible(find.text('8:00 PM'));
      await tester.pumpAndSettle();
      await tester.tap(find.text('8:00 PM'));
      await tester.pump();
      await tester.ensureVisible(find.text('Continue'));
      await tester.pumpAndSettle();
      await tester.tap(find.text('Continue'));
      await tester.pumpAndSettle();
      await tester.ensureVisible(find.text('Confirm booking'));
      await tester.pumpAndSettle();
      await tester.tap(find.text('Confirm booking'));
      await tester.pumpAndSettle();

      expect(find.text('That time just got booked. Pick another time.'),
          findsOneWidget);
      // Back on step 2 so the guest can pick another time.
      expect(find.text('Step 2 of 3 — Pick type, date and time'),
          findsOneWidget);
    });
  });
}
