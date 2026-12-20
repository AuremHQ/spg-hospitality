import 'dart:convert';
import 'dart:math';

import 'package:shared_preferences/shared_preferences.dart';

import 'api_service.dart';

/// The four user types — the roles ARE the user types (blueprint §3).
enum OnboardingRole { guide, driver, company, guest }

extension OnboardingRoleLabel on OnboardingRole {
  String get label {
    switch (this) {
      case OnboardingRole.guide:
        return 'Guide';
      case OnboardingRole.driver:
        return 'Driver';
      case OnboardingRole.company:
        return 'Company';
      case OnboardingRole.guest:
        return 'Guest';
    }
  }

  /// Role-card photo bundled with the app.
  String get photoAsset {
    switch (this) {
      case OnboardingRole.guide:
        return 'assets/role-photos/guide-india-gate.jpg';
      case OnboardingRole.driver:
        return 'assets/role-photos/driver-flyover.jpg';
      case OnboardingRole.company:
        return 'assets/role-photos/company-towers.png';
      case OnboardingRole.guest:
        return 'assets/role-photos/guest-tourist.jpg';
    }
  }

  String get tagline {
    switch (this) {
      case OnboardingRole.guide:
        return 'Show Delhi to visitors';
      case OnboardingRole.driver:
        return 'Drive guests around Delhi';
      case OnboardingRole.company:
        return 'Book for your staff and guests';
      case OnboardingRole.guest:
        return 'Book tables and hotel stays';
    }
  }
}

/// One onboarding profile, as the user filled it on the role card.
/// Saved on-device always; sent to the backend only where an
/// endpoint exists (driver/guide — see [OnboardingService]).
class OnboardingProfile {
  const OnboardingProfile({
    required this.role,
    required this.firstName,
    required this.surname,
    required this.phone,
    this.email,
    this.languages = const <String>[],
    this.area,
    this.vehicleReg,
    this.vehicleCategory,
    this.companyName,
    this.managerName,
    this.contactPhone,
    this.country,
  });

  factory OnboardingProfile.fromJson(Map<String, dynamic> json) {
    return OnboardingProfile(
      role: OnboardingRole.values.firstWhere(
        (r) => r.name == json['role'],
        orElse: () => OnboardingRole.guest,
      ),
      firstName: json['firstName'] as String? ?? '',
      surname: json['surname'] as String? ?? '',
      phone: json['phone'] as String? ?? '',
      email: json['email'] as String?,
      languages: (json['languages'] as List?)
              ?.map((e) => e.toString())
              .toList() ??
          const <String>[],
      area: json['area'] as String?,
      vehicleReg: json['vehicleReg'] as String?,
      vehicleCategory: json['vehicleCategory'] as String?,
      companyName: json['companyName'] as String?,
      managerName: json['managerName'] as String?,
      contactPhone: json['contactPhone'] as String?,
      country: json['country'] as String?,
    );
  }

  final OnboardingRole role;
  final String firstName;
  final String surname;

  /// 10-digit Indian mobile, no +91 prefix.
  final String phone;
  final String? email;

  // Guide.
  final List<String> languages;
  final String? area;

  // Driver.
  final String? vehicleReg;
  final String? vehicleCategory;

  // Company.
  final String? companyName;
  final String? managerName;
  final String? contactPhone;
  final String? country;

  String get fullName => '$firstName $surname'.trim();

  Map<String, dynamic> toJson() {
    return <String, dynamic>{
      'role': role.name,
      'firstName': firstName,
      'surname': surname,
      'phone': phone,
      'email': email,
      'languages': languages,
      'area': area,
      'vehicleReg': vehicleReg,
      'vehicleCategory': vehicleCategory,
      'companyName': companyName,
      'managerName': managerName,
      'contactPhone': contactPhone,
      'country': country,
    };
  }

  /// Body for POST /drivers (CreateDriverDto). The vehicle category
  /// has no backend field — it rides in the make field as
  /// "Category — Reg"? No: the DTO has vehicleMake / vehicleModel /
  /// vehicleNumber. The category is the make here (Sedan/SUV/...) and
  /// the registration is the number; the model is left blank because
  /// onboarding does not ask for it. Never invent a field.
  Map<String, dynamic> toDriverBody() {
    return <String, dynamic>{
      'name': fullName,
      'phone': phone,
      'vehicleMake': vehicleCategory,
      'vehicleNumber': vehicleReg,
    };
  }

  /// Body for POST /guides (CreateGuideDto).
  Map<String, dynamic> toGuideBody() {
    return <String, dynamic>{
      'name': fullName,
      'phone': phone,
      'languages': languages,
      'areas': area == null || area!.isEmpty ? <String>[] : <String>[area!],
    };
  }

  /// Body for PATCH /users/me (UpdateProfileDto) — the one profile
  /// endpoint for every role. Guest maps to the backend `customer`
  /// role; the other roles share the same name on both sides.
  Map<String, dynamic> toProfileBody() {
    return <String, dynamic>{
      'name': fullName,
      'role': role == OnboardingRole.guest ? 'customer' : role.name,
      'languages': languages,
      'area': area,
      'vehicleReg': vehicleReg,
      'vehicleCategory': vehicleCategory,
      'companyName': companyName,
      'managerName': managerName,
      'contactPhone': contactPhone,
      'country': country,
    };
  }
}

/// What happened when the profile was saved.
class ProfileSaveResult {
  const ProfileSaveResult({required this.backendSaved, required this.note});

  /// True only when a backend endpoint accepted the profile.
  final bool backendSaved;

  /// Plain-language note for the user (shown under Continue).
  final String note;
}

/// The calls the onboarding screen needs, behind an interface so
/// widget tests can inject a fake instead of doing real HTTP.
abstract class OnboardingApi {
  /// Register with a 4–6 digit PIN (POST /auth/register). Guests get
  /// tokens back at once; partners register as pending_approval and
  /// wait for super admin to check their details.
  Future<RegisterResult> registerWithPin({
    required OnboardingProfile profile,
    required String pin,
    required String deviceId,
  });
  Future<ProfileSaveResult> saveProfile(OnboardingProfile profile);
}

/// Default [OnboardingApi]: real PIN registration via [ApiService],
/// profile saved on-device in shared_preferences AND on the backend
/// via PATCH /users/me (the one profile endpoint for every role).
/// The local copy is the fallback only: if the backend save fails,
/// the profile stays on-device and the failure is shown to the user
/// in plain language instead of being hidden.
///
/// After the profile save, a driver/guide profile row is also
/// created best-effort (POST /drivers, POST /guides) so the profile
/// can be verified and listed. That step never blocks onboarding:
/// the user profile itself is already saved by then.
class OnboardingService implements OnboardingApi {
  OnboardingService({ApiService? api}) : _api = api ?? ApiService.instance;

  final ApiService _api;

  static const String _keyProfile = 'spg_onboarding_profile';

  /// Stable per-browser device id, same shape as the sign-in screen.
  /// NOTE: the max is a plain literal, NOT `1 << 32` — on the web
  /// (dart2js/DDC) `1 << 32` evaluates to 0 and Random.nextInt(0)
  /// throws a RangeError, which broke sign-in on web.
  static String newDeviceId() =>
      'web-${Random().nextInt(0x7FFFFFFF).toRadixString(16)}';

  @override
  Future<RegisterResult> registerWithPin({
    required OnboardingProfile profile,
    required String pin,
    required String deviceId,
  }) =>
      _api.registerWithPin(
        phone: profile.phone,
        name: profile.fullName,
        role: profile.role == OnboardingRole.guest
            ? 'customer'
            : profile.role.name,
        pin: pin,
        deviceId: deviceId,
        profile: profile.toProfileBody(),
      );

  @override
  Future<ProfileSaveResult> saveProfile(OnboardingProfile profile) async {
    final prefs = await SharedPreferences.getInstance();
    await prefs.setString(_keyProfile, jsonEncode(profile.toJson()));
    try {
      await _api.updateMyProfile(profile);
    } on ApiException {
      // Local save is the fallback only — and the user is told so
      // plainly instead of being left thinking the save worked.
      return const ProfileSaveResult(
        backendSaved: false,
        note: 'Profile saved on this device only. We could not save it '
            'with SPG — check your connection and try again.',
      );
    }
    // Best effort: create the driver/guide profile row so SPG can
    // verify and list it. A failure here does not undo the save.
    if (profile.role == OnboardingRole.driver) {
      try {
        await _api.createDriverProfile(profile.toDriverBody());
      } on ApiException {
        // Best effort only — the user profile is already saved.
      }
    } else if (profile.role == OnboardingRole.guide) {
      try {
        await _api.createGuideProfile(profile.toGuideBody());
      } on ApiException {
        // Best effort only — the user profile is already saved.
      }
    }
    return ProfileSaveResult(
      backendSaved: true,
      note: 'Your ${profile.role.label.toLowerCase()} profile is saved '
          'with SPG.',
    );
  }

  /// The profile saved on this device, if the user onboarded before.
  static Future<OnboardingProfile?> loadSavedProfile() async {
    final prefs = await SharedPreferences.getInstance();
    final raw = prefs.getString(_keyProfile);
    if (raw == null || raw.isEmpty) return null;
    try {
      final decoded = jsonDecode(raw);
      if (decoded is Map<String, dynamic>) {
        return OnboardingProfile.fromJson(decoded);
      }
    } on FormatException {
      return null;
    }
    return null;
  }
}
