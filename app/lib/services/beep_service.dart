import 'dart:async';
import 'dart:js_interop';

import 'package:shared_preferences/shared_preferences.dart';
import 'package:web/web.dart' as web;

/// Foreground two-tone chime, synthesised with the Web Audio API.
/// No audio asset file is shipped. The chime is two short sine tones
/// (~150 ms each): 880 Hz then 1174 Hz.
///
/// Browsers block audio until the user has interacted with the page, so
/// [unlock] must be called from a user gesture (sign-in button tap, first
/// tap anywhere). It plays a silent blip to open the audio context; the
/// real chime is only ever played after that.
///
/// Rules: never beeps when the tab is in the background, and never beeps
/// when the user has turned the switch off (persisted, default ON).
class BeepService {
  BeepService._();

  static final BeepService instance = BeepService._();

  static const String _keyEnabled = 'spg_beep_enabled';

  web.AudioContext? _context;
  bool _unlocked = false;
  bool _enabled = true;
  bool _loaded = false;

  bool get enabled => _enabled;

  Future<void> init() async {
    if (_loaded) return;
    final prefs = await SharedPreferences.getInstance();
    _enabled = prefs.getBool(_keyEnabled) ?? true;
    _loaded = true;
  }

  Future<void> setEnabled(bool value) async {
    _enabled = value;
    final prefs = await SharedPreferences.getInstance();
    await prefs.setBool(_keyEnabled, value);
  }

  /// Call from a user gesture (button tap). Safe to call repeatedly.
  void unlock() {
    if (_unlocked) return;
    try {
      _context ??= web.AudioContext();
      if (_context!.state == 'suspended') {
        unawaited(_context!.resume().toDart);
      }
      // Silent blip: opens the audio path without making a sound.
      _playTone(440, 0.01, 0.0);
      _unlocked = true;
    } catch (_) {
      // Audio is best-effort; a failure here must never break the app.
      _unlocked = false;
    }
  }

  bool get _isForeground {
    try {
      return web.document.visibilityState == 'visible';
    } catch (_) {
      return true;
    }
  }

  /// Plays the two-tone chime if the switch is on and the app is in the
  /// foreground. Silently does nothing otherwise.
  Future<void> playChime() async {
    if (!_enabled || !_isForeground) return;
    if (!_unlocked) unlock();
    if (_context == null) return;
    try {
      if (_context!.state == 'suspended') {
        await _context!.resume().toDart;
      }
      _playTone(880, 0.15, 0.0);
      _playTone(1174, 0.15, 0.16);
    } catch (_) {
      // Best-effort only.
    }
  }

  void _playTone(double frequencyHz, double durationSeconds, double delay) {
    final context = _context;
    if (context == null) return;
    final oscillator = context.createOscillator();
    oscillator.type = 'sine';
    oscillator.frequency.value = frequencyHz;
    final gain = context.createGain();
    gain.gain.value = 0.12;
    oscillator.connect(gain);
    gain.connect(context.destination);
    final startAt = context.currentTime + delay;
    oscillator.start(startAt);
    oscillator.stop(startAt + durationSeconds);
  }
}
