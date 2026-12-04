import 'package:flutter/material.dart';

import '../design_tokens.dart';
import '../models/hotel_model.dart';
import '../services/hotel_api.dart';
import 'hotel_list_screen.dart';

/// Hotel search — Phase 5, blueprint Section 19.11.
///
/// Pick a city/area, check-in date, check-out date and guests, then
/// search. The results open on the hotel list screen. Check-out must
/// be after check-in; both dates must be today or later.
class HotelSearchScreen extends StatefulWidget {
  const HotelSearchScreen({super.key, this.api});

  /// Injected for widget tests; defaults to the real [ApiService].
  /// Passed through to the hotel list screen.
  final HotelApi? api;

  @override
  State<HotelSearchScreen> createState() => _HotelSearchScreenState();
}

class _HotelSearchScreenState extends State<HotelSearchScreen> {
  final _cityController = TextEditingController();
  DateTime? _checkIn;
  DateTime? _checkOut;
  int _guests = 2;
  String? _error;

  @override
  void dispose() {
    _cityController.dispose();
    super.dispose();
  }

  static String _dateKey(DateTime date) {
    final month = date.month.toString().padLeft(2, '0');
    final day = date.day.toString().padLeft(2, '0');
    return '${date.year}-$month-$day';
  }

  static String _dateLabel(DateTime? date, String emptyLabel) {
    if (date == null) return emptyLabel;
    return HotelBooking.dateLabel(_dateKey(date));
  }

  Future<void> _pickCheckIn() async {
    final now = DateTime.now();
    final today = DateTime(now.year, now.month, now.day);
    final picked = await showDatePicker(
      context: context,
      initialDate: _checkIn ?? today.add(const Duration(days: 1)),
      firstDate: today,
      lastDate: now.add(const Duration(days: 365)),
    );
    if (picked == null) return;
    setState(() {
      _checkIn = picked;
      _error = null;
      // A check-out on or before the new check-in is no longer valid.
      if (_checkOut != null && !_checkOut!.isAfter(picked)) {
        _checkOut = null;
      }
    });
  }

  Future<void> _pickCheckOut() async {
    final now = DateTime.now();
    final today = DateTime(now.year, now.month, now.day);
    final first = _checkIn == null
        ? today.add(const Duration(days: 1))
        : _checkIn!.add(const Duration(days: 1));
    final picked = await showDatePicker(
      context: context,
      initialDate: _checkOut ?? first,
      firstDate: first,
      lastDate: now.add(const Duration(days: 365)),
    );
    if (picked == null) return;
    setState(() {
      _checkOut = picked;
      _error = null;
    });
  }

  void _search() {
    if (_checkIn == null) {
      setState(() => _error = 'Pick a check-in date first.');
      return;
    }
    if (_checkOut == null) {
      setState(() => _error = 'Pick a check-out date first.');
      return;
    }
    if (!_checkOut!.isAfter(_checkIn!)) {
      setState(() => _error = 'Check-out must be after check-in.');
      return;
    }
    final city = _cityController.text.trim();
    Navigator.of(context).push(
      MaterialPageRoute<void>(
        builder: (context) => HotelListScreen(
          city: city.isEmpty ? null : city,
          checkIn: _dateKey(_checkIn!),
          checkOut: _dateKey(_checkOut!),
          guests: _guests,
          api: widget.api,
        ),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('Hotels')),
      body: SingleChildScrollView(
        padding: const EdgeInsets.all(SpgTokens.margin),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            const Text(
              'Find a stay in Delhi',
              style: SpgTokens.headingMedium,
            ),
            const SizedBox(height: SpgTokens.gapSmall),
            const Text(
              'Pick where and when — we show hotels with rooms free '
              'on those dates.',
              style: SpgTokens.bodyMuted,
            ),
            const SizedBox(height: SpgTokens.gapLarge),
            TextField(
              controller: _cityController,
              decoration: const InputDecoration(
                labelText: 'City or area',
                hintText: 'e.g. Connaught Place',
                prefixIcon: Icon(Icons.place_outlined),
              ),
              textInputAction: TextInputAction.done,
              onSubmitted: (_) => _search(),
            ),
            const SizedBox(height: SpgTokens.gapMedium),
            Row(
              children: [
                Expanded(
                  child: OutlinedButton.icon(
                    key: const Key('check-in-picker'),
                    onPressed: _pickCheckIn,
                    icon: const Icon(Icons.calendar_today_outlined),
                    label: Text(_dateLabel(_checkIn, 'Check-in date')),
                  ),
                ),
                const SizedBox(width: SpgTokens.gapSmall),
                Expanded(
                  child: OutlinedButton.icon(
                    key: const Key('check-out-picker'),
                    onPressed: _pickCheckOut,
                    icon: const Icon(Icons.calendar_today_outlined),
                    label: Text(_dateLabel(_checkOut, 'Check-out date')),
                  ),
                ),
              ],
            ),
            const SizedBox(height: SpgTokens.gapMedium),
            Row(
              children: [
                const Expanded(
                  child: Text('Guests', style: SpgTokens.body),
                ),
                IconButton(
                  key: const Key('guests-decrease'),
                  onPressed: _guests > 1
                      ? () => setState(() => _guests -= 1)
                      : null,
                  icon: const Icon(Icons.remove_circle_outline),
                  tooltip: 'Fewer guests',
                ),
                Text('$_guests', style: SpgTokens.headingSmall),
                IconButton(
                  key: const Key('guests-increase'),
                  onPressed: () => setState(() => _guests += 1),
                  icon: const Icon(Icons.add_circle_outline),
                  tooltip: 'More guests',
                ),
              ],
            ),
            if (_error != null) ...[
              const SizedBox(height: SpgTokens.gapMedium),
              Text(
                _error!,
                style: const TextStyle(color: SpgTokens.error, fontSize: 14),
              ),
            ],
            const SizedBox(height: SpgTokens.gapLarge),
            ElevatedButton(
              onPressed: _search,
              child: const Text('Search hotels'),
            ),
          ],
        ),
      ),
    );
  }
}
