import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

import '../design_tokens.dart';
import '../services/api_service.dart';
import '../services/beep_service.dart';
import '../services/notification_socket.dart';
import '../services/onboarding_service.dart';

/// Onboarding — same card (blueprint §3, §19 screens 1–1d, Teji
/// correction Dec 5, 2026: details + PIN on the SAME card).
///
/// Interface 1: four role cards (Guide / Driver / Company / Guest),
/// each with its own photo. Tapping a card hides the others and
/// expands it FULL SCREEN. Interface 2 (same card): the role's
/// profile form AND the login PIN — no separate PIN screen, no
/// separate form screen. Set PIN + Confirm PIN (must match) →
/// Verified tick → Continue → role Home.
///
/// Partners (Guide / Driver / Company) register as pending approval:
/// SPG checks their details first, so after they set a PIN the card
/// shows a "waiting for approval" note instead of Continue.
/// Guests sign in at once and go straight to Home.
///
/// Role-specific Home menus (blueprint §19 screen 2) are not built
/// yet — every role lands on the shared Home for now, and the picked
/// role is saved on-device (see [OnboardingService]).
class OnboardingScreen extends StatefulWidget {
  const OnboardingScreen({super.key, this.api});

  final OnboardingApi? api;

  @override
  State<OnboardingScreen> createState() => _OnboardingScreenState();
}

class _OnboardingScreenState extends State<OnboardingScreen> {
  OnboardingApi get _api => widget.api ?? OnboardingService();

  OnboardingRole? _role;

  final _formKey = GlobalKey<FormState>();
  final _firstNameController = TextEditingController();
  final _surnameController = TextEditingController();
  final _phoneController = TextEditingController();
  final _emailController = TextEditingController();
  final _areaController = TextEditingController();
  final _vehicleRegController = TextEditingController();
  final _companyNameController = TextEditingController();
  final _managerNameController = TextEditingController();
  final _contactPhoneController = TextEditingController();
  final _countryController = TextEditingController();
  final _pinController = TextEditingController();
  final _confirmPinController = TextEditingController();

  final Set<String> _languages = <String>{};
  String _vehicleCategory = 'Sedan';

  bool _registering = false;
  bool _registered = false;
  bool _pendingApproval = false;
  bool _saving = false;
  String? _error;
  String? _saveNote;
  late final String _deviceId = OnboardingService.newDeviceId();

  static const List<String> _languageOptions = <String>[
    'English',
    'Hindi',
    'French',
    'German',
    'Spanish',
  ];

  static const List<String> _vehicleCategories = <String>[
    'Sedan',
    'SUV',
    'Tempo Traveller',
    'Luxury Coach',
  ];

  /// Indian mobile: starts with 6–9, exactly 10 digits.
  static final RegExp _indianMobile = RegExp(r'^[6-9]\d{9}$');

  String get _cleanPhone {
    var value = _phoneController.text.trim();
    value = value.replaceAll(RegExp(r'[\s-]'), '');
    if (value.startsWith('+91')) value = value.substring(3);
    if (value.startsWith('91') && value.length == 12) {
      value = value.substring(2);
    }
    if (value.startsWith('0')) value = value.substring(1);
    return value;
  }

  @override
  void dispose() {
    _firstNameController.dispose();
    _surnameController.dispose();
    _phoneController.dispose();
    _emailController.dispose();
    _areaController.dispose();
    _vehicleRegController.dispose();
    _companyNameController.dispose();
    _managerNameController.dispose();
    _contactPhoneController.dispose();
    _countryController.dispose();
    _pinController.dispose();
    _confirmPinController.dispose();
    super.dispose();
  }

  void _pickRole(OnboardingRole role) {
    setState(() {
      _role = role;
      _error = null;
    });
  }

  void _backToRoles() {
    setState(() {
      _role = null;
      _registered = false;
      _pendingApproval = false;
      _error = null;
      _saveNote = null;
      _pinController.clear();
      _confirmPinController.clear();
    });
  }

  bool _validateRoleFields() {
    if (!(_formKey.currentState?.validate() ?? false)) return false;
    if (_role == OnboardingRole.guide && _languages.isEmpty) {
      setState(() => _error = 'Pick at least one language you guide in.');
      return false;
    }
    return true;
  }

  /// Register with a 4–6 digit PIN. The two PIN fields must match.
  /// Guests sign in at once (Verified tick → Continue → Home);
  /// partners register as pending approval and the card shows the
  /// waiting note instead of Continue.
  Future<void> _register() async {
    if (!_validateRoleFields()) return;
    final pin = _pinController.text.trim();
    final confirmPin = _confirmPinController.text.trim();
    if (pin.length < 4 || pin.length > 6 || int.tryParse(pin) == null) {
      setState(() => _error = 'Enter a PIN of 4 to 6 digits.');
      return;
    }
    if (pin != confirmPin) {
      setState(
        () => _error = 'The two PINs do not match. Enter the same PIN twice.',
      );
      return;
    }
    BeepService.instance.unlock();
    setState(() {
      _registering = true;
      _error = null;
    });
    try {
      final result = await _api.registerWithPin(
        profile: _buildProfile(),
        pin: pin,
        deviceId: _deviceId,
      );
      NotificationSocket.instance.connect();
      if (!mounted) return;
      setState(() {
        if (result.pendingApproval) {
          _pendingApproval = true;
        } else {
          _registered = true;
        }
      });
    } on ApiException catch (e) {
      if (mounted) setState(() => _error = e.message);
    } on Object {
      if (mounted) {
        setState(
          () => _error = 'No connection. Check your internet and try again.',
        );
      }
    } finally {
      if (mounted) setState(() => _registering = false);
    }
  }

  OnboardingProfile _buildProfile() {
    final role = _role ?? OnboardingRole.guest;
    return OnboardingProfile(
      role: role,
      firstName: _firstNameController.text.trim(),
      surname: _surnameController.text.trim(),
      phone: _cleanPhone,
      email: _emailController.text.trim().isEmpty
          ? null
          : _emailController.text.trim(),
      languages: _languages.toList(),
      area: _areaController.text.trim().isEmpty
          ? null
          : _areaController.text.trim(),
      vehicleReg: _vehicleRegController.text.trim().isEmpty
          ? null
          : _vehicleRegController.text.trim(),
      vehicleCategory:
          role == OnboardingRole.driver ? _vehicleCategory : null,
      companyName: _companyNameController.text.trim().isEmpty
          ? null
          : _companyNameController.text.trim(),
      managerName: _managerNameController.text.trim().isEmpty
          ? null
          : _managerNameController.text.trim(),
      contactPhone: _contactPhoneController.text.trim().isEmpty
          ? null
          : _contactPhoneController.text.trim(),
      country: _countryController.text.trim().isEmpty
          ? null
          : _countryController.text.trim(),
    );
  }

  Future<void> _continue() async {
    if (!_registered) return;
    setState(() {
      _saving = true;
      _error = null;
    });
    try {
      final result = await _api.saveProfile(_buildProfile());
      if (!mounted) return;
      setState(() => _saveNote = result.note);
      Navigator.of(context).pushReplacementNamed('/home');
    } on Object {
      if (mounted) {
        setState(
          () => _error = 'Could not save your profile. Try again.',
        );
      }
    } finally {
      if (mounted) setState(() => _saving = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final role = _role;
    if (role == null) return _buildRoleCards();
    return _buildExpandedCard(role);
  }

  Widget _buildRoleCards() {
    return Scaffold(
      appBar: AppBar(
        leading: Padding(
          padding: const EdgeInsets.only(left: 12, top: 8, bottom: 8),
          child: Image.asset(
            'assets/spg-logo-mark.png',
            errorBuilder: (context, error, stackTrace) =>
                const Icon(Icons.account_balance_outlined),
          ),
        ),
        title: const Text('Join SPG'),
      ),
      body: SingleChildScrollView(
        padding: const EdgeInsets.all(SpgTokens.margin),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            const Text('I am a…', style: SpgTokens.headingLarge),
            const SizedBox(height: SpgTokens.gapSmall),
            const Text(
              'Pick who you are. Your details and your PIN stay on the '
              'same card — nothing else to fill in later.',
              style: SpgTokens.bodyMuted,
            ),
            const SizedBox(height: SpgTokens.gapMedium),
            for (final role in OnboardingRole.values) ...[
              _RoleCard(
                role: role,
                onTap: () => _pickRole(role),
              ),
              const SizedBox(height: SpgTokens.gapMedium),
            ],
            TextButton(
              onPressed: () {
                Navigator.of(context).pushReplacementNamed('/signin');
              },
              child: const Text('Already joined? Sign in with your number'),
            ),
          ],
        ),
      ),
    );
  }

  Widget _buildExpandedCard(OnboardingRole role) {
    return Scaffold(
      appBar: AppBar(
        leading: IconButton(
          icon: const Icon(Icons.arrow_back),
          tooltip: 'Back to roles',
          onPressed: _backToRoles,
        ),
        title: Text(role.label),
      ),
      body: SingleChildScrollView(
        child: Form(
          key: _formKey,
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              Stack(
                children: [
                  Image.asset(
                    role.photoAsset,
                    height: 180,
                    width: double.infinity,
                    fit: BoxFit.cover,
                    errorBuilder: (context, error, stackTrace) =>
                        Container(
                      height: 180,
                      color: SpgTokens.navy,
                      alignment: Alignment.center,
                      child: Text(
                        role.label,
                        style: SpgTokens.headingLarge.copyWith(
                          color: SpgTokens.surface,
                        ),
                      ),
                    ),
                  ),
                  Positioned(
                    left: 16,
                    bottom: 12,
                    child: Container(
                      padding: const EdgeInsets.symmetric(
                        horizontal: 10,
                        vertical: 4,
                      ),
                      decoration: BoxDecoration(
                        color: SpgTokens.navy,
                        borderRadius: BorderRadius.circular(8),
                      ),
                      child: Text(
                        role.tagline,
                        style: const TextStyle(
                          color: SpgTokens.surface,
                          fontWeight: FontWeight.w600,
                        ),
                      ),
                    ),
                  ),
                ],
              ),
              Padding(
                padding: const EdgeInsets.all(SpgTokens.margin),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    const Text(
                      'Your details',
                      style: SpgTokens.headingMedium,
                    ),
                    const SizedBox(height: SpgTokens.gapMedium),
                    TextFormField(
                      controller: _firstNameController,
                      textCapitalization: TextCapitalization.words,
                      decoration: const InputDecoration(
                        labelText: 'First name',
                      ),
                      validator: (value) {
                        if (value == null || value.trim().isEmpty) {
                          return 'Enter your first name.';
                        }
                        return null;
                      },
                    ),
                    const SizedBox(height: SpgTokens.gapMedium),
                    TextFormField(
                      controller: _surnameController,
                      textCapitalization: TextCapitalization.words,
                      decoration: const InputDecoration(
                        labelText: 'Surname',
                      ),
                      validator: (value) {
                        if (value == null || value.trim().isEmpty) {
                          return 'Enter your surname.';
                        }
                        return null;
                      },
                    ),
                    const SizedBox(height: SpgTokens.gapMedium),
                    if (role == OnboardingRole.company) ...[
                      TextFormField(
                        controller: _companyNameController,
                        textCapitalization: TextCapitalization.words,
                        decoration: const InputDecoration(
                          labelText: 'Registered company name',
                        ),
                        validator: (value) {
                          if (value == null || value.trim().isEmpty) {
                            return 'Enter the registered company name.';
                          }
                          return null;
                        },
                      ),
                      const SizedBox(height: SpgTokens.gapMedium),
                      TextFormField(
                        controller: _managerNameController,
                        textCapitalization: TextCapitalization.words,
                        decoration: const InputDecoration(
                          labelText: 'Manager / primary contact name',
                        ),
                        validator: (value) {
                          if (value == null || value.trim().isEmpty) {
                            return 'Enter the manager name.';
                          }
                          return null;
                        },
                      ),
                      const SizedBox(height: SpgTokens.gapMedium),
                      TextFormField(
                        controller: _contactPhoneController,
                        keyboardType: TextInputType.phone,
                        inputFormatters: [
                          FilteringTextInputFormatter.allow(
                            RegExp(r'[0-9+\s-]'),
                          ),
                        ],
                        decoration: const InputDecoration(
                          labelText: 'Contact phone',
                        ),
                        validator: (value) {
                          final digits = (value ?? '')
                              .replaceAll(RegExp(r'[^0-9]'), '');
                          if (digits.length < 6) {
                            return 'Enter a valid contact phone number.';
                          }
                          return null;
                        },
                      ),
                      const SizedBox(height: SpgTokens.gapMedium),
                      TextFormField(
                        controller: _countryController,
                        textCapitalization: TextCapitalization.words,
                        decoration: const InputDecoration(
                          labelText: 'Country of origin',
                        ),
                        validator: (value) {
                          if (value == null || value.trim().isEmpty) {
                            return 'Enter the country of origin.';
                          }
                          return null;
                        },
                      ),
                      const SizedBox(height: SpgTokens.gapMedium),
                    ],
                    TextFormField(
                      controller: _phoneController,
                      keyboardType: TextInputType.phone,
                      inputFormatters: [
                        FilteringTextInputFormatter.allow(
                          RegExp(r'[0-9+\s-]'),
                        ),
                        LengthLimitingTextInputFormatter(14),
                      ],
                      decoration: const InputDecoration(
                        labelText: 'Mobile number',
                        hintText: '98765 43210',
                        prefixText: '+91 ',
                      ),
                      validator: (value) {
                        if (!_indianMobile.hasMatch(_cleanPhone)) {
                          return 'Enter a valid 10-digit Indian mobile '
                              'number.';
                        }
                        return null;
                      },
                    ),
                    const SizedBox(height: SpgTokens.gapMedium),
                    TextFormField(
                      controller: _emailController,
                      keyboardType: TextInputType.emailAddress,
                      decoration: const InputDecoration(
                        labelText: 'Email (optional)',
                      ),
                      validator: (value) {
                        final text = value?.trim() ?? '';
                        if (text.isEmpty) return null;
                        if (!text.contains('@') || !text.contains('.')) {
                          return 'Enter a valid email address.';
                        }
                        return null;
                      },
                    ),
                    if (role == OnboardingRole.guide) ...[
                      const SizedBox(height: SpgTokens.gapMedium),
                      const Text(
                        'Languages you guide in',
                        style: SpgTokens.headingSmall,
                      ),
                      const SizedBox(height: SpgTokens.gapSmall),
                      Wrap(
                        spacing: 8,
                        runSpacing: 8,
                        children: [
                          for (final language in _languageOptions)
                            FilterChip(
                              label: Text(language),
                              selected: _languages.contains(language),
                              onSelected: (selected) {
                                setState(() {
                                  if (selected) {
                                    _languages.add(language);
                                  } else {
                                    _languages.remove(language);
                                  }
                                });
                              },
                            ),
                        ],
                      ),
                      const SizedBox(height: SpgTokens.gapMedium),
                      TextFormField(
                        controller: _areaController,
                        textCapitalization: TextCapitalization.words,
                        decoration: const InputDecoration(
                          labelText: 'Area',
                          hintText: 'e.g. Connaught Place / Mehrauli',
                        ),
                        validator: (value) {
                          if (value == null || value.trim().isEmpty) {
                            return 'Enter your operating area.';
                          }
                          return null;
                        },
                      ),
                    ],
                    if (role == OnboardingRole.driver) ...[
                      const SizedBox(height: SpgTokens.gapMedium),
                      TextFormField(
                        controller: _vehicleRegController,
                        textCapitalization: TextCapitalization.characters,
                        decoration: const InputDecoration(
                          labelText: 'Vehicle registration number',
                          hintText: 'e.g. DL1A 1234',
                        ),
                        validator: (value) {
                          if (value == null || value.trim().isEmpty) {
                            return 'Enter the vehicle registration number.';
                          }
                          return null;
                        },
                      ),
                      const SizedBox(height: SpgTokens.gapMedium),
                      DropdownButtonFormField<String>(
                        value: _vehicleCategory,
                        decoration: const InputDecoration(
                          labelText: 'Vehicle category',
                        ),
                        items: [
                          for (final category in _vehicleCategories)
                            DropdownMenuItem<String>(
                              value: category,
                              child: Text(category),
                            ),
                        ],
                        onChanged: (value) {
                          if (value != null) {
                            setState(() => _vehicleCategory = value);
                          }
                        },
                      ),
                    ],
                    const SizedBox(height: SpgTokens.gapLarge),
                    const Text(
                      'Set your PIN',
                      style: SpgTokens.headingMedium,
                    ),
                    const SizedBox(height: SpgTokens.gapSmall),
                    const Text(
                      'Choose a 4 to 6 digit PIN. You will use it to '
                      'sign in. Do not share it with anyone.',
                      style: SpgTokens.bodyMuted,
                    ),
                    const SizedBox(height: SpgTokens.gapMedium),
                    if (!_registered && !_pendingApproval) ...[
                      TextFormField(
                        controller: _pinController,
                        keyboardType: TextInputType.number,
                        obscureText: true,
                        maxLength: 6,
                        inputFormatters: [
                          FilteringTextInputFormatter.digitsOnly,
                          LengthLimitingTextInputFormatter(6),
                        ],
                        style: const TextStyle(
                          fontSize: 24,
                          letterSpacing: 8,
                          fontWeight: FontWeight.w600,
                        ),
                        decoration: const InputDecoration(
                          labelText: 'PIN',
                          hintText: '• • • •',
                          counterText: '',
                        ),
                      ),
                      const SizedBox(height: SpgTokens.gapMedium),
                      TextFormField(
                        controller: _confirmPinController,
                        keyboardType: TextInputType.number,
                        obscureText: true,
                        maxLength: 6,
                        inputFormatters: [
                          FilteringTextInputFormatter.digitsOnly,
                          LengthLimitingTextInputFormatter(6),
                        ],
                        style: const TextStyle(
                          fontSize: 24,
                          letterSpacing: 8,
                          fontWeight: FontWeight.w600,
                        ),
                        decoration: const InputDecoration(
                          labelText: 'Confirm PIN',
                          hintText: '• • • •',
                          counterText: '',
                        ),
                        onFieldSubmitted: (_) => _register(),
                      ),
                      const SizedBox(height: SpgTokens.gapMedium),
                      ElevatedButton(
                        onPressed: _registering ? null : _register,
                        child: _registering
                            ? const SizedBox(
                                height: 20,
                                width: 20,
                                child: CircularProgressIndicator(
                                  strokeWidth: 2,
                                  color: SpgTokens.surface,
                                ),
                              )
                            : const Text('Create account'),
                      ),
                    ],
                    if (_registered)
                      const Row(
                        children: [
                          Icon(
                            Icons.check_circle,
                            color: SpgTokens.success,
                          ),
                          SizedBox(width: 8),
                          Text(
                            'Verified',
                            style: TextStyle(
                              color: SpgTokens.success,
                              fontWeight: FontWeight.w700,
                              fontSize: 16,
                            ),
                          ),
                        ],
                      ),
                    if (_pendingApproval) ...[
                      const Row(
                        children: [
                          Icon(
                            Icons.check_circle,
                            color: SpgTokens.success,
                          ),
                          SizedBox(width: 8),
                          Expanded(
                            child: Text(
                              'Thanks. Your account is waiting for SPG '
                              'approval. We will check your details and '
                              'call you — you can sign in once it is '
                              'approved.',
                              style: TextStyle(
                                color: SpgTokens.success,
                                fontWeight: FontWeight.w600,
                                fontSize: 15,
                              ),
                            ),
                          ),
                        ],
                      ),
                      const SizedBox(height: SpgTokens.gapMedium),
                      OutlinedButton(
                        onPressed: _backToRoles,
                        child: const Text('Back to roles'),
                      ),
                    ],
                    if (_error != null) ...[
                      const SizedBox(height: SpgTokens.gapMedium),
                      Container(
                        padding: const EdgeInsets.all(SpgTokens.margin),
                        decoration: BoxDecoration(
                          color: const Color(0xFFFDF3F2),
                          borderRadius: BorderRadius.circular(
                            SpgTokens.cardRadius,
                          ),
                          border: Border.all(color: SpgTokens.error),
                        ),
                        child: Text(
                          _error!,
                          style: const TextStyle(color: SpgTokens.error),
                        ),
                      ),
                    ],
                    if (_saveNote != null) ...[
                      const SizedBox(height: SpgTokens.gapMedium),
                      Text(_saveNote!, style: SpgTokens.bodyMuted),
                    ],
                    // Partners waiting for approval get the note and
                    // Back button above — no dead Continue button that
                    // looks broken. Continue is for guests who just
                    // registered (and stays visible-but-disabled
                    // before the PIN is set, with the hint below).
                    if (!_pendingApproval) ...[
                      const SizedBox(height: SpgTokens.gapLarge),
                      ElevatedButton(
                        onPressed:
                            _registered && !_saving ? _continue : null,
                        child: _saving
                            ? const SizedBox(
                                height: 20,
                                width: 20,
                                child: CircularProgressIndicator(
                                  strokeWidth: 2,
                                  color: SpgTokens.surface,
                                ),
                              )
                            : const Text('Continue'),
                      ),
                    ],
                    if (!_registered && !_pendingApproval) ...[
                      const SizedBox(height: SpgTokens.gapSmall),
                      const Text(
                        'Set your PIN above to continue.',
                        style: SpgTokens.caption,
                        textAlign: TextAlign.center,
                      ),
                    ],
                    const SizedBox(height: SpgTokens.gapLarge),
                  ],
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

class _RoleCard extends StatelessWidget {
  const _RoleCard({required this.role, required this.onTap});

  final OnboardingRole role;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    return InkWell(
      onTap: onTap,
      borderRadius: BorderRadius.circular(SpgTokens.cardRadius),
      child: Container(
        decoration: SpgTokens.cardDecoration,
        clipBehavior: Clip.antiAlias,
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Image.asset(
              role.photoAsset,
              height: 132,
              fit: BoxFit.cover,
              errorBuilder: (context, error, stackTrace) => Container(
                height: 132,
                color: SpgTokens.navy,
                alignment: Alignment.center,
                child: Text(
                  role.label,
                  style: SpgTokens.headingMedium.copyWith(
                    color: SpgTokens.surface,
                  ),
                ),
              ),
            ),
            Padding(
              padding: const EdgeInsets.all(SpgTokens.margin),
              child: Row(
                children: [
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(role.label, style: SpgTokens.headingMedium),
                        Text(role.tagline, style: SpgTokens.bodyMuted),
                      ],
                    ),
                  ),
                  const Icon(Icons.chevron_right, color: SpgTokens.muted),
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }
}
