import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:spg_hospitality/design_tokens.dart';
import 'package:spg_hospitality/widgets/promo_banner_carousel.dart';

Widget _wrap(Widget child) {
  return MaterialApp(
    theme: SpgTokens.theme,
    home: Scaffold(body: child),
    routes: <String, WidgetBuilder>{
      '/discovery': (context) => const Scaffold(body: Text('discovery')),
    },
  );
}

void main() {
  group('PromoBannerCarousel', () {
    testWidgets('renders every seeded banner (real offers only)',
        (tester) async {
      await tester.pumpWidget(
        _wrap(const PromoBannerCarousel(banners: seededPromoBanners)),
      );
      await tester.pump();
      // First banner visible; all four are in the PageView.
      expect(find.text('Moets Since 1965'), findsOneWidget);
      // '15% off' also appears on the pre-built next page (Dramz).
      expect(find.text('15% off'), findsWidgets);
      expect(find.text('Pre-book offer — flat 15% off, booking required.'),
          findsOneWidget);
      // One dot per banner.
      expect(find.byKey(const Key('promo-dot-0')), findsOneWidget);
      expect(find.byKey(const Key('promo-dot-1')), findsOneWidget);
      expect(find.byKey(const Key('promo-dot-2')), findsOneWidget);
      expect(find.byKey(const Key('promo-dot-3')), findsOneWidget);
      // No invented offers: nothing claims a flat discount for all.
      expect(find.textContaining('Flat 25% Guest Discount'), findsNothing);
    });

    testWidgets('seeded banners are exactly the four real seeded offers',
        (tester) async {
      expect(seededPromoBanners.length, 4);
      expect(
        seededPromoBanners.map((b) => '${b.restaurantName} ${b.offerLabel}'),
        <String>[
          'Moets Since 1965 15% off',
          'Dramz Delhi 15% off',
          'Brewtally Honest Brewery 25% off',
          'Brewtally Honest Brewery 15% off',
        ],
      );
    });

    testWidgets('swipe moves to the next banner', (tester) async {
      await tester.pumpWidget(
        _wrap(const PromoBannerCarousel(banners: seededPromoBanners)),
      );
      await tester.pump();
      expect(_dotColor(tester, 0), SpgTokens.gold);
      await tester.fling(
        find.byType(PageView),
        const Offset(-400, 0),
        1000,
      );
      await tester.pumpAndSettle();
      // PageView keeps the previous page built off-screen, so the
      // active dot (not the text) proves which banner is showing.
      expect(_dotColor(tester, 0), SpgTokens.muted);
      expect(_dotColor(tester, 1), SpgTokens.gold);
      expect(find.text('Dramz Delhi'), findsOneWidget);
    });

    testWidgets('auto-rotates to the next banner after 5 seconds',
        (tester) async {
      await tester.pumpWidget(
        _wrap(const PromoBannerCarousel(banners: seededPromoBanners)),
      );
      await tester.pump();
      expect(_dotColor(tester, 0), SpgTokens.gold);
      await tester.pump(const Duration(seconds: 5));
      await tester.pumpAndSettle();
      expect(_dotColor(tester, 0), SpgTokens.muted);
      expect(_dotColor(tester, 1), SpgTokens.gold);
    });

    testWidgets('tapping a banner opens restaurant discovery',
        (tester) async {
      await tester.pumpWidget(
        _wrap(const PromoBannerCarousel(banners: seededPromoBanners)),
      );
      await tester.pump();
      await tester.tap(find.text('Moets Since 1965'));
      await tester.pumpAndSettle();
      expect(find.text('discovery'), findsOneWidget);
    });

    testWidgets('renders nothing when there are no banners',
        (tester) async {
      await tester.pumpWidget(
        _wrap(const PromoBannerCarousel(banners: <PromoBannerData>[])),
      );
      await tester.pump();
      expect(find.byType(PageView), findsNothing);
      expect(find.byKey(const Key('promo-dot-0')), findsNothing);
    });
  });
}

Color? _dotColor(WidgetTester tester, int index) {
  final container = tester.widget<Container>(
    find.byKey(Key('promo-dot-$index')),
  );
  final decoration = container.decoration;
  if (decoration is BoxDecoration) return decoration.color;
  return null;
}
