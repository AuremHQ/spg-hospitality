import 'package:spg_hospitality/services/api_service.dart';
import 'package:spg_hospitality/services/onboarding_service.dart';

/// In-memory fake of [OnboardingApi] — no HTTP, no backend.
class FakeOnboardingApi implements OnboardingApi {
  /// What registerWithPin returns. Tests set this to a pending
  /// result to cover the partner waiting-for-approval state.
  RegisterResult registerResult = const RegisterResult(
    userId: 'user-1',
    role: 'customer',
    status: 'active',
    signedIn: true,
  );
  OnboardingProfile? lastRegisteredProfile;
  String? lastRegisteredPin;
  OnboardingProfile? lastSavedProfile;
  ProfileSaveResult saveResult = const ProfileSaveResult(
    backendSaved: false,
    note: 'Profile saved on this device.',
  );
  String? throwOnRegister;

  @override
  Future<RegisterResult> registerWithPin({
    required OnboardingProfile profile,
    required String pin,
    required String deviceId,
  }) async {
    if (throwOnRegister != null) throw ApiException(throwOnRegister!);
    lastRegisteredProfile = profile;
    lastRegisteredPin = pin;
    return registerResult;
  }

  @override
  Future<ProfileSaveResult> saveProfile(OnboardingProfile profile) async {
    lastSavedProfile = profile;
    return saveResult;
  }
}
