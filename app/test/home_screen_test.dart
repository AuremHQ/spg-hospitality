import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:spg_hospitality/design_tokens.dart';
import 'package:spg_hospitality/models/offer_loyalty_model.dart';
import 'package:spg_hospitality/screens/coming_soon_screen.dart';
import 'package:spg_hospitality/screens/home_screen.dart';
import 'package:spg_hospitality/services/onboarding_service.dart';

import 'fake_offers_api.dart';
import 'fake_restaurant_api.dart';

Widget _wrap(Widget child) {
  return MaterialApp(
    theme: SpgTokens.theme,
    home: child,
    onGenerateRoute: (settings) {
      if (settings.name == '/coming-soon') {
        final args = settings.arguments;
        final title = args is Map<String, String>
            ? args['title'] ?? 'Coming soon'
            : 'Coming soon';
        final message =
            args is Map<String, String> ? args['message'] : null;
        return MaterialPageRoute<void>(
          builder: (context) =>
              ComingSoonScreen(title: title, message: message),
          settings: settings,
        );
      }
      // Every real route the menus point at: a marker screen.
      return MaterialPageRoute<void>(
        builder: (context) => Scaffold(
          appBar: AppBar(title: Text(settings.name ?? '')),
          body: Text('route ${settings.name}'),
        ),
        settings: settings,
      );
    },
  );
}

OnboardingProfile _profile(OnboardingRole role) {
  return OnboardingProfile(
    role: role,
    firstName: 'Test',
    surname: 'User',
    phone: '9876543210',
  );
}

Future<void> _pumpHome(
  WidgetTester tester,
  OnboardingRole role, {
  FakeOffersApi? offersApi,
  FakeRestaurantApi? restaurantApi,
}) async {
  await tester.pumpWidget(
    _wrap(
      HomeScreen(
        profile: _profile(role),
        offersApi: offersApi ?? FakeOffersApi(offers: const <Offer>[]),
        restaurantApi: restaurantApi ?? FakeRestaurantApi(),
      ),
    ),
  );
  await tester.pumpAndSettle();
}

void main() {
  group('HomeScreen per-role menus (Item 2)', () {
    testWidgets('Guest menu matches the spec', (tester) async {
      await _pumpHome(tester, OnboardingRole.guest);
      for (final item in <String>[
        'Discover restaurants',
        'My bookings',
        'Book a hotel',
        'Offers',
        'Direct bill',
        'Help',
      ]) {
        expect(find.text(item), findsOneWidget);
      }
      expect(find.text('Book for my guest'), findsNothing);
      expect(find.text('My trips'), findsNothing);
    });

    testWidgets('Guide menu matches the spec', (tester) async {
      await _pumpHome(tester, OnboardingRole.guide);
      for (final item in <String>[
        'Book for my guest',
        'Guest bookings',
        'Restaurants for guests',
        'Hotels for guests',
        'My languages & area',
        'My earnings',
      ]) {
        expect(find.text(item), findsOneWidget);
      }
      expect(find.text('Discover restaurants'), findsNothing);
    });

    testWidgets('Driver menu matches the spec', (tester) async {
      await _pumpHome(tester, OnboardingRole.driver);
      for (final item in <String>[
        'My trips',
        'Book for my guest',
        'Guest bookings',
        'Restaurants',
        'Hotels',
        'Vehicle & earnings',
      ]) {
        expect(find.text(item), findsOneWidget);
      }
    });

    testWidgets('Company menu matches the spec', (tester) async {
      await _pumpHome(tester, OnboardingRole.company);
      for (final item in <String>[
        'Book for our guest',
        'Company bookings',
        'Guests & staff',
        'Restaurants',
        'Hotels',
        'Bills & reports',
      ]) {
        expect(find.text(item), findsOneWidget);
      }
    });

    testWidgets('a menu item with no screen opens "Coming soon"',
        (tester) async {
      await _pumpHome(tester, OnboardingRole.guest);
      await tester.ensureVisible(find.text('Direct bill'));
      await tester.pumpAndSettle();
      await tester.tap(find.text('Direct bill'));
      await tester.pumpAndSettle();
      expect(find.text('Direct bill'), findsWidgets);
      expect(find.textContaining('coming soon'), findsOneWidget);
      expect(find.text('Back to Home'), findsOneWidget);
    });

    testWidgets('a menu item with a screen navigates to it',
        (tester) async {
      await _pumpHome(tester, OnboardingRole.guest);
      await tester.tap(find.text('Discover restaurants'));
      await tester.pumpAndSettle();
      expect(find.text('route /discovery'), findsOneWidget);
    });

    testWidgets('profile is reachable from Home', (tester) async {
      await _pumpHome(tester, OnboardingRole.guest);
      await tester.tap(find.byTooltip('My profile'));
      await tester.pumpAndSettle();
      expect(find.text('route /profile'), findsOneWidget);
    });
  });

  group('HomeScreen promo carousel (Item 2)', () {
    testWidgets('shows the live offers feed when it loads', (tester) async {
      final offersApi = FakeOffersApi(
        offers: const <Offer>[
          Offer(
            id: 'o-live',
            restaurantId: 'r-moets',
            restaurantName: 'Moets Since 1965',
            type: 'flat_pct',
            value: 15,
            terms: 'Pre-book offer — flat 15% off, booking required.',
          ),
        ],
      );
      await _pumpHome(
        tester,
        OnboardingRole.guest,
        offersApi: offersApi,
      );
      expect(find.text('Moets Since 1965'), findsOneWidget);
      expect(find.text('15% off'), findsWidgets);
    });

    testWidgets('falls back to the seeded offers when the feed fails',
        (tester) async {
      final offersApi = FakeOffersApi(offers: const <Offer>[])
        ..throwOnOffers = 'Could not load offers.';
      await _pumpHome(
        tester,
        OnboardingRole.guest,
        offersApi: offersApi,
      );
      // Seeded fallback: the real seeded offers, not invented ones.
      expect(find.text('Moets Since 1965'), findsOneWidget);
      expect(find.byKey(const Key('promo-dot-3')), findsOneWidget);
    });
  });
}
