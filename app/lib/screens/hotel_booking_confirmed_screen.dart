import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

import '../design_tokens.dart';
import '../models/hotel_model.dart';
import '../services/api_service.dart';
import '../services/hotel_api.dart';
import 'i_paid_screen.dart';

/// Hotel booking confirmed screen — Phase 5, blueprint Section 19.11
/// + Section 8.
///
/// Shows the booking ID big and easy to copy, hotel, room, dates,
/// guests, rooms, total and status, the cancellation policy, and
/// buttons: "I paid" (the existing I-paid flow, hotel mode — pay the
/// hotel's own QR at check-in/check-out, then record amount + UTR),
/// "Cancel booking" (per the hotel's policy) and "My bookings".
///
/// No payment gateway is built here: Option A (QR-direct, blueprint
/// Section 8) is assumed until Teji picks A vs B.
class HotelBookingConfirmedScreen extends StatefulWidget {
  const HotelBookingConfirmedScreen({
    super.key,
    required this.booking,
    this.hotel,
    this.room,
    this.api,
  });

  final HotelBooking booking;

  /// Hotel as known from the booking flow; used for the name, address
  /// and cancellation policy when the booking payload did not carry
  /// them.
  final Hotel? hotel;
  final Room? room;

  /// Injected for widget tests; defaults to the real [ApiService].
  final HotelApi? api;

  @override
  State<HotelBookingConfirmedScreen> createState() =>
      _HotelBookingConfirmedScreenState();
}

class _HotelBookingConfirmedScreenState
    extends State<HotelBookingConfirmedScreen> {
  HotelApi get _api => widget.api ?? ApiService.instance;

  late HotelBooking _booking;
  bool _cancelling = false;

  @override
  void initState() {
    super.initState();
    _booking = widget.booking;
  }

  String get _hotelName =>
      _booking.hotelName ?? widget.hotel?.name ?? _booking.hotelLabel;

  String get _roomLabel =>
      _booking.roomTypeLabel ?? widget.room?.roomType ?? _booking.roomLabel;

  String get _cancellationPolicy =>
      _booking.cancellationPolicy ??
      widget.hotel?.cancellationPolicy ??
      'The hotel confirms its cancellation policy on your booking — '
          'ask the hotel before you cancel.';

  Future<void> _copyBookingId() async {
    await Clipboard.setData(ClipboardData(text: _booking.id));
    if (!mounted) return;
    ScaffoldMessenger.of(context).showSnackBar(
      const SnackBar(content: Text('Booking ID copied')),
    );
  }

  void _openIPaid() {
    Navigator.of(context).push(
      MaterialPageRoute<void>(
        builder: (context) => IPaidScreen(
          hotelBooking: _booking,
          hotelName: _hotelName,
          hotelApi: widget.api,
        ),
      ),
    );
  }

  Future<void> _cancelBooking() async {
    final confirmed = await showDialog<bool>(
      context: context,
      builder: (context) => AlertDialog(
        title: const Text('Cancel this booking?'),
        content: Text(_cancellationPolicy),
        actions: [
          TextButton(
            onPressed: () => Navigator.of(context).pop(false),
            child: const Text('Keep booking'),
          ),
          TextButton(
            onPressed: () => Navigator.of(context).pop(true),
            child: const Text('Cancel booking'),
          ),
        ],
      ),
    );
    if (confirmed != true) return;
    setState(() => _cancelling = true);
    try {
      final updated = await _api.cancelHotelBooking(_booking.id);
      if (!mounted) return;
      setState(() {
        _booking = updated;
        _cancelling = false;
      });
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('Hotel booking cancelled')),
      );
    } on ApiException catch (e) {
      if (!mounted) return;
      setState(() => _cancelling = false);
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(content: Text(e.message)),
      );
    } on Object {
      if (!mounted) return;
      setState(() => _cancelling = false);
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(
          content: Text('No connection. Check your internet and try again.'),
        ),
      );
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('Hotel booking confirmed')),
      body: SingleChildScrollView(
        padding: const EdgeInsets.all(SpgTokens.margin),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Container(
              decoration: SpgTokens.cardDecoration,
              padding: const EdgeInsets.all(SpgTokens.margin),
              child: Column(
                children: [
                  const Icon(
                    Icons.check_circle,
                    size: 48,
                    color: SpgTokens.success,
                  ),
                  const SizedBox(height: SpgTokens.gapSmall),
                  const Text(
                    'Your stay is booked',
                    style: SpgTokens.headingMedium,
                    textAlign: TextAlign.center,
                  ),
                  const SizedBox(height: SpgTokens.gapSmall),
                  const Text('Booking ID', style: SpgTokens.bodyMuted),
                  Row(
                    mainAxisAlignment: MainAxisAlignment.center,
                    children: [
                      Flexible(
                        child: Text(
                          _booking.id,
                          style: SpgTokens.headingSmall,
                          textAlign: TextAlign.center,
                        ),
                      ),
                      IconButton(
                        icon: const Icon(Icons.copy_outlined),
                        tooltip: 'Copy booking ID',
                        onPressed: _copyBookingId,
                      ),
                    ],
                  ),
                  Text(
                    _booking.statusLabel,
                    style: SpgTokens.body.copyWith(
                      fontWeight: FontWeight.w600,
                    ),
                  ),
                ],
              ),
            ),
            const SizedBox(height: SpgTokens.gapMedium),
            Container(
              decoration: SpgTokens.cardDecoration,
              padding: const EdgeInsets.all(SpgTokens.margin),
              child: Column(
                children: [
                  _SummaryRow(label: 'Hotel', value: _hotelName),
                  _SummaryRow(label: 'Room', value: _roomLabel),
                  _SummaryRow(
                    label: 'Check-in',
                    value: _booking.checkInLabel,
                  ),
                  _SummaryRow(
                    label: 'Check-out',
                    value: _booking.checkOutLabel,
                  ),
                  _SummaryRow(
                    label: 'Stay',
                    value:
                        '${_booking.nights} ${_booking.nights == 1 ? 'night' : 'nights'}',
                  ),
                  _SummaryRow(label: 'Guests', value: _booking.guestsLabel),
                  _SummaryRow(label: 'Total', value: _booking.totalLabel),
                ],
              ),
            ),
            const SizedBox(height: SpgTokens.gapMedium),
            Container(
              decoration: SpgTokens.cardDecoration,
              padding: const EdgeInsets.all(SpgTokens.margin),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  const Text(
                    'Cancellation policy',
                    style: SpgTokens.headingSmall,
                  ),
                  const SizedBox(height: 4),
                  Text(_cancellationPolicy, style: SpgTokens.body),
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
                  Text('How to pay', style: SpgTokens.headingSmall),
                  SizedBox(height: 4),
                  Text(
                    'Pay the hotel directly — scan the hotel\'s QR at '
                    'check-in or check-out in your UPI app. The app '
                    'never holds your money. After you pay, tap "I paid" '
                    'below and record the amount and UTR.',
                    style: SpgTokens.body,
                  ),
                ],
              ),
            ),
            const SizedBox(height: SpgTokens.gapLarge),
            ElevatedButton(
              onPressed: _booking.isCancellable ? _openIPaid : null,
              child: const Text('I paid'),
            ),
            const SizedBox(height: SpgTokens.gapSmall),
            OutlinedButton(
              onPressed: (_booking.isCancellable && !_cancelling)
                  ? _cancelBooking
                  : null,
              child: Text(_cancelling ? 'Cancelling…' : 'Cancel booking'),
            ),
            const SizedBox(height: SpgTokens.gapSmall),
            TextButton(
              onPressed: () =>
                  Navigator.of(context).pushNamed('/bookings'),
              child: const Text('My bookings'),
            ),
          ],
        ),
      ),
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
