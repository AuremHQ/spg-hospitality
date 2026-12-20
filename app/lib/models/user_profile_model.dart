/// The signed-in user's profile, from GET /users/me (blueprint §4,
/// §11; Item 2, Dec 5 2026). Per-role fields are null when they do
/// not apply to the user's role — a Guest has no vehicle, a Driver
/// has no languages. Never invent a value: null stays null.
class UserProfile {
  const UserProfile({
    required this.id,
    this.name,
    this.phone,
    this.email,
    required this.role,
    this.languages = const <String>[],
    this.area,
    this.vehicleReg,
    this.vehicleCategory,
    this.companyName,
    this.managerName,
    this.contactPhone,
    this.country,
    this.driverId,
    this.guideId,
  });

  factory UserProfile.fromJson(Map<String, dynamic> json) {
    return UserProfile(
      id: json['id']?.toString() ?? '',
      name: json['name'] as String?,
      phone: json['phone'] as String?,
      email: json['email'] as String?,
      role: json['role'] as String? ?? 'customer',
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
      driverId: json['driverId']?.toString(),
      guideId: json['guideId']?.toString(),
    );
  }

  final String id;
  final String? name;
  final String? phone;
  final String? email;
  final String role;

  /// Guide: languages spoken.
  final List<String> languages;

  /// Guide: operating area.
  final String? area;

  /// Driver: vehicle registration number.
  final String? vehicleReg;

  /// Driver: vehicle category.
  final String? vehicleCategory;

  /// Company: registered company name.
  final String? companyName;

  /// Company: manager / primary contact name.
  final String? managerName;

  /// Company: contact phone.
  final String? contactPhone;

  /// Company: country of origin.
  final String? country;

  /// Linked driver profile id, when the user has one.
  final String? driverId;

  /// Linked guide profile id, when the user has one.
  final String? guideId;

  bool get isGuide => role == 'guide';
  bool get isDriver => role == 'driver';
  bool get isCompany => role == 'company';

  String get displayName {
    final value = name?.trim() ?? '';
    return value.isEmpty ? 'Your profile' : value;
  }

  String get roleLabel {
    switch (role) {
      case 'guide':
        return 'Guide';
      case 'driver':
        return 'Driver';
      case 'company':
        return 'Company';
      default:
        return 'Guest';
    }
  }

  /// The URL encoded in the profile QR code (blueprint §4, §19):
  /// a guide's QR opens the guide profile, everyone else's opens
  /// the user profile. Scanning it opens that profile's reviews.
  String get profileUrl {
    if (isGuide && guideId != null && guideId!.isNotEmpty) {
      return 'https://app.spghospitality.com/guides/$guideId';
    }
    return 'https://app.spghospitality.com/users/$id';
  }
}
