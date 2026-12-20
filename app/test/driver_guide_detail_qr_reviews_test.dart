import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:qr_flutter/qr_flutter.dart';
import 'package:spg_hospitality/design_tokens.dart';
import 'package:spg_hospitality/models/driver_guide_model.dart';
import 'package:spg_hospitality/screens/driver_guide_detail_screen.dart';

import 'fake_driver_api.dart';

void main() {
  group('DriverGuideDetailScreen reviews + QR (PWA lane)', () {
    testWidgets('guide profile shows reviews section + QR code',
        (tester) async {
      final api = FakeDriverApi();
      final person = api.guides.first;
      await tester.pumpWidget(
        MaterialApp(
          theme: SpgTokens.theme,
          home: DriverGuideDetailScreen(person: person, api: api),
        ),
      );
      await tester.pumpAndSettle();

      expect(find.text('Reviews'), findsOneWidget);
      expect(find.text('★ 4.9 average rating · 87 trips completed'),
          findsOneWidget);
      // No fake reviews: honest empty state only.
      expect(
        find.text(
          'No written reviews yet — reviews from completed trips will '
          'appear here.',
        ),
        findsOneWidget,
      );
      expect(find.text('Share this profile'), findsOneWidget);
      expect(find.byType(QrImageView), findsOneWidget);
      expect(
        driverGuideProfileUrl(person),
        'https://app.spghospitality.com/guides/g-1',
      );
      expect(
        find.text('Scan to open this profile and leave a review.'),
        findsOneWidget,
      );
    });

    testWidgets('driver profile QR points at the driver URL', (tester) async {
      final api = FakeDriverApi();
      final person = api.drivers.first;
      await tester.pumpWidget(
        MaterialApp(
          theme: SpgTokens.theme,
          home: DriverGuideDetailScreen(person: person, api: api),
        ),
      );
      await tester.pumpAndSettle();

      expect(find.byType(QrImageView), findsOneWidget);
      expect(
        driverGuideProfileUrl(person),
        'https://app.spghospitality.com/drivers/d-1',
      );
    });

    testWidgets('unrated profile shows the no-rating state', (tester) async {
      const unrated = DriverGuide(
        id: 'g-new',
        type: 'guide',
        name: 'New Guide',
      );
      final api = FakeDriverApi();
      await tester.pumpWidget(
        MaterialApp(
          theme: SpgTokens.theme,
          home: DriverGuideDetailScreen(person: unrated, api: api),
        ),
      );
      await tester.pumpAndSettle();

      expect(find.text('No rating yet.'), findsOneWidget);
    });
  });
}
