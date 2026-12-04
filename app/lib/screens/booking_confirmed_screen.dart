import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:web/web.dart' as web;

import '../design_tokens.dart';
import '../models/booking_model.dart';
import '../services/api_service.dart';
import '../services/booking_api.dart';
import '../services/call_api.dart';
import '../services/payment_api.dart';
import '../widgets/call_restaurant_button.dart';
import 'i_paid_screen.dart';
import 'payment_history_screen.dart';

/// Booking confirmed screen — Phase 2, blueprint Section 19 item 6 +
/// Phase 3 payments and calls.
///
/// Shows the booking ID big and easy to copy, restaurant, date, time,
/// party size, type (GROUP/FIT), the cancellation rule, and buttons:
/// "Call restaurant", "Get directions", "Cancel booking", "I paid"
/// and "Payment history".
///
/// Deliberately NOT included: "Add to calendar". No calendar dependency
/// exists in this app (pubspec has no calendar package and the task
/// forbids changing pubspec.yaml), so there is nothing to add the
/// booking to yet.
///
/// Call pattern (Phase 3, blueprint Section 5): "Call restaurant"
/// asks the backend for the restaurant's pooled SPG number, shows the
/// recording-consent notice first, and only dials after the customer
/// accepts. If the provider is down it dials the direct fallback
/// number with a note that the call is not recorded by SPG.
class BookingConfirmedScreen extends StatefulWidget {
  const BookingConfirmedScreen({
    super.key,
    required this.booking,
    this.restaurantAddress,
    this.api,
    this.paymentApi,
    this.callApi,
    this.onDial,
  });

  final Booking booking;

  /// Restaurant address, used for "Get directions". Optional — without
  /// it the map opens on the restaurant name.
  final String? restaurantAddress;

  /// Injected for widget tests; defaults to the real [ApiService].
  final BookingApi? api;

  /// Injected for widget tests; defaults to the real [ApiService].
  final PaymentApi? paymentApi;

  /// Injected for widget tests; defaults to the real [ApiService].
  final CallApi? callApi;

  /// Injected for widget tests; defaults to dialling via `tel:`.
  final void Function(String number)? onDial;

  @override
  State<BookingConfirmedScreen> createState() =>
      _BookingConfirmedScreenState();
}

class _BookingConfirmedScreenState extends State<BookingConfirmedScreen> {
  BookingApi get _api => widget.api ?? ApiService.instance;

  late Booking _booking;
  bool _cancelling = false;

  @override
  void initState() {
    super.initState();
    _booking = widget.booking;
  }

  String get _cancellationRule =>
      _booking.cancellationRule ??
      'Cancellation is free until a few hours before your booking — '
          'the restaurant confirms the exact rule.';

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
          booking: _booking,
          api: widget.paymentApi,
        ),
      ),
    );
  }

  void _openPaymentHistory() {
    Navigator.of(context).push(
      MaterialPageRoute<void>(
        builder: (context) => PaymentHistoryScreen(
          booking: _booking,
          api: widget.paymentApi,
        ),
      ),
    );
  }

  void _openDirections() {
    final query = <String>[
      _booking.restaurantLabel,
      if (widget.restaurantAddress != null &&
          widget.restaurantAddress!.isNotEmpty)
        widget.restaurantAddress!,
    ].join(', ');
    web.window.open(
      'https://www.google.com/maps/search/?api=1&query='
      '${Uri.encodeComponent(query)}',
      '_blank',
    );
  }

  Future<void> _cancelBooking() async {
    final confirmed = await showDialog<bool>(
      context: context,
      builder: (context) => AlertDialog(
        title: const Text('Cancel this booking?'),
        content: Text(_cancellationRule),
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
      final updated = await _api.cancelBooking(_booking.id);
      if (!mounted) return;
      setState(() {
        _booking = updated;
        _cancelling = false;
      });
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('Booking cancelled')),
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
      appBar: AppBar(title: const Text('Booking confirmed')),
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
                  Text(
                    _booking.status == 'cancelled'
                        ? 'Booking cancelled'
                        : _booking.status == 'pending'
                            ? 'Booking received — pending approval'
                            : 'Your table is booked',
                    style: SpgTokens.headingMedium,
                    textAlign: TextAlign.center,
                  ),
                  const SizedBox(height: SpgTokens.gapMedium),
                  const Text('Booking ID', style: SpgTokens.caption),
                  Row(
                    mainAxisAlignment: MainAxisAlignment.center,
                    children: [
                      Flexible(
                        child: SelectableText(
                          _booking.id,
                          style: SpgTokens.headingLarge,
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
                  const SizedBox(height: SpgTokens.gapSmall),
                  _DetailRow(
                    label: 'Restaurant',
                    value: _booking.restaurantLabel,
                  ),
                  _DetailRow(label: 'Date', value: _booking.dateLabel),
                  _DetailRow(label: 'Time', value: _booking.timeLabel),
                  _DetailRow(
                    label: 'Party size',
                    value: _booking.partyLabel,
                  ),
                  _DetailRow(label: 'Type', value: _booking.bookingType),
                  _DetailRow(
                    label: 'How the guest is coming',
                    value: _booking.channelLabel,
                  ),
                  if (_booking.isGroup &&
                      _booking.groupContactPerson != null)
                    _DetailRow(
                      label: 'Group contact',
                      value: _booking.groupContactPerson!,
                    ),
                  if (_booking.isGroup)
                    _DetailRow(
                      label: 'Deposit',
                      value: _booking.depositLabel,
                    ),
                  if (_booking.bookedPrice != null)
                    _DetailRow(
                      label: 'Price',
                      value: '₹${_booking.bookedPrice}',
                    ),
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
                  const Text('Cancellation', style: SpgTokens.headingSmall),
                  const SizedBox(height: 4),
                  Text(_cancellationRule, style: SpgTokens.bodyMuted),
                ],
              ),
            ),
            const SizedBox(height: SpgTokens.gapLarge),
            CallRestaurantButton(
              restaurantId: _booking.restaurantId,
              restaurantName: _booking.restaurantLabel,
              bookingId: _booking.id,
              api: widget.callApi,
              onDial: widget.onDial,
            ),
            const SizedBox(height: SpgTokens.gapMedium),
            OutlinedButton.icon(
              onPressed: _openDirections,
              icon: const Icon(Icons.directions_outlined),
              label: const Text('Get directions'),
            ),
            const SizedBox(height: SpgTokens.gapMedium),
            OutlinedButton.icon(
              onPressed: _openIPaid,
              icon: const Icon(Icons.payments_outlined),
              label: const Text('I paid'),
            ),
            TextButton.icon(
              onPressed: _openPaymentHistory,
              icon: const Icon(Icons.receipt_long_outlined),
              label: const Text('Payment history'),
            ),
            if (_booking.isCancellable) ...[
              const SizedBox(height: SpgTokens.gapMedium),
              TextButton(
                onPressed: _cancelling ? null : _cancelBooking,
                child: Text(
                  _cancelling ? 'Cancelling…' : 'Cancel booking',
                  style: const TextStyle(color: SpgTokens.error),
                ),
              ),
            ],
          ],
        ),
      ),
    );
  }
}

class _DetailRow extends StatelessWidget {
  const _DetailRow({required this.label, required this.value});

  final String label;
  final String value;

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.symmetric(vertical: 4),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          SizedBox(
            width: 150,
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
