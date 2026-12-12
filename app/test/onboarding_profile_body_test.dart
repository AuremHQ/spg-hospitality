import 'package:flutter_test/flutter_test.dart';
import 'package:spg_hospitality/services/onboarding_service.dart';

void main() {
  group('OnboardingProfile.toProfileBody (PATCH /users/me)', () {
    test('guide body carries role, languages and area', () {
      const profile = OnboardingProfile(
        role: OnboardingRole.guide,
        firstName: 'Asha',
        surname: 'Guide',
        phone: '9876543210',
        languages: <String>['English', 'Hindi'],
        area: 'Mehrauli',
      );
      final body = profile.toProfileBody();
      expect(body['role'], 'guide');
      expect(body['name'], 'Asha Guide');
      expect(body['languages'], <String>['English', 'Hindi']);
      expect(body['area'], 'Mehrauli');
    });

    test('driver body carries vehicle fields', () {
      const profile = OnboardingProfile(
        role: OnboardingRole.driver,
        firstName: 'Raj',
        surname: 'Driver',
        phone: '9876543210',
        vehicleReg: 'DL1A1234',
        vehicleCategory: 'Sedan',
      );
      final body = profile.toProfileBody();
      expect(body['role'], 'driver');
      expect(body['vehicleReg'], 'DL1A1234');
      expect(body['vehicleCategory'], 'Sedan');
    });

    test('company body carries company fields', () {
      const profile = OnboardingProfile(
        role: OnboardingRole.company,
        firstName: 'Priya',
        surname: 'Manager',
        phone: '9876543210',
        companyName: 'Acme Travels',
        managerName: 'Priya Manager',
        contactPhone: '9876543210',
        country: 'India',
      );
      final body = profile.toProfileBody();
      expect(body['role'], 'company');
      expect(body['companyName'], 'Acme Travels');
      expect(body['managerName'], 'Priya Manager');
      expect(body['contactPhone'], '9876543210');
      expect(body['country'], 'India');
    });

    test('guest maps to the backend customer role', () {
      const profile = OnboardingProfile(
        role: OnboardingRole.guest,
        firstName: 'Guest',
        surname: 'One',
        phone: '9876543210',
        email: 'guest@example.com',
      );
      final body = profile.toProfileBody();
      expect(body['role'], 'customer');
      expect(body['name'], 'Guest One');
    });
  });
}
