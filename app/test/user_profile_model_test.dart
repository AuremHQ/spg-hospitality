import 'package:flutter_test/flutter_test.dart';
import 'package:spg_hospitality/models/user_profile_model.dart';

void main() {
  group('UserProfile', () {
    test('parses the backend profile incl. per-role fields', () {
      final profile = UserProfile.fromJson(<String, dynamic>{
        'id': 'u-1',
        'name': 'Asha Guide',
        'phone': '+91 98XXXXXX10',
        'email': 'asha@example.com',
        'role': 'guide',
        'languages': <String>['English', 'Hindi'],
        'area': 'Mehrauli',
        'vehicleReg': null,
        'vehicleCategory': null,
        'companyName': null,
        'managerName': null,
        'contactPhone': null,
        'country': null,
        'driverId': null,
        'guideId': 'g-1',
      });
      expect(profile.id, 'u-1');
      expect(profile.displayName, 'Asha Guide');
      expect(profile.roleLabel, 'Guide');
      expect(profile.isGuide, isTrue);
      expect(profile.languages, <String>['English', 'Hindi']);
      expect(profile.area, 'Mehrauli');
      expect(profile.vehicleReg, isNull);
    });

    test('guide QR link uses the guide profile id', () {
      const profile = UserProfile(
        id: 'u-1',
        name: 'Asha Guide',
        role: 'guide',
        guideId: 'g-1',
      );
      expect(
        profile.profileUrl,
        'https://app.spghospitality.com/guides/g-1',
      );
    });

    test('driver QR link uses the user id', () {
      const profile = UserProfile(
        id: 'u-2',
        name: 'Raj Driver',
        role: 'driver',
        vehicleReg: 'DL1A1234',
        vehicleCategory: 'Sedan',
        driverId: 'd-9',
      );
      expect(
        profile.profileUrl,
        'https://app.spghospitality.com/users/u-2',
      );
      expect(profile.roleLabel, 'Driver');
    });

    test('guest QR link uses the user id', () {
      const profile = UserProfile(id: 'u-3', name: 'Guest One', role: 'customer');
      expect(
        profile.profileUrl,
        'https://app.spghospitality.com/users/u-3',
      );
      expect(profile.roleLabel, 'Guest');
    });

    test('missing name shows "Your profile", missing lists stay empty', () {
      final profile = UserProfile.fromJson(<String, dynamic>{
        'id': 'u-4',
        'role': 'customer',
      });
      expect(profile.displayName, 'Your profile');
      expect(profile.languages, isEmpty);
      expect(profile.area, isNull);
    });
  });
}
