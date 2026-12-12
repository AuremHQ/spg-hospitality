import '../models/user_profile_model.dart';
import 'onboarding_service.dart';

/// Profile calls (PATCH /users/me + GET /users/me, blueprint §4,
/// §11). Implemented by [ApiService] — screens depend on this
/// abstraction so widget tests can inject a fake instead of doing
/// real HTTP.
abstract class ProfileApi {
  /// GET /users/me — the signed-in user's profile.
  Future<UserProfile> getMyProfile();

  /// PATCH /users/me — saves the onboarding profile on the backend
  /// for every role. Returns the saved profile.
  Future<UserProfile> updateMyProfile(OnboardingProfile profile);
}
