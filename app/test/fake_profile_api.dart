import 'package:spg_hospitality/models/user_profile_model.dart';
import 'package:spg_hospitality/services/api_service.dart';
import 'package:spg_hospitality/services/onboarding_service.dart';
import 'package:spg_hospitality/services/profile_api.dart';

/// In-memory fake of [ProfileApi] for widget tests — no HTTP.
class FakeProfileApi implements ProfileApi {
  FakeProfileApi({UserProfile? profile})
      : profile = profile ?? _seedProfile();

  static UserProfile _seedProfile() {
    return const UserProfile(
      id: 'u-1',
      name: 'Asha Guide',
      phone: '+91 98XXXXXX10',
      role: 'guide',
      languages: <String>['English', 'Hindi'],
      area: 'Mehrauli',
      guideId: 'g-1',
    );
  }

  UserProfile profile;

  /// When set, the next call of that kind throws this message.
  String? throwOnGet;
  String? throwOnUpdate;

  OnboardingProfile? lastUpdatedProfile;

  @override
  Future<UserProfile> getMyProfile() async {
    if (throwOnGet != null) throw ApiException(throwOnGet!);
    return profile;
  }

  @override
  Future<UserProfile> updateMyProfile(OnboardingProfile profile) async {
    if (throwOnUpdate != null) throw ApiException(throwOnUpdate!);
    lastUpdatedProfile = profile;
    return this.profile;
  }
}
