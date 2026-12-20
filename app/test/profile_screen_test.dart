import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:qr_flutter/qr_flutter.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:spg_hospitality/design_tokens.dart';
import 'package:spg_hospitality/models/user_profile_model.dart';
import 'package:spg_hospitality/screens/profile_screen.dart';

import 'fake_profile_api.dart';

Widget _wrap(Widget child) {
  return MaterialApp(theme: SpgTokens.theme, home: child);
}

void main() {
  group('ProfileScreen (Item 2)', () {
    setUp(() {
      SharedPreferences.setMockInitialValues(<String, Object>{});
    });

    testWidgets('guide profile shows languages, area, QR and no reviews',
        (tester) async {
      final api = FakeProfileApi();
      await tester.pumpWidget(_wrap(ProfileScreen(profileApi: api)));
      await tester.pumpAndSettle();
      expect(find.text('Asha Guide'), findsOneWidget);
      expect(find.text('Guide'), findsOneWidget);
      expect(find.text('Languages: English, Hindi'), findsOneWidget);
      expect(find.text('Area: Mehrauli'), findsOneWidget);
      expect(find.byType(QrImageView), findsOneWidget);
      // The QR encodes the guide profile URL (asserted on the model
      // in user_profile_model_test.dart — QrImageView exposes no
      // data getter).
      expect(
        api.profile.profileUrl,
        'https://app.spghospitality.com/guides/g-1',
      );
      // Honest empty state — no fake reviews.
      expect(find.text('No reviews yet.'), findsOneWidget);
    });

    testWidgets('driver profile shows the vehicle', (tester) async {
      final api = FakeProfileApi(
        profile: const UserProfile(
          id: 'u-2',
          name: 'Raj Driver',
          phone: '+91 98XXXXXX10',
          role: 'driver',
          vehicleReg: 'DL1A1234',
          vehicleCategory: 'Sedan',
          driverId: 'd-9',
        ),
      );
      await tester.pumpWidget(_wrap(ProfileScreen(profileApi: api)));
      await tester.pumpAndSettle();
      expect(find.text('Raj Driver'), findsOneWidget);
      expect(find.text('Driver'), findsOneWidget);
      expect(
        find.text('Vehicle registration: DL1A1234'),
        findsOneWidget,
      );
      expect(find.text('Vehicle category: Sedan'), findsOneWidget);
      expect(find.byType(QrImageView), findsOneWidget);
      expect(
        api.profile.profileUrl,
        'https://app.spghospitality.com/users/u-2',
      );
    });

    testWidgets('company profile shows company details', (tester) async {
      final api = FakeProfileApi(
        profile: const UserProfile(
          id: 'u-3',
          name: 'Priya Manager',
          role: 'company',
          companyName: 'Acme Travels',
          managerName: 'Priya Manager',
          contactPhone: '+919876543210',
          country: 'India',
        ),
      );
      await tester.pumpWidget(_wrap(ProfileScreen(profileApi: api)));
      await tester.pumpAndSettle();
      expect(find.text('Company: Acme Travels'), findsOneWidget);
      expect(find.text('Manager: Priya Manager'), findsOneWidget);
      expect(find.text('Contact phone: +919876543210'), findsOneWidget);
      expect(find.text('Country: India'), findsOneWidget);
    });

    testWidgets('shows the error state with retry when loading fails',
        (tester) async {
      final api = FakeProfileApi()..throwOnGet = 'Could not load.';
      await tester.pumpWidget(_wrap(ProfileScreen(profileApi: api)));
      await tester.pumpAndSettle();
      expect(find.text('Could not load your profile.'), findsOneWidget);
      expect(find.text('Retry'), findsOneWidget);
    });
  });
}
