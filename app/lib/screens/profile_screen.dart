import 'package:flutter/material.dart';
import 'package:qr_flutter/qr_flutter.dart';

import '../design_tokens.dart';
import '../models/user_profile_model.dart';
import '../services/api_service.dart';
import '../services/onboarding_service.dart';
import '../services/profile_api.dart';

/// User profile screen (blueprint §19 screen 14; Item 2, Dec 5 2026).
/// Name, role, the per-role details (languages + area for a guide,
/// vehicle for a driver, company details for a company), and the QR
/// code that opens this profile's reviews when scanned.
///
/// The profile comes from GET /users/me; when the backend cannot be
/// reached, the profile saved on this device during onboarding is
/// shown instead and the screen says so. Reviews have no backend
/// endpoint for users/guides yet (the reviews module serves only
/// /restaurants/:id/reviews and /hotels/:id/reviews), so the reviews
/// section honestly says "No reviews yet" — never a fake review.
class ProfileScreen extends StatefulWidget {
  const ProfileScreen({super.key, this.profileApi});

  final ProfileApi? profileApi;

  @override
  State<ProfileScreen> createState() => _ProfileScreenState();
}

class _ProfileScreenState extends State<ProfileScreen> {
  late Future<_LoadedProfile> _future;

  @override
  void initState() {
    super.initState();
    _future = _load();
  }

  Future<_LoadedProfile> _load() async {
    final api = widget.profileApi ?? ApiService.instance;
    try {
      final profile = await api.getMyProfile();
      return _LoadedProfile(profile: profile, fromDevice: false);
    } on ApiException {
      final saved = await OnboardingService.loadSavedProfile();
      if (saved != null) {
        return _LoadedProfile(
          profile: UserProfile(
            id: ApiService.instance.userId ?? '',
            name: saved.fullName,
            phone: saved.phone,
            role: saved.role == OnboardingRole.guest
                ? 'customer'
                : saved.role.name,
            languages: saved.languages,
            area: saved.area,
            vehicleReg: saved.vehicleReg,
            vehicleCategory: saved.vehicleCategory,
            companyName: saved.companyName,
            managerName: saved.managerName,
            contactPhone: saved.contactPhone,
            country: saved.country,
          ),
          fromDevice: true,
        );
      }
      rethrow;
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('My profile')),
      body: FutureBuilder<_LoadedProfile>(
        future: _future,
        builder: (context, snapshot) {
          if (snapshot.connectionState == ConnectionState.waiting) {
            return const Center(child: CircularProgressIndicator());
          }
          if (snapshot.hasError || !snapshot.hasData) {
            return _ErrorState(
              onRetry: () => setState(() => _future = _load()),
            );
          }
          final loaded = snapshot.data!;
          final profile = loaded.profile;
          return SingleChildScrollView(
            padding: const EdgeInsets.all(SpgTokens.margin),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                if (loaded.fromDevice)
                  Container(
                    padding: const EdgeInsets.all(SpgTokens.gapSmall),
                    margin: const EdgeInsets.only(bottom: SpgTokens.gapMedium),
                    decoration: BoxDecoration(
                      color: SpgTokens.cream,
                      borderRadius:
                          BorderRadius.circular(SpgTokens.cardRadius),
                      border: Border.all(color: SpgTokens.goldLight),
                    ),
                    child: const Text(
                      'Showing the profile saved on this device. '
                      'We could not reach SPG to load the latest copy.',
                      style: SpgTokens.bodyMuted,
                    ),
                  ),
                Container(
                  decoration: SpgTokens.cardDecoration,
                  padding: const EdgeInsets.all(SpgTokens.margin),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(profile.displayName, style: SpgTokens.headingMedium),
                      const SizedBox(height: 4),
                      Text(profile.roleLabel, style: SpgTokens.bodyMuted),
                      if (profile.phone != null &&
                          profile.phone!.isNotEmpty) ...[
                        const SizedBox(height: 4),
                        Text(profile.phone!, style: SpgTokens.body),
                      ],
                      if (profile.email != null &&
                          profile.email!.isNotEmpty) ...[
                        const SizedBox(height: 4),
                        Text(profile.email!, style: SpgTokens.body),
                      ],
                      ..._roleRows(profile),
                    ],
                  ),
                ),
                const SizedBox(height: SpgTokens.gapMedium),
                Container(
                  decoration: SpgTokens.cardDecoration,
                  padding: const EdgeInsets.all(SpgTokens.margin),
                  child: Column(
                    children: [
                      const Text(
                        'Share this profile',
                        style: SpgTokens.headingSmall,
                      ),
                      const SizedBox(height: SpgTokens.gapSmall),
                      QrImageView(
                        data: profile.profileUrl,
                        version: QrVersions.auto,
                        size: 180,
                        backgroundColor: SpgTokens.surface,
                      ),
                      const SizedBox(height: SpgTokens.gapSmall),
                      const Text(
                        'Scan to open this profile and leave a review.',
                        style: SpgTokens.bodyMuted,
                        textAlign: TextAlign.center,
                      ),
                    ],
                  ),
                ),
                const SizedBox(height: SpgTokens.gapMedium),
                Container(
                  decoration: SpgTokens.cardDecoration,
                  padding: const EdgeInsets.all(SpgTokens.margin),
                  child: const Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text('Reviews', style: SpgTokens.headingSmall),
                      SizedBox(height: SpgTokens.gapSmall),
                      Text('No reviews yet.', style: SpgTokens.body),
                      SizedBox(height: 4),
                      Text(
                        'Reviews from completed trips and visits will '
                        'appear here.',
                        style: SpgTokens.bodyMuted,
                      ),
                    ],
                  ),
                ),
              ],
            ),
          );
        },
      ),
    );
  }

  List<Widget> _roleRows(UserProfile profile) {
    final rows = <Widget>[];
    void add(String label, String? value) {
      if (value == null || value.isEmpty) return;
      rows.add(const SizedBox(height: SpgTokens.gapSmall));
      rows.add(
        Text('$label: $value', style: SpgTokens.body),
      );
    }

    if (profile.isGuide) {
      if (profile.languages.isNotEmpty) {
        add('Languages', profile.languages.join(', '));
      }
      add('Area', profile.area);
    }
    if (profile.isDriver) {
      add('Vehicle registration', profile.vehicleReg);
      add('Vehicle category', profile.vehicleCategory);
    }
    if (profile.isCompany) {
      add('Company', profile.companyName);
      add('Manager', profile.managerName);
      add('Contact phone', profile.contactPhone);
      add('Country', profile.country);
    }
    return rows;
  }
}

class _LoadedProfile {
  const _LoadedProfile({required this.profile, required this.fromDevice});

  final UserProfile profile;
  final bool fromDevice;
}

class _ErrorState extends StatelessWidget {
  const _ErrorState({required this.onRetry});

  final VoidCallback onRetry;

  @override
  Widget build(BuildContext context) {
    return Center(
      child: Padding(
        padding: const EdgeInsets.all(SpgTokens.margin),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            const Text(
              'Could not load your profile.',
              style: SpgTokens.body,
              textAlign: TextAlign.center,
            ),
            const SizedBox(height: SpgTokens.gapMedium),
            FilledButton(
              onPressed: onRetry,
              child: const Text('Retry'),
            ),
          ],
        ),
      ),
    );
  }
}
