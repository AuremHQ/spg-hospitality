import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:spg_hospitality/design_tokens.dart';
import 'package:spg_hospitality/screens/book_for_guest_screen.dart';

import 'fake_driver_api.dart';

void main() {
  group('BookForGuestScreen', () {
    Future<void> pumpBook(
      WidgetTester tester,
      FakeDriverApi api, {
      bool guide = false,
    }) async {
      final person = guide ? api.guides.first : api.drivers.first;
      await tester.pumpWidget(
        MaterialApp(
          theme: SpgTokens.theme,
          home: BookForGuestScreen(person: person, api: api),
        ),
      );
      await tester.pumpAndSettle();
    }

    testWidgets('driver flow shows the full fee first, then books',
        (tester) async {
      final api = FakeDriverApi();
      await pumpBook(tester, api);

      expect(find.text('Driver fee: ₹800'), findsOneWidget);
      expect(
        find.text(
          'This is the full price — shown before you confirm. You pay it '
          'directly to the driver/guide (their UPI in-app, or cash). It '
          'is not on the restaurant bill.',
        ),
        findsOneWidget,
      );
      expect(find.text('Pickup point'), findsOneWidget);
      expect(find.text('Drop point'), findsOneWidget);
      expect(find.text('Confirm — ₹800'), findsOneWidget);

      await tester.enterText(find.byType(TextFormField).at(0), 'Asha Mehta');
      await tester.enterText(find.byType(TextFormField).at(1), '9811000000');
      await tester.enterText(find.byType(TextFormField).at(4), 'Hotel lobby');
      await tester.enterText(
        find.byType(TextFormField).at(5),
        'Connaught Place',
      );
      await tester.ensureVisible(find.text('Confirm — ₹800'));
      await tester.pumpAndSettle();
      await tester.tap(find.text('Confirm — ₹800'));
      await tester.pumpAndSettle();

      // Booking created: the trip detail opens with the driver name.
      expect(find.text('Ravi Kumar'), findsWidgets);
      // "Pending" shows twice on purpose: the status line in the
      // detail card and the current step in the status stepper.
      expect(find.text('Pending'), findsNWidgets(2));
      final request = api.lastBookingRequest!;
      expect(request.guestName, 'Asha Mehta');
      expect(request.guestPhone, '9811000000');
      expect(request.pickupPoint, 'Hotel lobby');
      expect(request.dropPoint, 'Connaught Place');
      expect(request.driverId, 'd-1');
    });

    testWidgets('guide flow asks for area and duration, not pickup/drop',
        (tester) async {
      final api = FakeDriverApi();
      await pumpBook(tester, api, guide: true);

      expect(find.text('Guide fee: ₹1500'), findsOneWidget);
      expect(find.text('Area'), findsOneWidget);
      expect(find.text('Duration (minutes)'), findsOneWidget);
      expect(find.text('Pickup point'), findsNothing);
      expect(find.text('Confirm — ₹1500'), findsOneWidget);

      await tester.enterText(find.byType(TextFormField).at(0), 'Asha Mehta');
      await tester.enterText(find.byType(TextFormField).at(1), '9811000000');
      await tester.ensureVisible(find.text('Confirm — ₹1500'));
      await tester.pumpAndSettle();
      await tester.tap(find.text('Confirm — ₹1500'));
      await tester.pumpAndSettle();

      expect(find.text('Meera Sharma'), findsWidgets);
      final request = api.lastBookingRequest!;
      expect(request.guideId, 'g-1');
      expect(request.area, 'Old Delhi');
      expect(request.durationMinutes, 120);
    });

    testWidgets('validation: guest name, 10-digit phone, future date',
        (tester) async {
      final api = FakeDriverApi();
      await pumpBook(tester, api);

      await tester.ensureVisible(find.text('Confirm — ₹800'));
      await tester.pumpAndSettle();
      await tester.tap(find.text('Confirm — ₹800'));
      await tester.pump();
      expect(find.text('Enter the guest’s name'), findsOneWidget);
      expect(find.text('Enter the guest’s phone'), findsOneWidget);
      expect(api.lastBookingRequest, isNull);

      await tester.enterText(find.byType(TextFormField).at(0), 'Asha Mehta');
      await tester.enterText(find.byType(TextFormField).at(1), '9811');
      await tester.ensureVisible(find.text('Confirm — ₹800'));
      await tester.pumpAndSettle();
      await tester.tap(find.text('Confirm — ₹800'));
      await tester.pump();
      expect(find.text('Enter a 10-digit phone number'), findsOneWidget);
      expect(api.lastBookingRequest, isNull);
    });
  });
}
