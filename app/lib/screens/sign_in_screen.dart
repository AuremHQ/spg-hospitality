import 'dart:async';
import 'dart:math';

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

import '../design_tokens.dart';
import '../services/api_service.dart';
import '../services/beep_service.dart';
import '../services/notification_socket.dart';

/// Sign-in via OTP. Two steps: phone number, then the 6-digit code.
/// The OTP is valid for 10 minutes (backend rule); resending starts a
/// fresh 10-minute window and a 60-second resend cooldown.
class SignInScreen extends StatefulWidget {
  const SignInScreen({super.key});

  @override
  State<SignInScreen> createState() => _SignInScreenState();
}

class _SignInScreenState extends State<SignInScreen> {
  final _phoneController = TextEditingController();
  final _otpController = TextEditingController();
  final _formKey = GlobalKey<FormState>();

  bool _otpSent = false;
  bool _sending = false;
  bool _verifying = false;
  String? _error;
  int _resendCooldown = 0;
  Timer? _cooldownTimer;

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
    _otpController.dispose();
    _cooldownTimer?.cancel();
    super.dispose();
  }

  void _startCooldown() {
    _cooldownTimer?.cancel();
    setState(() => _resendCooldown = 60);
    _cooldownTimer = Timer.periodic(const Duration(seconds: 1), (timer) {
      if (_resendCooldown <= 1) {
        timer.cancel();
        if (mounted) setState(() => _resendCooldown = 0);
      } else if (mounted) {
        setState(() => _resendCooldown -= 1);
      }
    });
  }

  Future<void> _sendOtp() async {
    if (!_formKey.currentState!.validate()) return;
    BeepService.instance.unlock(); // user gesture: open the audio path
    setState(() {
      _sending = true;
      _error = null;
    });
    try {
      await ApiService.instance.sendOtp(_cleanPhone);
      if (!mounted) return;
      setState(() {
        _otpSent = true;
        _sending = false;
      });
      _startCooldown();
    } on ApiException catch (e) {
      if (mounted) setState(() => _error = e.message);
    } on Object {
      if (mounted) {
        setState(
          () => _error = 'No connection. Check your internet and try again.',
        );
      }
    } finally {
      if (mounted) setState(() => _sending = false);
    }
  }

  Future<void> _verifyOtp() async {
    final otp = _otpController.text.trim();
    if (otp.length != 6 || int.tryParse(otp) == null) {
      setState(() => _error = 'Enter the 6-digit code sent to your phone.');
      return;
    }
    BeepService.instance.unlock();
    setState(() {
      _verifying = true;
      _error = null;
    });
    try {
      await ApiService.instance.verifyOtp(
        phone: _cleanPhone,
        otp: otp,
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
      if (mounted) setState(() => _verifying = false);
    }
  }

  /// Stable per-browser device id, kept in memory for this session.
  /// (Phase 0: no fingerprinting — a random id per install is enough for
  /// the backend's deviceId field.)
  static final String _deviceId =
      'web-${Random().nextInt(1 << 32).toRadixString(16)}';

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
                const Text(
                  'SPG',
                  style: TextStyle(
                    fontFamily: SpgTokens.headingFontFamily,
                    fontSize: 44,
                    fontWeight: FontWeight.w700,
                    color: SpgTokens.navy,
                    letterSpacing: 4,
                  ),
                ),
                const Text(
                  'HOSPITALITY',
                  style: TextStyle(
                    fontSize: 13,
                    fontWeight: FontWeight.w600,
                    color: SpgTokens.gold,
                    letterSpacing: 6,
                  ),
                ),
                const SizedBox(height: SpgTokens.gapLarge),
                Text(
                  _otpSent ? 'Enter your code' : 'Welcome',
                  style: SpgTokens.headingLarge,
                ),
                const SizedBox(height: SpgTokens.gapSmall),
                Text(
                  _otpSent
                      ? 'We sent a 6-digit code to +91 $_cleanPhone. '
                          'It is valid for 10 minutes.'
                      : 'Sign in with your mobile number to continue.',
                  style: SpgTokens.bodyMuted,
                ),
                const SizedBox(height: SpgTokens.gapLarge),
                if (!_otpSent) ...[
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
                  ElevatedButton(
                    onPressed: _sending ? null : _sendOtp,
                    child: _sending
                        ? const SizedBox(
                            height: 20,
                            width: 20,
                            child: CircularProgressIndicator(
                              strokeWidth: 2,
                              color: SpgTokens.surface,
                            ),
                          )
                        : const Text('Send OTP'),
                  ),
                ] else ...[
                  TextFormField(
                    controller: _otpController,
                    keyboardType: TextInputType.number,
                    textAlign: TextAlign.center,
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
                      labelText: '6-digit code',
                      hintText: '• • • • • •',
                      counterText: '',
                    ),
                    onFieldSubmitted: (_) => _verifyOtp(),
                  ),
                  const SizedBox(height: SpgTokens.gapSmall),
                  const Text(
                    'The code expires 10 minutes after it is sent. '
                    'If it expires, tap Resend for a new one.',
                    style: SpgTokens.caption,
                  ),
                  const SizedBox(height: SpgTokens.gapMedium),
                  ElevatedButton(
                    onPressed: _verifying ? null : _verifyOtp,
                    child: _verifying
                        ? const SizedBox(
                            height: 20,
                            width: 20,
                            child: CircularProgressIndicator(
                              strokeWidth: 2,
                              color: SpgTokens.surface,
                            ),
                          )
                        : const Text('Verify & Sign In'),
                  ),
                  const SizedBox(height: SpgTokens.gapMedium),
                  Row(
                    mainAxisAlignment: MainAxisAlignment.center,
                    children: [
                      TextButton(
                        onPressed: _resendCooldown > 0 || _sending
                            ? null
                            : _sendOtp,
                        child: Text(
                          _resendCooldown > 0
                              ? 'Resend code in ${_resendCooldown}s'
                              : 'Resend code',
                        ),
                      ),
                      TextButton(
                        onPressed: () {
                          setState(() {
                            _otpSent = false;
                            _otpController.clear();
                            _error = null;
                          });
                        },
                        child: const Text('Change number'),
                      ),
                    ],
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
                    child: Text(_error!, style: const TextStyle(color: SpgTokens.error)),
                  ),
                ],
              ],
            ),
          ),
        ),
      ),
    );
  }
}
