import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:spg_hospitality/design_tokens.dart';
import 'package:spg_hospitality/models/offer_loyalty_model.dart';
import 'package:spg_hospitality/screens/home_screen.dart';
import 'package:spg_hospitality/screens/onboarding_screen.dart';
import 'package:spg_hospitality/services/api_service.dart';
import 'package:spg_hospitality/services/onboarding_service.dart';

import 'fake_offers_api.dart';
import 'fake_onboarding_api.dart';
import 'fake_restaurant_api.dart';

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();

  setUp(() {
    SharedPreferences.setMockInitialValues(<String, Object>{});
  });

  Future<void> pumpOnboarding(
    WidgetTester tester,
    FakeOnboardingApi api,
  ) async {
    // Tall surface: all four role cards and the full expanded form
    // fit without scrolling, so taps and text entry always hit.
    tester.view.physicalSize = const Size(800, 2200);
    tester.view.devicePixelRatio = 1.0;
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetDevicePixelRatio);
    await tester.pumpWidget(
      MaterialApp(
        theme: SpgTokens.theme,
        home: OnboardingScreen(api: api),
        routes: <String, WidgetBuilder>{
          // Home loads the offers feed: inject fakes so this test
          // never does real HTTP (Item 2 — HomeScreen takes
          // OffersApi/RestaurantApi). Empty offers fall back to the
          // seeded banners.
          '/home': (context) => HomeScreen(
                offersApi: FakeOffersApi(offers: const <Offer>[]),
                restaurantApi: FakeRestaurantApi(),
              ),
          '/signin': (context) => const Scaffold(body: Text('Sign in')),
        },
      ),
    );
    await tester.pumpAndSettle();
  }

  Future<void> fillGuestForm(WidgetTester tester) async {
    await tester.enterText(find.byType(TextFormField).at(0), 'Aarav');
    await tester.enterText(find.byType(TextFormField).at(1), 'Sharma');
    await tester.enterText(find.byType(TextFormField).at(2), '98765 43210');
  }

  group('OnboardingScreen role cards', () {
    testWidgets('shows all four role cards', (tester) async {
      final api = FakeOnboardingApi();
      await pumpOnboarding(tester, api);

      expect(find.text('I am a…'), findsOneWidget);
      expect(find.text('Guide'), findsOneWidget);
      expect(find.text('Driver'), findsOneWidget);
      expect(find.text('Company'), findsOneWidget);
      expect(find.text('Guest'), findsOneWidget);
      expect(find.text('Already joined? Sign in with your number'),
          findsOneWidget);
    });

    testWidgets('tapping Guest expands the full-screen card',
        (tester) async {
      final api = FakeOnboardingApi();
      await pumpOnboarding(tester, api);

      await tester.tap(find.text('Guest'));
      await tester.pumpAndSettle();

      // The other cards are gone; the form is on this card.
      expect(find.text('Driver'), findsNothing);
      expect(find.text('Company'), findsNothing);
      expect(find.text('Your details'), findsOneWidget);
      expect(find.text('First name'), findsOneWidget);
      expect(find.text('Surname'), findsOneWidget);
      expect(find.text('Mobile number'), findsOneWidget);
      expect(find.text('Set your PIN'), findsOneWidget);
      expect(find.text('Create account'), findsOneWidget);
      // Continue is present but disabled until the PIN is set.
      expect(find.text('Continue'), findsOneWidget);
      final continueButton = tester.widget<ElevatedButton>(
        find.widgetWithText(ElevatedButton, 'Continue'),
      );
      expect(continueButton.onPressed, isNull);
    });

    testWidgets('back arrow returns to the role cards', (tester) async {
      final api = FakeOnboardingApi();
      await pumpOnboarding(tester, api);

      await tester.tap(find.text('Guide'));
      await tester.pumpAndSettle();
      expect(find.text('Your details'), findsOneWidget);

      await tester.tap(find.byIcon(Icons.arrow_back));
      await tester.pumpAndSettle();
      expect(find.text('I am a…'), findsOneWidget);
    });
  });

  group('OnboardingScreen role-specific fields', () {
    testWidgets('Guide card asks languages + area', (tester) async {
      final api = FakeOnboardingApi();
      await pumpOnboarding(tester, api);

      await tester.tap(find.text('Guide'));
      await tester.pumpAndSettle();

      expect(find.text('Languages you guide in'), findsOneWidget);
      expect(find.text('English'), findsOneWidget);
      expect(find.text('Hindi'), findsOneWidget);
      expect(find.text('French'), findsOneWidget);
      expect(find.text('German'), findsOneWidget);
      expect(find.text('Spanish'), findsOneWidget);
      expect(find.text('Area'), findsOneWidget);
      expect(find.text('Vehicle registration number'), findsNothing);
    });

    testWidgets('Driver card asks vehicle reg + category', (tester) async {
      final api = FakeOnboardingApi();
      await pumpOnboarding(tester, api);

      await tester.tap(find.text('Driver'));
      await tester.pumpAndSettle();

      expect(find.text('Vehicle registration number'), findsOneWidget);
      expect(find.text('Vehicle category'), findsOneWidget);
      expect(find.text('Sedan'), findsWidgets);
      expect(find.text('Languages you guide in'), findsNothing);
    });

    testWidgets('Company card asks company + manager + phone + country',
        (tester) async {
      final api = FakeOnboardingApi();
      await pumpOnboarding(tester, api);

      await tester.tap(find.text('Company'));
      await tester.pumpAndSettle();

      expect(find.text('Registered company name'), findsOneWidget);
      expect(find.text('Manager / primary contact name'), findsOneWidget);
      expect(find.text('Contact phone'), findsOneWidget);
      expect(find.text('Country of origin'), findsOneWidget);
    });

    testWidgets('Guest card asks name + mobile only', (tester) async {
      final api = FakeOnboardingApi();
      await pumpOnboarding(tester, api);

      await tester.tap(find.text('Guest'));
      await tester.pumpAndSettle();

      expect(find.text('First name'), findsOneWidget);
      expect(find.text('Mobile number'), findsOneWidget);
      expect(find.text('Vehicle registration number'), findsNothing);
      expect(find.text('Languages you guide in'), findsNothing);
      expect(find.text('Registered company name'), findsNothing);
    });
  });

  group('OnboardingScreen PIN on the same card', () {
    testWidgets('Guest: fill form, set PIN, Continue goes Home',
        (tester) async {
      final api = FakeOnboardingApi();
      await pumpOnboarding(tester, api);

      await tester.tap(find.text('Guest'));
      await tester.pumpAndSettle();
      await fillGuestForm(tester);

      // PIN fields are on the SAME card — no navigation happened.
      expect(find.text('Set your PIN'), findsOneWidget);
      expect(find.text('Confirm PIN'), findsOneWidget);
      expect(find.text('Your details'), findsOneWidget);

      await tester.enterText(
        find.byType(TextFormField).at(4),
        '1234',
      );
      await tester.enterText(
        find.byType(TextFormField).at(5),
        '1234',
      );
      await tester.ensureVisible(find.text('Create account'));
      await tester.tap(find.text('Create account'));
      await tester.pumpAndSettle();
      expect(api.lastRegisteredProfile?.phone, '9876543210');
      expect(api.lastRegisteredProfile?.firstName, 'Aarav');
      expect(api.lastRegisteredPin, '1234');
      expect(find.text('Verified'), findsOneWidget);

      await tester.ensureVisible(find.text('Continue'));
      await tester.tap(find.text('Continue'));
      await tester.pumpAndSettle();
      expect(api.lastSavedProfile?.role, OnboardingRole.guest);
      expect(api.lastSavedProfile?.firstName, 'Aarav');
      expect(api.lastSavedProfile?.phone, '9876543210');
      // Lands on Home.
      expect(find.text('Welcome to SPG'), findsOneWidget);
    });

    testWidgets('Create account with a bad number shows the validation error',
        (tester) async {
      final api = FakeOnboardingApi();
      await pumpOnboarding(tester, api);

      await tester.tap(find.text('Guest'));
      await tester.pumpAndSettle();
      await tester.enterText(find.byType(TextFormField).at(0), 'Aarav');
      await tester.enterText(find.byType(TextFormField).at(1), 'Sharma');
      await tester.enterText(find.byType(TextFormField).at(2), '12345');

      await tester.tap(find.text('Create account'));
      await tester.pumpAndSettle();
      expect(api.lastRegisteredProfile, isNull);
      expect(
        find.text('Enter a valid 10-digit Indian mobile number.'),
        findsOneWidget,
      );
    });

    testWidgets('PINs that do not match show an error and do not register',
        (tester) async {
      final api = FakeOnboardingApi();
      await pumpOnboarding(tester, api);

      await tester.tap(find.text('Guest'));
      await tester.pumpAndSettle();
      await fillGuestForm(tester);
      await tester.enterText(
        find.byType(TextFormField).at(4),
        '1234',
      );
      await tester.enterText(
        find.byType(TextFormField).at(5),
        '5678',
      );

      await tester.tap(find.text('Create account'));
      await tester.pumpAndSettle();
      expect(api.lastRegisteredProfile, isNull);
      expect(
        find.text('The two PINs do not match. Enter the same PIN twice.'),
        findsOneWidget,
      );
      expect(find.text('Verified'), findsNothing);
    });

    testWidgets('Guide needs a language before the account is created',
        (tester) async {
      final api = FakeOnboardingApi();
      await pumpOnboarding(tester, api);

      await tester.tap(find.text('Guide'));
      await tester.pumpAndSettle();
      await tester.enterText(find.byType(TextFormField).at(0), 'Meera');
      await tester.enterText(find.byType(TextFormField).at(1), 'Sharma');
      await tester.enterText(find.byType(TextFormField).at(2), '98765 43210');
      await tester.enterText(find.byType(TextFormField).at(4), 'Old Delhi');

      await tester.tap(find.text('Create account'));
      await tester.pumpAndSettle();
      expect(api.lastRegisteredProfile, isNull);
      expect(
        find.text('Pick at least one language you guide in.'),
        findsOneWidget,
      );

      await tester.tap(find.text('Hindi'));
      await tester.pumpAndSettle();
      await tester.enterText(
        find.byType(TextFormField).at(5),
        '1234',
      );
      await tester.enterText(
        find.byType(TextFormField).at(6),
        '1234',
      );
      await tester.tap(find.text('Create account'));
      await tester.pumpAndSettle();
      expect(api.lastRegisteredProfile?.phone, '9876543210');
    });

    testWidgets('backend error keeps the card open with the message',
        (tester) async {
      final api = FakeOnboardingApi()
        ..throwOnRegister =
            'This mobile number is already registered. Sign in instead.';
      await pumpOnboarding(tester, api);

      await tester.tap(find.text('Guest'));
      await tester.pumpAndSettle();
      await fillGuestForm(tester);
      await tester.enterText(
        find.byType(TextFormField).at(4),
        '1234',
      );
      await tester.enterText(
        find.byType(TextFormField).at(5),
        '1234',
      );
      await tester.ensureVisible(find.text('Create account'));
      await tester.tap(find.text('Create account'));
      await tester.pumpAndSettle();
      expect(
        find.text('This mobile number is already registered. Sign in instead.'),
        findsOneWidget,
      );
      expect(find.text('Verified'), findsNothing);
      final continueButton = tester.widget<ElevatedButton>(
        find.widgetWithText(ElevatedButton, 'Continue'),
      );
      expect(continueButton.onPressed, isNull);
    });

    testWidgets('Partner registration shows the approval note, not Continue',
        (tester) async {
      final api = FakeOnboardingApi()
        ..registerResult = const RegisterResult(
          userId: 'user-2',
          role: 'driver',
          status: 'pending_approval',
          signedIn: false,
        );
      await pumpOnboarding(tester, api);

      await tester.tap(find.text('Driver'));
      await tester.pumpAndSettle();
      await tester.enterText(find.byType(TextFormField).at(0), 'Raj');
      await tester.enterText(find.byType(TextFormField).at(1), 'Kumar');
      await tester.enterText(find.byType(TextFormField).at(2), '98765 43210');
      await tester.enterText(find.byType(TextFormField).at(4), 'DL1A1234');
      await tester.enterText(
        find.byType(TextFormField).at(5),
        '1234',
      );
      await tester.enterText(
        find.byType(TextFormField).at(6),
        '1234',
      );

      await tester.tap(find.text('Create account'));
      await tester.pumpAndSettle();
      expect(api.lastRegisteredProfile?.role, OnboardingRole.driver);
      expect(
        find.textContaining('waiting for SPG approval'),
        findsOneWidget,
      );
      expect(find.text('Verified'), findsNothing);
      // No dead Continue button while waiting for approval — it
      // looked broken. The note and Back button are the way out.
      expect(find.text('Continue'), findsNothing);
      expect(find.text('Back to roles'), findsOneWidget);
    });
  });
}
