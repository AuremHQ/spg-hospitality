import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:spg_hospitality/design_tokens.dart';
import 'package:spg_hospitality/screens/help_screen.dart';

void main() {
  group('HelpScreen', () {
    Future<void> pumpHelp(
      WidgetTester tester, {
      List<String>? opened,
    }) async {
      await tester.pumpWidget(
        MaterialApp(
          theme: SpgTokens.theme,
          home: HelpScreen(
            onOpenLink: opened == null ? null : (url) => opened.add(url),
          ),
        ),
      );
      await tester.pumpAndSettle();
    }

    testWidgets('shows support email and the coming-soon number text',
        (tester) async {
      await pumpHelp(tester);

      expect(find.text('Contact support'), findsOneWidget);
      expect(find.text('Sales@spghospitality.com'), findsOneWidget);
      // No support number is configured in tests (and none is
      // hardcoded in the app), so the coming-soon text shows.
      expect(
        find.text('Support number coming soon — email us'),
        findsOneWidget,
      );
      expect(find.text('We aim to reply within 24 hours.'), findsOneWidget);
    });

    testWidgets('shows the most common questions with plain answers',
        (tester) async {
      await pumpHelp(tester);

      // The FAQ is a lazily-built ListView, so each question must be
      // scrolled into view before it exists in the tree.
      Future<void> expectFaq(String question) async {
        await tester.scrollUntilVisible(find.text(question), 200);
        await tester.pumpAndSettle();
        expect(find.text(question), findsOneWidget);
      }

      await expectFaq('How do I book a table?');
      await expectFaq('How do I join a walk-in waitlist?');
      await expectFaq('How do I pay?');
      await expectFaq('Does SPG take a cut of my food bill?');
      await expectFaq('How do I call the restaurant?');
      await expectFaq('How do I pay for a hotel?');
      // The hotel-payment answer says plainly it is not decided yet.
      await tester.scrollUntilVisible(
        find.textContaining('Not decided yet'),
        200,
      );
      await tester.pumpAndSettle();
      expect(find.textContaining('Not decided yet'), findsOneWidget);
      await expectFaq('How do I delete my account and my data?');
    });

    testWidgets('tapping the email opens a mailto link', (tester) async {
      final opened = <String>[];
      await pumpHelp(tester, opened: opened);

      await tester.tap(find.text('Sales@spghospitality.com'));
      await tester.pumpAndSettle();

      expect(opened, <String>['mailto:Sales@spghospitality.com']);
    });

    testWidgets('no phone number is hardcoded anywhere on the screen',
        (tester) async {
      await pumpHelp(tester);

      // The only phone-like text is the coming-soon notice.
      expect(find.textContaining('+91'), findsNothing);
    });
  });
}
