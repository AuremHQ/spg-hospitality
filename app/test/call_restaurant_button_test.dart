import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:spg_hospitality/design_tokens.dart';
import 'package:spg_hospitality/widgets/call_restaurant_button.dart';

import 'fake_call_api.dart';

void main() {
  group('CallRestaurantButton', () {
    const consentWording =
        'This call is being recorded for SPG Hospitality quality '
        '& booking confirmation';

    Future<void> pumpButton(
      WidgetTester tester,
      FakeCallApi api,
      List<String> dialled,
    ) async {
      await tester.pumpWidget(
        MaterialApp(
          theme: SpgTokens.theme,
          home: Scaffold(
            body: CallRestaurantButton(
              restaurantId: 'r-moets',
              restaurantName: 'Moets Since 1965',
              bookingId: 'b-fit-1',
              api: api,
              onDial: dialled.add,
            ),
          ),
        ),
      );
      await tester.pumpAndSettle();
    }

    testWidgets('shows the consent notice first, dials only on accept',
        (tester) async {
      final api = FakeCallApi();
      final dialled = <String>[];
      await pumpButton(tester, api, dialled);

      await tester.tap(find.text('Call restaurant'));
      await tester.pumpAndSettle();

      // The consent notice uses the blueprint's exact wording.
      expect(find.textContaining(consentWording), findsOneWidget);
      expect(dialled, isEmpty);
      expect(api.lastRestaurantId, 'r-moets');
      expect(api.lastBookingId, 'b-fit-1');

      await tester.tap(find.text('Call now'));
      await tester.pumpAndSettle();
      expect(dialled, <String>['+91-11-4000-0001']);
    });

    testWidgets('declining the consent notice dials nothing',
        (tester) async {
      final api = FakeCallApi();
      final dialled = <String>[];
      await pumpButton(tester, api, dialled);

      await tester.tap(find.text('Call restaurant'));
      await tester.pumpAndSettle();
      await tester.tap(find.text('Don\'t call'));
      await tester.pumpAndSettle();

      expect(dialled, isEmpty);
    });

    testWidgets('provider down shows the fallback number as not recorded',
        (tester) async {
      final api = FakeCallApi()..providerDown = true;
      final dialled = <String>[];
      await pumpButton(tester, api, dialled);

      await tester.tap(find.text('Call restaurant'));
      await tester.pumpAndSettle();

      // No recording-consent wording on the fallback path — the call
      // is NOT recorded by SPG.
      expect(find.textContaining(consentWording), findsNothing);
      expect(
        find.textContaining('This call is not recorded by SPG.'),
        findsOneWidget,
      );
      expect(find.textContaining('+91-9811000000'), findsOneWidget);

      await tester.tap(find.text('Call now'));
      await tester.pumpAndSettle();
      expect(dialled, <String>['+91-9811000000']);
    });

    testWidgets('a failed number lookup shows an error, dials nothing',
        (tester) async {
      final api = FakeCallApi()
        ..throwOnRequest = 'Could not get the restaurant number.';
      final dialled = <String>[];
      await pumpButton(tester, api, dialled);

      await tester.tap(find.text('Call restaurant'));
      await tester.pumpAndSettle();

      expect(find.textContaining('Could not get the restaurant number.'),
          findsOneWidget);
      expect(dialled, isEmpty);
    });
  });
}
