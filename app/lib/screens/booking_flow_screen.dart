import 'package:flutter/material.dart';

import '../design_tokens.dart';
import '../models/booking_model.dart';
import '../services/api_service.dart';
import '../services/booking_api.dart';
import 'booking_confirmed_screen.dart';

/// Booking flow — Phase 2, blueprint Section 19 item 5.
///
/// Step 1 — "How is the guest coming?" (channel picker, asked FIRST).
/// Step 2 — pick the type (GROUP / FIT) and the details: date, time slot,
/// party size, area, special requests, menu mode (FIT) or group size,
/// contact person, special requests (GROUP). The date/slot picker checks
/// availability live — a slot that just got booked is greyed out at once.
/// Step 3 — confirm summary + "Confirm booking".
///
/// Large-group warning threshold: the blueprint says the threshold is set
/// by super admin; the backend does not publish one yet, so the app uses
/// 10 guests as the default until the admin value arrives.
class BookingFlowScreen extends StatefulWidget {
  const BookingFlowScreen({
    super.key,
    required this.restaurantId,
    required this.restaurantName,
    this.api,
  });

  final String restaurantId;
  final String restaurantName;

  /// Injected for widget tests; defaults to the real [ApiService].
  final BookingApi? api;

  /// Guests above this count get the large-group warning.
  static const int largeGroupThreshold = 10;

  @override
  State<BookingFlowScreen> createState() => _BookingFlowScreenState();
}

class _BookingFlowScreenState extends State<BookingFlowScreen> {
  BookingApi get _api => widget.api ?? ApiService.instance;

  int _step = 0;

  // Step 1 — channel.
  String _channel = 'direct';
  final _guestNameController = TextEditingController();
  final _guestPhoneController = TextEditingController();

  // Step 2 — type + details.
  String? _type; // 'GROUP' | 'FIT'
  DateTime? _date;
  List<TimeSlotAvailability> _slots = <TimeSlotAvailability>[];
  bool _slotsLoading = false;
  String? _slotsError;
  String? _selectedSlot;
  int _partySize = 2;
  int _groupSize = 10;
  String _area = 'indoor';
  String _menuMode = 'a_la_carte';
  final _contactNameController = TextEditingController();
  final _contactPhoneController = TextEditingController();
  final _specialRequestsController = TextEditingController();

  bool _submitting = false;
  String? _error;

  bool get _needsGuestDetails => _channel != 'direct';

  int get _currentSize => _type == 'GROUP' ? _groupSize : _partySize;

  bool get _isLargeGroup =>
      _currentSize > BookingFlowScreen.largeGroupThreshold;

  String get _stepTitle {
    switch (_step) {
      case 0:
        return 'Step 1 of 3 — How is the guest coming?';
      case 1:
        return 'Step 2 of 3 — Pick type, date and time';
      case 2:
      default:
        return 'Step 3 of 3 — Confirm your booking';
    }
  }

  @override
  void dispose() {
    _guestNameController.dispose();
    _guestPhoneController.dispose();
    _contactNameController.dispose();
    _contactPhoneController.dispose();
    _specialRequestsController.dispose();
    super.dispose();
  }

  Future<void> _pickDate() async {
    final now = DateTime.now();
    final picked = await showDatePicker(
      context: context,
      initialDate: _date ?? now.add(const Duration(days: 1)),
      firstDate: DateTime(now.year, now.month, now.day),
      lastDate: now.add(const Duration(days: 60)),
    );
    if (picked == null) return;
    setState(() {
      _date = picked;
      _selectedSlot = null;
    });
    await _loadAvailability();
  }

  Future<void> _loadAvailability() async {
    final date = _date;
    if (date == null) return;
    setState(() {
      _slotsLoading = true;
      _slotsError = null;
    });
    try {
      final slots = await _api.getAvailability(
        restaurantId: widget.restaurantId,
        date: _dateKey(date),
      );
      if (!mounted) return;
      setState(() {
        _slots = slots;
        _slotsLoading = false;
      });
    } on ApiException catch (e) {
      if (!mounted) return;
      setState(() {
        _slotsLoading = false;
        _slotsError = e.message;
      });
    } on Object {
      if (!mounted) return;
      setState(() {
        _slotsLoading = false;
        _slotsError = 'No connection. Check your internet and try again.';
      });
    }
  }

  static String _dateKey(DateTime date) {
    final month = date.month.toString().padLeft(2, '0');
    final day = date.day.toString().padLeft(2, '0');
    return '${date.year}-$month-$day';
  }

  String get _dateLabel {
    final date = _date;
    if (date == null) return 'Pick a date';
    const weekdays = <String>[
      'Mon',
      'Tue',
      'Wed',
      'Thu',
      'Fri',
      'Sat',
      'Sun',
    ];
    const months = <String>[
      'Jan',
      'Feb',
      'Mar',
      'Apr',
      'May',
      'Jun',
      'Jul',
      'Aug',
      'Sep',
      'Oct',
      'Nov',
      'Dec',
    ];
    return '${weekdays[date.weekday - 1]}, ${date.day} '
        '${months[date.month - 1]} ${date.year}';
  }

  bool _validateStep0() {
    if (!_needsGuestDetails) return true;
    if (_guestNameController.text.trim().isEmpty) {
      setState(() => _error = 'Enter the guest name.');
      return false;
    }
    if (_guestPhoneController.text.trim().length < 10) {
      setState(() => _error = 'Enter the guest phone number (10 digits).');
      return false;
    }
    return true;
  }

  bool _validateStep1() {
    if (_type == null) {
      setState(() => _error = 'Pick GROUP or FIT first.');
      return false;
    }
    if (_type == 'GROUP') {
      if (_contactNameController.text.trim().isEmpty) {
        setState(() => _error = 'Enter the group contact person name.');
        return false;
      }
      if (_contactPhoneController.text.trim().length < 10) {
        setState(
          () => _error = 'Enter the group contact phone number (10 digits).',
        );
        return false;
      }
    }
    if (_date == null) {
      setState(() => _error = 'Pick a date first.');
      return false;
    }
    if (_selectedSlot == null) {
      setState(() => _error = 'Pick a time slot first.');
      return false;
    }
    return true;
  }

  void _continue() {
    setState(() => _error = null);
    if (_step == 0) {
      if (!_validateStep0()) return;
      setState(() => _step = 1);
    } else if (_step == 1) {
      if (!_validateStep1()) return;
      setState(() => _step = 2);
    }
  }

  Future<void> _confirmBooking() async {
    final date = _date;
    final slot = _selectedSlot;
    final type = _type;
    if (date == null || slot == null || type == null) return;
    setState(() {
      _submitting = true;
      _error = null;
    });
    final request = CreateBookingRequest(
      restaurantId: widget.restaurantId,
      date: _dateKey(date),
      timeSlot: slot,
      partySize: _currentSize,
      bookingChannel: _channel,
      bookingType: type,
      areaPreference: type == 'FIT' ? _area : null,
      specialRequests: _specialRequestsController.text.trim().isEmpty
          ? null
          : _specialRequestsController.text.trim(),
      menuMode: type == 'FIT' ? _menuMode : null,
      groupContactPerson: type == 'GROUP'
          ? _contactNameController.text.trim()
          : null,
      groupSize: type == 'GROUP' ? _groupSize : null,
      guestName: _needsGuestDetails ? _guestNameController.text.trim() : null,
      guestPhone:
          _needsGuestDetails ? _guestPhoneController.text.trim() : null,
    );
    try {
      final booking = await _api.createBooking(request);
      if (!mounted) return;
      await Navigator.of(context).pushReplacement(
        MaterialPageRoute<void>(
          builder: (context) => BookingConfirmedScreen(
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
        // A 409 means the slot was just taken: go back to the picker
        // and refresh availability so the slot greys out.
        if (e.message.contains('just got booked')) {
          _step = 1;
          _selectedSlot = null;
          _loadAvailability();
        }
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
    return Scaffold(
      appBar: AppBar(title: Text('Book a table — ${widget.restaurantName}')),
      body: SingleChildScrollView(
        padding: const EdgeInsets.all(SpgTokens.margin),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Text(_stepTitle, style: SpgTokens.headingSmall),
            const SizedBox(height: SpgTokens.gapMedium),
            if (_step == 0) _buildChannelStep(),
            if (_step == 1) _buildDetailsStep(),
            if (_step == 2) _buildConfirmStep(),
            if (_error != null) ...[
              const SizedBox(height: SpgTokens.gapMedium),
              Text(
                _error!,
                style: const TextStyle(color: SpgTokens.error, fontSize: 14),
              ),
            ],
            const SizedBox(height: SpgTokens.gapLarge),
            Row(
              children: [
                if (_step > 0)
                  Expanded(
                    child: OutlinedButton(
                      onPressed: _submitting
                          ? null
                          : () => setState(() {
                                _step -= 1;
                                _error = null;
                              }),
                      child: const Text('Back'),
                    ),
                  ),
                if (_step > 0) const SizedBox(width: SpgTokens.gapMedium),
                Expanded(
                  child: ElevatedButton(
                    onPressed: _submitting
                        ? null
                        : (_step == 2 ? _confirmBooking : _continue),
                    child: Text(
                      _submitting
                          ? 'Booking…'
                          : _step == 2
                              ? 'Confirm booking'
                              : 'Continue',
                    ),
                  ),
                ),
              ],
            ),
          ],
        ),
      ),
    );
  }

  Widget _buildChannelStep() {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        const Text(
          'How is the guest coming?',
          style: SpgTokens.headingMedium,
        ),
        const SizedBox(height: SpgTokens.gapSmall),
        const Text(
          'The restaurant sees this on your booking, and SPG uses it '
          'in reports.',
          style: SpgTokens.bodyMuted,
        ),
        const SizedBox(height: SpgTokens.gapMedium),
        _ChannelCard(
          value: 'direct',
          selected: _channel,
          title: 'Direct',
          subtitle: 'Just me / my own party, on my own',
          icon: Icons.person_outlined,
          onTap: () => setState(() => _channel = 'direct'),
        ),
        _ChannelCard(
          value: 'with_driver',
          selected: _channel,
          title: 'With driver',
          subtitle: 'A driver is bringing the guest',
          icon: Icons.drive_eta_outlined,
          onTap: () => setState(() => _channel = 'with_driver'),
        ),
        _ChannelCard(
          value: 'with_guide',
          selected: _channel,
          title: 'With guide',
          subtitle: 'A guide is bringing the guest',
          icon: Icons.tour_outlined,
          onTap: () => setState(() => _channel = 'with_guide'),
        ),
        _ChannelCard(
          value: 'company',
          selected: _channel,
          title: 'Company books for its guest',
          subtitle: 'A company account books for its guest or staff',
          icon: Icons.business_outlined,
          onTap: () => setState(() => _channel = 'company'),
        ),
        if (_needsGuestDetails) ...[
          const SizedBox(height: SpgTokens.gapMedium),
          TextField(
            controller: _guestNameController,
            decoration: const InputDecoration(labelText: 'Guest name'),
            textCapitalization: TextCapitalization.words,
          ),
          const SizedBox(height: SpgTokens.gapMedium),
          TextField(
            controller: _guestPhoneController,
            decoration: const InputDecoration(
              labelText: 'Guest phone number',
              hintText: '10-digit mobile',
            ),
            keyboardType: TextInputType.phone,
          ),
        ],
      ],
    );
  }

  Widget _buildDetailsStep() {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        const Text('GROUP or FIT?', style: SpgTokens.headingMedium),
        const SizedBox(height: SpgTokens.gapMedium),
        Row(
          children: [
            Expanded(
              child: _TypeCard(
                selected: _type == 'GROUP',
                title: 'GROUP',
                subtitle: 'Large party, family function, corporate dinner',
                icon: Icons.groups_outlined,
                onTap: () => setState(() => _type = 'GROUP'),
              ),
            ),
            const SizedBox(width: SpgTokens.gapMedium),
            Expanded(
              child: _TypeCard(
                selected: _type == 'FIT',
                title: 'FIT',
                subtitle: 'Just me / a small party, on my own',
                icon: Icons.person_outlined,
                onTap: () => setState(() => _type = 'FIT'),
              ),
            ),
          ],
        ),
        if (_type == 'GROUP') ...[
          const SizedBox(height: SpgTokens.gapMedium),
          _StepperRow(
            label: 'Group size',
            value: _groupSize,
            onDecrease: _groupSize > 1
                ? () => setState(() => _groupSize -= 1)
                : null,
            onIncrease: () => setState(() => _groupSize += 1),
          ),
          const SizedBox(height: SpgTokens.gapMedium),
          TextField(
            controller: _contactNameController,
            decoration:
                const InputDecoration(labelText: 'Group contact person'),
            textCapitalization: TextCapitalization.words,
          ),
          const SizedBox(height: SpgTokens.gapMedium),
          TextField(
            controller: _contactPhoneController,
            decoration: const InputDecoration(
              labelText: 'Group contact phone',
              hintText: '10-digit mobile',
            ),
            keyboardType: TextInputType.phone,
          ),
          const SizedBox(height: SpgTokens.gapMedium),
          const Text(
            'Group bookings may need restaurant approval first — you '
            'will see "Pending approval" until the restaurant confirms. '
            'A group rate or package and any deposit are confirmed by '
            'the restaurant after you book.',
            style: SpgTokens.bodyMuted,
          ),
        ],
        if (_type == 'FIT') ...[
          const SizedBox(height: SpgTokens.gapMedium),
          _StepperRow(
            label: 'Party size',
            value: _partySize,
            onDecrease: _partySize > 1
                ? () => setState(() => _partySize -= 1)
                : null,
            onIncrease: () => setState(() => _partySize += 1),
          ),
          const SizedBox(height: SpgTokens.gapMedium),
          DropdownButtonFormField<String>(
            value: _area,
            decoration:
                const InputDecoration(labelText: 'Table area'),
            items: const <DropdownMenuItem<String>>[
              DropdownMenuItem(value: 'indoor', child: Text('Indoor')),
              DropdownMenuItem(value: 'rooftop', child: Text('Rooftop')),
              DropdownMenuItem(value: 'bar', child: Text('Bar')),
            ],
            onChanged: (value) {
              if (value != null) setState(() => _area = value);
            },
          ),
          const SizedBox(height: SpgTokens.gapMedium),
          const Text('Menu mode', style: SpgTokens.headingSmall),
          const SizedBox(height: SpgTokens.gapSmall),
          SegmentedButton<String>(
            segments: const <ButtonSegment<String>>[
              ButtonSegment(
                value: 'fixed_price',
                label: Text('Set menu'),
              ),
              ButtonSegment(
                value: 'a_la_carte',
                label: Text('A la carte'),
              ),
            ],
            selected: <String>{_menuMode},
            onSelectionChanged: (selection) {
              setState(() => _menuMode = selection.first);
            },
          ),
        ],
        if (_isLargeGroup) ...[
          const SizedBox(height: SpgTokens.gapMedium),
          Container(
            padding: const EdgeInsets.all(12),
            decoration: BoxDecoration(
              color: SpgTokens.cream,
              borderRadius: BorderRadius.circular(8),
              border: Border.all(color: SpgTokens.goldLight),
            ),
            child: Text(
              'Large party — more than '
              '${BookingFlowScreen.largeGroupThreshold} guests. The '
              'restaurant will confirm that tables can be joined '
              'together for your party.',
              style: SpgTokens.body.copyWith(color: SpgTokens.gold),
            ),
          ),
        ],
        const SizedBox(height: SpgTokens.gapLarge),
        const Text('Date and time', style: SpgTokens.headingSmall),
        const SizedBox(height: SpgTokens.gapSmall),
        OutlinedButton.icon(
          onPressed: _pickDate,
          icon: const Icon(Icons.calendar_today_outlined),
          label: Text(_dateLabel),
        ),
        const SizedBox(height: SpgTokens.gapMedium),
        if (_date == null)
          const Text(
            'Pick a date to see the available time slots.',
            style: SpgTokens.bodyMuted,
          )
        else if (_slotsLoading)
          const Text('Checking availability…', style: SpgTokens.bodyMuted)
        else if (_slotsError != null)
          Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(_slotsError!, style: const TextStyle(
                color: SpgTokens.error,
                fontSize: 14,
              )),
              const SizedBox(height: SpgTokens.gapSmall),
              TextButton(
                onPressed: _loadAvailability,
                child: const Text('Retry'),
              ),
            ],
          )
        else if (_slots.isEmpty)
          const Text(
            'No time slots on this date — pick another date.',
            style: SpgTokens.bodyMuted,
          )
        else
          Wrap(
            spacing: SpgTokens.gapSmall,
            runSpacing: SpgTokens.gapSmall,
            children: [
              for (final slot in _slots)
                ChoiceChip(
                  label: Text(slot.label),
                  selected: _selectedSlot == slot.timeSlot,
                  onSelected: slot.available
                      ? (selected) {
                          if (selected) {
                            setState(
                              () => _selectedSlot = slot.timeSlot,
                            );
                          }
                        }
                      : null,
                ),
            ],
          ),
        const SizedBox(height: SpgTokens.gapMedium),
        TextField(
          controller: _specialRequestsController,
          decoration: InputDecoration(
            labelText: 'Special requests',
            hintText: _type == 'GROUP'
                ? 'Decor, cake, projector…'
                : 'Birthday, window seat, wheelchair access…',
          ),
          maxLines: 2,
        ),
      ],
    );
  }

  Widget _buildConfirmStep() {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Container(
          decoration: SpgTokens.cardDecoration,
          padding: const EdgeInsets.all(SpgTokens.margin),
          child: Column(
            children: [
              _SummaryRow(label: 'Restaurant', value: widget.restaurantName),
              _SummaryRow(
                label: 'How the guest is coming',
                value: _channelLabel(_channel),
              ),
              _SummaryRow(label: 'Type', value: _type ?? ''),
              _SummaryRow(label: 'Date', value: _dateLabel),
              _SummaryRow(
                label: 'Time',
                value: _selectedSlot == null
                    ? ''
                    : Booking.formatTimeSlot(_selectedSlot!),
              ),
              _SummaryRow(
                label: 'Party size',
                value: '$_currentSize guests',
              ),
              if (_type == 'FIT')
                _SummaryRow(
                  label: 'Table area',
                  value: _area[0].toUpperCase() + _area.substring(1),
                ),
              if (_type == 'FIT')
                _SummaryRow(
                  label: 'Menu',
                  value: _menuMode == 'fixed_price'
                      ? 'Set menu (fixed price)'
                      : 'A la carte',
                ),
              if (_type == 'GROUP')
                _SummaryRow(
                  label: 'Group contact',
                  value: _contactNameController.text.trim(),
                ),
              if (_needsGuestDetails)
                _SummaryRow(
                  label: 'Guest',
                  value:
                      '${_guestNameController.text.trim()} '
                      '(${_guestPhoneController.text.trim()})',
                ),
              if (_specialRequestsController.text.trim().isNotEmpty)
                _SummaryRow(
                  label: 'Special requests',
                  value: _specialRequestsController.text.trim(),
                ),
              if (_type == 'GROUP')
                const _SummaryRow(
                  label: 'Price / deposit',
                  value: 'Confirmed by the restaurant after booking',
                ),
            ],
          ),
        ),
        const SizedBox(height: SpgTokens.gapMedium),
        const Text(
          'Cancellation: free until a few hours before your booking — '
          'the restaurant confirms the exact rule on your booking. '
          'FIT bookings confirm instantly; GROUP bookings may need '
          'restaurant approval first.',
          style: SpgTokens.bodyMuted,
        ),
      ],
    );
  }

  String _channelLabel(String channel) {
    switch (channel) {
      case 'with_driver':
        return 'With driver';
      case 'with_guide':
        return 'With guide';
      case 'company':
        return 'Company books for its guest';
      case 'direct':
      default:
        return 'Direct';
    }
  }
}

class _ChannelCard extends StatelessWidget {
  const _ChannelCard({
    required this.value,
    required this.selected,
    required this.title,
    required this.subtitle,
    required this.icon,
    required this.onTap,
  });

  final String value;
  final String selected;
  final String title;
  final String subtitle;
  final IconData icon;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final isSelected = value == selected;
    return Padding(
      padding: const EdgeInsets.only(bottom: SpgTokens.gapSmall),
      child: InkWell(
        onTap: onTap,
        borderRadius: BorderRadius.circular(SpgTokens.cardRadius),
        child: Container(
          decoration: SpgTokens.cardDecoration.copyWith(
            border: Border.all(
              color: isSelected ? SpgTokens.navy : const Color(0xFFE8E2D5),
              width: isSelected ? 2 : 1,
            ),
          ),
          padding: const EdgeInsets.all(SpgTokens.margin),
          child: Row(
            children: [
              Icon(
                icon,
                color: isSelected ? SpgTokens.navy : SpgTokens.muted,
              ),
              const SizedBox(width: SpgTokens.gapMedium),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      title,
                      style: SpgTokens.body.copyWith(
                        fontWeight: FontWeight.w700,
                      ),
                    ),
                    Text(subtitle, style: SpgTokens.bodyMuted),
                  ],
                ),
              ),
              if (isSelected)
                const Icon(Icons.check_circle, color: SpgTokens.navy),
            ],
          ),
        ),
      ),
    );
  }
}

class _TypeCard extends StatelessWidget {
  const _TypeCard({
    required this.selected,
    required this.title,
    required this.subtitle,
    required this.icon,
    required this.onTap,
  });

  final bool selected;
  final String title;
  final String subtitle;
  final IconData icon;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    return InkWell(
      onTap: onTap,
      borderRadius: BorderRadius.circular(SpgTokens.cardRadius),
      child: Container(
        decoration: SpgTokens.cardDecoration.copyWith(
          border: Border.all(
            color: selected ? SpgTokens.navy : const Color(0xFFE8E2D5),
            width: selected ? 2 : 1,
          ),
        ),
        padding: const EdgeInsets.all(SpgTokens.margin),
        child: Column(
          children: [
            Icon(
              icon,
              size: 32,
              color: selected ? SpgTokens.navy : SpgTokens.muted,
            ),
            const SizedBox(height: SpgTokens.gapSmall),
            Text(
              title,
              style: SpgTokens.headingSmall.copyWith(
                color: selected ? SpgTokens.navy : SpgTokens.text,
              ),
            ),
            const SizedBox(height: 4),
            Text(
              subtitle,
              style: SpgTokens.caption,
              textAlign: TextAlign.center,
            ),
          ],
        ),
      ),
    );
  }
}

class _StepperRow extends StatelessWidget {
  const _StepperRow({
    required this.label,
    required this.value,
    required this.onDecrease,
    required this.onIncrease,
  });

  final String label;
  final int value;
  final VoidCallback? onDecrease;
  final VoidCallback onIncrease;

  @override
  Widget build(BuildContext context) {
    return Row(
      children: [
        Expanded(child: Text(label, style: SpgTokens.body)),
        IconButton(
          onPressed: onDecrease,
          icon: const Icon(Icons.remove_circle_outline),
          tooltip: 'Fewer guests',
        ),
        Text(
          '$value',
          style: SpgTokens.headingSmall,
        ),
        IconButton(
          onPressed: onIncrease,
          icon: const Icon(Icons.add_circle_outline),
          tooltip: 'More guests',
        ),
      ],
    );
  }
}

class _SummaryRow extends StatelessWidget {
  const _SummaryRow({required this.label, required this.value});

  final String label;
  final String value;

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.symmetric(vertical: 6),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          SizedBox(
            width: 140,
            child: Text(label, style: SpgTokens.bodyMuted),
          ),
          Expanded(
            child: Text(
              value,
              style: SpgTokens.body.copyWith(fontWeight: FontWeight.w600),
            ),
          ),
        ],
      ),
    );
  }
}
