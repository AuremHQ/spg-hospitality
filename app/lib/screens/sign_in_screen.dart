import 'dart:math';

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

import '../design_tokens.dart';
import '../services/api_service.dart';
import '../services/beep_service.dart';
import '../services/notification_socket.dart';

/// Sign-in with phone number + PIN. One screen: the 10-digit mobile
/// and the 4–6 digit PIN the user chose at registration.
/// 5 wrong PINs lock the account for 30 minutes (backend rule);
/// the lock message comes from the backend and is shown as-is.
/// Forgot the PIN? There is no self-service reset — the user calls
/// SPG and an admin resets it after checking who they are.
class SignInScreen extends StatefulWidget {
  const SignInScreen({super.key});

  @override
  State<SignInScreen> createState() => _SignInScreenState();
}

class _SignInScreenState extends State<SignInScreen> {
  final _phoneController = TextEditingController();
  final _pinController = TextEditingController();
  final _formKey = GlobalKey<FormState>();

  bool _signingIn = false;
  String? _error;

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
    _phoneController.dispose();
    _pinController.dispose();
    super.dispose();
  }

  Future<void> _signIn() async {
    if (!_formKey.currentState!.validate()) return;
    final pin = _pinController.text.trim();
    if (pin.length < 4 || pin.length > 6 || int.tryParse(pin) == null) {
      setState(() => _error = 'Enter your 4 to 6 digit PIN.');
      return;
    }
    BeepService.instance.unlock();
    setState(() {
      _signingIn = true;
      _error = null;
    });
    try {
      await ApiService.instance.loginWithPin(
        phone: _cleanPhone,
        pin: pin,
        deviceId: _deviceId,
      );
      NotificationSocket.instance.connect();
      if (!mounted) return;
      Navigator.of(context).pushReplacementNamed('/home');
    } on ApiException catch (e) {
      if (mounted) setState(() => _error = e.message);
    } on Object {
      if (mounted) {
        setState(
          () => _error = 'No connection. Check your internet and try again.',
        );
      }
    } finally {
      if (mounted) setState(() => _signingIn = false);
    }
  }

  /// Stable per-browser device id, kept in memory for this session.
  /// (Phase 0: no fingerprinting — a random id per install is enough for
  /// the backend's deviceId field.)
  /// NOTE: the max is a plain literal, NOT `1 << 32` — on the web
  /// (dart2js/DDC) `1 << 32` evaluates to 0 and Random.nextInt(0)
  /// throws a RangeError, which broke sign-in on web.
  static final String _deviceId =
      'web-${Random().nextInt(0x7FFFFFFF).toRadixString(16)}';

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      body: SafeArea(
        child: SingleChildScrollView(
          padding: const EdgeInsets.all(SpgTokens.gapLarge),
          child: Form(
            key: _formKey,
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                const SizedBox(height: SpgTokens.gapLarge),
                Image.asset(
                  'assets/spg-logo.png',
                  height: 118,
                  errorBuilder: (context, error, stackTrace) => const Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        'SPG',
                        style: TextStyle(
                          fontFamily: SpgTokens.headingFontFamily,
                          fontSize: 44,
                          fontWeight: FontWeight.w700,
                          color: SpgTokens.navy,
                          letterSpacing: 4,
                        ),
                      ),
                      Text(
                        'HOSPITALITY',
                        style: TextStyle(
                          fontSize: 13,
                          fontWeight: FontWeight.w600,
                          color: SpgTokens.gold,
                          letterSpacing: 6,
                        ),
                      ),
                    ],
                  ),
                ),
                const SizedBox(height: SpgTokens.gapLarge),
                const Text('Welcome', style: SpgTokens.headingLarge),
                const SizedBox(height: SpgTokens.gapSmall),
                const Text(
                  'Sign in with your mobile number and PIN to continue.',
                  style: SpgTokens.bodyMuted,
                ),
                const SizedBox(height: SpgTokens.gapLarge),
                TextFormField(
                  controller: _phoneController,
                  keyboardType: TextInputType.phone,
                  inputFormatters: [
                    FilteringTextInputFormatter.allow(RegExp(r'[0-9+\s-]')),
                    LengthLimitingTextInputFormatter(14),
                  ],
                  decoration: const InputDecoration(
                    labelText: 'Mobile number',
                    hintText: '98765 43210',
                    prefixText: '+91 ',
                  ),
                  validator: (value) {
                    if (_indianMobile.hasMatch(_cleanPhone)) return null;
                    return 'Enter a valid 10-digit Indian mobile number.';
                  },
                ),
                const SizedBox(height: SpgTokens.gapMedium),
                TextFormField(
                  controller: _pinController,
                  keyboardType: TextInputType.number,
                  obscureText: true,
                  maxLength: 6,
                  inputFormatters: [
                    FilteringTextInputFormatter.digitsOnly,
                    LengthLimitingTextInputFormatter(6),
                  ],
                  decoration: const InputDecoration(
                    labelText: 'PIN',
                    hintText: '• • • •',
                    counterText: '',
                  ),
                  onFieldSubmitted: (_) => _signIn(),
                ),
                const SizedBox(height: SpgTokens.gapMedium),
                ElevatedButton(
                  onPressed: _signingIn ? null : _signIn,
                  child: _signingIn
                      ? const SizedBox(
                          height: 20,
                          width: 20,
                          child: CircularProgressIndicator(
                            strokeWidth: 2,
                            color: SpgTokens.surface,
                          ),
                        )
                      : const Text('Sign In'),
                ),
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
                    child: Text(_error!, style: const TextStyle(color: SpgTokens.error)),
                  ),
                ],
                const SizedBox(height: SpgTokens.gapLarge),
                const Text(
                  'Forgot your PIN? Call SPG and we will reset it for you.',
                  style: SpgTokens.bodyMuted,
                  textAlign: TextAlign.center,
                ),
                const SizedBox(height: SpgTokens.gapMedium),
                TextButton(
                  onPressed: () {
                    Navigator.of(context)
                        .pushReplacementNamed('/onboarding');
                  },
                  child: const Text('New here? Choose your role to join'),
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}
