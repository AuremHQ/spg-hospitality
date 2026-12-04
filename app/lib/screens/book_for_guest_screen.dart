import 'package:flutter/material.dart';

import '../design_tokens.dart';
import '../models/driver_guide_model.dart';
import '../services/api_service.dart';
import '../services/driver_api.dart';
import 'trip_detail_screen.dart';

/// Book-for-guest flow — Phase 6, blueprint Section 19 item 10.
///
/// The driver/guide books for their guest (or the customer books a
/// driver/guide for a guest): guest name + phone, date/time, pickup +
/// drop (driver) or area + duration (guide). The full price — the
/// driver/guide's fee — is shown before the customer confirms, and the
/// fee is paid direct (UPI in-app, or cash), never on the restaurant
/// bill.
class BookForGuestScreen extends StatefulWidget {
  const BookForGuestScreen({super.key, required this.person, this.api});

  final DriverGuide person;

  /// Injected for widget tests; defaults to the real [ApiService].
  final DriverApi? api;

  @override
  State<BookForGuestScreen> createState() => _BookForGuestScreenState();
}

class _BookForGuestScreenState extends State<BookForGuestScreen> {
  final _formKey = GlobalKey<FormState>();
  final _guestNameController = TextEditingController();
  final _guestPhoneController = TextEditingController();
  final _dateController = TextEditingController();
  final _timeController = TextEditingController(text: '10:00');
  final _pickupController = TextEditingController();
  final _dropController = TextEditingController();
  final _areaController = TextEditingController();
  final _durationController = TextEditingController(text: '120');

  bool _submitting = false;
  String? _error;

  DriverApi get _api => widget.api ?? ApiService.instance;

  @override
  void initState() {
    super.initState();
    final tomorrow = DateTime.now().add(const Duration(days: 1));
    _dateController.text =
        '${tomorrow.year}-${tomorrow.month.toString().padLeft(2, '0')}-${tomorrow.day.toString().padLeft(2, '0')}';
    if (widget.person.areas.isNotEmpty) {
      _areaController.text = widget.person.areas.first;
    }
  }

  @override
  void dispose() {
    _guestNameController.dispose();
    _guestPhoneController.dispose();
    _dateController.dispose();
    _timeController.dispose();
    _pickupController.dispose();
    _dropController.dispose();
    _areaController.dispose();
    _durationController.dispose();
    super.dispose();
  }

  String? _validateDate(String? value) {
    if (value == null || value.isEmpty) return 'Pick a date';
    final parsed = parseCalendarDate(value);
    if (parsed == null) return 'Use yyyy-MM-dd, e.g. 2026-12-20';
    final now = DateTime.now().toUtc();
    final today = DateTime.utc(now.year, now.month, now.day);
    if (parsed.isBefore(today)) return 'Pick today or a later date';
    return null;
  }

  String? _validatePhone(String? value) {
    if (value == null || value.isEmpty) return 'Enter the guest’s phone';
    final digits = value.replaceAll(RegExp(r'\D'), '');
    if (digits.length != 10) return 'Enter a 10-digit phone number';
    return null;
  }

  Future<void> _confirm() async {
    if (!_formKey.currentState!.validate()) return;
    setState(() {
      _submitting = true;
      _error = null;
    });
    final person = widget.person;
    final request = CreateDriverGuideBookingRequest(
      type: person.type,
      driverId: person.isDriver ? person.id : null,
      guideId: person.isGuide ? person.id : null,
      date: _dateController.text.trim(),
      timeSlot: _timeController.text.trim().isEmpty
          ? null
          : _timeController.text.trim(),
      guestName: _guestNameController.text.trim(),
      guestPhone: _guestPhoneController.text.trim(),
      pickupPoint: person.isDriver ? _pickupController.text.trim() : null,
      dropPoint: person.isDriver ? _dropController.text.trim() : null,
      area: person.isGuide ? _areaController.text.trim() : null,
      durationMinutes: person.isGuide
          ? int.tryParse(_durationController.text.trim())
          : null,
    );
    try {
      final booking = await _api.createDriverGuideBooking(request);
      if (!mounted) return;
      Navigator.of(context).pushReplacement(
        MaterialPageRoute<void>(
          builder: (context) => TripDetailScreen(
            booking: booking,
            api: widget.api,
          ),
        ),
      );
    } on ApiException catch (e) {
      if (!mounted) return;
      setState(() {
        _submitting = false;
        _error = e.message;
      });
    } on Object {
      if (!mounted) return;
      setState(() {
        _submitting = false;
        _error = 'No connection. Check your internet and try again.';
      });
    }
  }

  @override
  Widget build(BuildContext context) {
    final person = widget.person;
    return Scaffold(
      appBar: AppBar(
        title: Text('Book ${person.name} for your guest'),
      ),
      body: SingleChildScrollView(
        padding: const EdgeInsets.all(SpgTokens.margin),
        child: Form(
          key: _formKey,
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              Container(
                decoration: SpgTokens.cardDecoration,
                padding: const EdgeInsets.all(SpgTokens.margin),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      '${person.isGuide ? 'Guide' : 'Driver'} fee: ${person.rateLabel}',
                      style: SpgTokens.headingSmall,
                    ),
                    const SizedBox(height: 4),
                    const Text(
                      'This is the full price — shown before you confirm. '
                      'You pay it directly to the driver/guide (their UPI '
                      'in-app, or cash). It is not on the restaurant bill.',
                      style: SpgTokens.bodyMuted,
                    ),
                  ],
                ),
              ),
              const SizedBox(height: SpgTokens.gapMedium),
              TextFormField(
                controller: _guestNameController,
                decoration: const InputDecoration(labelText: 'Guest name'),
                textInputAction: TextInputAction.next,
                validator: (value) => value == null || value.trim().isEmpty
                    ? 'Enter the guest’s name'
                    : null,
              ),
              const SizedBox(height: SpgTokens.gapMedium),
              TextFormField(
                controller: _guestPhoneController,
                decoration: const InputDecoration(
                  labelText: 'Guest phone (10 digits)',
                ),
                keyboardType: TextInputType.phone,
                textInputAction: TextInputAction.next,
                validator: _validatePhone,
              ),
              const SizedBox(height: SpgTokens.gapMedium),
              TextFormField(
                controller: _dateController,
                decoration: const InputDecoration(
                  labelText: 'Date (yyyy-MM-dd)',
                ),
                keyboardType: TextInputType.datetime,
                textInputAction: TextInputAction.next,
                validator: _validateDate,
              ),
              const SizedBox(height: SpgTokens.gapMedium),
              TextFormField(
                controller: _timeController,
                decoration: const InputDecoration(
                  labelText: 'Time (HH:mm)',
                ),
                keyboardType: TextInputType.datetime,
                textInputAction: TextInputAction.next,
                validator: (value) {
                  if (value == null || value.isEmpty) return null;
                  final parts = value.split(':');
                  if (parts.length != 2) return 'Use HH:mm, e.g. 10:00';
                  final hour = int.tryParse(parts[0]);
                  final minute = int.tryParse(parts[1]);
                  if (hour == null ||
                      minute == null ||
                      hour < 0 ||
                      hour > 23 ||
                      minute < 0 ||
                      minute > 59) {
                    return 'Use HH:mm, e.g. 10:00';
                  }
                  return null;
                },
              ),
              if (person.isDriver) ...[
                const SizedBox(height: SpgTokens.gapMedium),
                TextFormField(
                  controller: _pickupController,
                  decoration: const InputDecoration(labelText: 'Pickup point'),
                  textInputAction: TextInputAction.next,
                  validator: (value) =>
                      value == null || value.trim().isEmpty
                          ? 'Enter the pickup point'
                          : null,
                ),
                const SizedBox(height: SpgTokens.gapMedium),
                TextFormField(
                  controller: _dropController,
                  decoration: const InputDecoration(labelText: 'Drop point'),
                  textInputAction: TextInputAction.next,
                  validator: (value) =>
                      value == null || value.trim().isEmpty
                          ? 'Enter the drop point'
                          : null,
                ),
              ],
              if (person.isGuide) ...[
                const SizedBox(height: SpgTokens.gapMedium),
                TextFormField(
                  controller: _areaController,
                  decoration: const InputDecoration(labelText: 'Area'),
                  textInputAction: TextInputAction.next,
                  validator: (value) =>
                      value == null || value.trim().isEmpty
                          ? 'Enter the area'
                          : null,
                ),
                const SizedBox(height: SpgTokens.gapMedium),
                TextFormField(
                  controller: _durationController,
                  decoration: const InputDecoration(
                    labelText: 'Duration (minutes)',
                  ),
                  keyboardType: TextInputType.number,
                  validator: (value) {
                    final minutes = int.tryParse(value ?? '');
                    if (minutes == null || minutes <= 0) {
                      return 'Enter the duration in minutes';
                    }
                    return null;
                  },
                ),
              ],
              if (_error != null) ...[
                const SizedBox(height: SpgTokens.gapMedium),
                Text(_error!, style: const TextStyle(color: SpgTokens.error)),
              ],
              const SizedBox(height: SpgTokens.gapLarge),
              ElevatedButton(
                onPressed: _submitting ? null : _confirm,
                child: Text(
                  _submitting
                      ? 'Booking…'
                      : 'Confirm — ${person.rateLabel}',
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}
