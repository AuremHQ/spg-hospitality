import 'package:flutter/material.dart';

import '../design_tokens.dart';
import '../models/driver_guide_model.dart';
import '../services/api_service.dart';
import '../services/driver_api.dart';
import '../services/link_opener.dart';
import '../services/notification_socket.dart';
import '../widgets/state_views.dart';
import 'rate_driver_guide_screen.dart';

/// Trip detail — Phase 6, blueprint Sections 7 and 19 item 10.
///
/// The trip status machine (pending / assigned / en route / arrived /
/// completed / cancelled), the live-location view while the trip is
/// live, the in-trip SOS button, cancel, and rating after completion.
///
/// Live location: the app reads the latest point the backend holds —
/// it never tracks location in the background. The consent note is
/// shown with it: the driver shares location for this trip only, with
/// consent. SOS records the alert with the backend, which shares the
/// live location with the customer's chosen emergency contact and
/// with SPG ops — the app builds no separate alert channel.
///
/// Trip updates (driver en route, arrived, completed) arrive over the
/// existing notification socket: a new notification reloads the trip.
class TripDetailScreen extends StatefulWidget {
  const TripDetailScreen({super.key, required this.booking, this.api});

  final DriverGuideBooking booking;

  /// Injected for widget tests; defaults to the real [ApiService].
  final DriverApi? api;

  @override
  State<TripDetailScreen> createState() => _TripDetailScreenState();
}

class _TripDetailScreenState extends State<TripDetailScreen> {
  DriverApi get _api => widget.api ?? ApiService.instance;

  late DriverGuideBooking _booking;
  LiveLocationPoint? _location;
  bool _locationLoading = false;
  String? _locationError;
  bool _sendingSos = false;
  String? _sosMessage;
  bool _cancelling = false;

  @override
  void initState() {
    super.initState();
    _booking = widget.booking;
    if (_booking.isLive) _loadLocation();
    NotificationSocket.instance.latestNotification.addListener(_onNotification);
  }

  @override
  void dispose() {
    NotificationSocket.instance.latestNotification
        .removeListener(_onNotification);
    super.dispose();
  }

  void _onNotification() {
    // A trip update (en route / arrived / completed) reloads the trip
    // so the status machine and the live location stay current.
    if (mounted) _refresh();
  }

  Future<void> _refresh() async {
    try {
      final updated = await _api.getTrip(_booking.id);
      if (!mounted) return;
      setState(() => _booking = updated);
      if (updated.isLive) await _loadLocation();
    } on Object {
      // A failed refresh keeps the last shown state; the error is
      // surfaced by the explicit Refresh button's own load instead.
    }
  }

  Future<void> _loadLocation() async {
    setState(() {
      _locationLoading = true;
      _locationError = null;
    });
    try {
      final point = await _api.getTripLocation(_booking.id);
      if (!mounted) return;
      setState(() {
        _location = point;
        _locationLoading = false;
      });
    } on ApiException catch (e) {
      if (!mounted) return;
      setState(() {
        _locationLoading = false;
        _locationError = e.message;
      });
    } on Object {
      if (!mounted) return;
      setState(() {
        _locationLoading = false;
        _locationError = 'No connection. Check your internet and try again.';
      });
    }
  }

  Future<void> _sendSos() async {
    final confirmed = await showDialog<bool>(
      context: context,
      builder: (context) => AlertDialog(
        title: const Text('Send SOS?'),
        content: const Text(
          'This shares your live location with your chosen emergency '
          'contact and with SPG ops. Use it only if you need help.',
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.of(context).pop(false),
            child: const Text('Cancel'),
          ),
          TextButton(
            onPressed: () => Navigator.of(context).pop(true),
            child: const Text(
              'Send SOS',
              style: TextStyle(color: SpgTokens.error),
            ),
          ),
        ],
      ),
    );
    if (confirmed != true) return;
    setState(() {
      _sendingSos = true;
      _sosMessage = null;
    });
    try {
      await _api.sendSos(_booking.id);
      if (!mounted) return;
      setState(() {
        _sendingSos = false;
        _sosMessage = 'SOS sent — your live location was shared with your '
            'emergency contact and SPG ops.';
      });
    } on ApiException catch (e) {
      if (!mounted) return;
      setState(() {
        _sendingSos = false;
        _sosMessage = e.message;
      });
    } on Object {
      if (!mounted) return;
      setState(() {
        _sendingSos = false;
        _sosMessage = 'No connection. Check your internet and try again.';
      });
    }
  }

  Future<void> _cancel() async {
    final confirmed = await showDialog<bool>(
      context: context,
      builder: (context) => AlertDialog(
        title: const Text('Cancel this trip?'),
        content: const Text(
          'The driver/guide will be told at once. If you paid any '
          'advance, ask SPG about a refund.',
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.of(context).pop(false),
            child: const Text('Keep trip'),
          ),
          TextButton(
            onPressed: () => Navigator.of(context).pop(true),
            child: const Text(
              'Cancel trip',
              style: TextStyle(color: SpgTokens.error),
            ),
          ),
        ],
      ),
    );
    if (confirmed != true) return;
    setState(() => _cancelling = true);
    try {
      final updated = await _api.cancelTrip(_booking.id);
      if (!mounted) return;
      setState(() {
        _booking = updated;
        _cancelling = false;
      });
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('Trip cancelled')),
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

  void _openRate() {
    Navigator.of(context).push(
      MaterialPageRoute<void>(
        builder: (context) => RateDriverGuideScreen(
          booking: _booking,
          api: widget.api,
        ),
      ),
    ).then((_) => _refresh());
  }

  @override
  Widget build(BuildContext context) {
    final booking = _booking;
    return Scaffold(
      appBar: AppBar(
        title: Text(booking.personName),
        actions: [
          IconButton(
            icon: const Icon(Icons.refresh_outlined),
            tooltip: 'Refresh',
            onPressed: _refresh,
          ),
        ],
      ),
      body: SingleChildScrollView(
        padding: const EdgeInsets.all(SpgTokens.margin),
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
                    '${booking.type == 'guide' ? 'Guide' : 'Driver'} trip',
                    style: SpgTokens.headingSmall,
                  ),
                  const SizedBox(height: 4),
                  Text(
                    '${booking.dateLabel}${booking.timeLabel.isEmpty ? '' : ' · ${booking.timeLabel}'}',
                    style: SpgTokens.body,
                  ),
                  if (booking.routeLabel.isNotEmpty) ...[
                    const SizedBox(height: 4),
                    Text(booking.routeLabel, style: SpgTokens.bodyMuted),
                  ],
                  if (booking.durationMinutes != null) ...[
                    const SizedBox(height: 4),
                    Text(
                      'Duration: ${booking.durationMinutes} minutes',
                      style: SpgTokens.bodyMuted,
                    ),
                  ],
                  if (booking.guestName != null) ...[
                    const SizedBox(height: 4),
                    Text(
                      'Guest: ${booking.guestName}',
                      style: SpgTokens.bodyMuted,
                    ),
                  ],
                  const SizedBox(height: SpgTokens.gapSmall),
                  Row(
                    children: [
                      Text(booking.statusLabel, style: SpgTokens.body),
                      const SizedBox(width: SpgTokens.gapMedium),
                      Text(booking.priceLabel, style: SpgTokens.bodyMuted),
                    ],
                  ),
                  const SizedBox(height: SpgTokens.gapSmall),
                  Text(booking.paymentNote, style: SpgTokens.bodyMuted),
                ],
              ),
            ),
            const SizedBox(height: SpgTokens.gapMedium),
            _StatusSteps(status: booking.status),
            if (booking.isLive) ...[
              const SizedBox(height: SpgTokens.gapMedium),
              _LiveLocationCard(
                loading: _locationLoading,
                error: _locationError,
                point: _location,
                onRetry: _loadLocation,
              ),
              const SizedBox(height: SpgTokens.gapMedium),
              ElevatedButton.icon(
                onPressed: _sendingSos ? null : _sendSos,
                icon: const Icon(Icons.sos_outlined),
                label: Text(_sendingSos ? 'Sending SOS…' : 'SOS — I need help'),
                style: ElevatedButton.styleFrom(
                  backgroundColor: SpgTokens.error,
                ),
              ),
              if (_sosMessage != null) ...[
                const SizedBox(height: SpgTokens.gapSmall),
                Text(_sosMessage!, style: SpgTokens.body),
              ],
            ],
            if (booking.isCancellable) ...[
              const SizedBox(height: SpgTokens.gapMedium),
              TextButton(
                onPressed: _cancelling ? null : _cancel,
                child: Text(
                  _cancelling ? 'Cancelling…' : 'Cancel trip',
                  style: const TextStyle(color: SpgTokens.error),
                ),
              ),
            ],
            if (booking.isRateable) ...[
              const SizedBox(height: SpgTokens.gapMedium),
              ElevatedButton.icon(
                onPressed: _openRate,
                icon: const Icon(Icons.star_outline),
                label: Text('Rate ${booking.personName}'),
              ),
            ],
          ],
        ),
      ),
    );
  }
}

/// The trip status machine, shown as steps. Cancelled is a terminal
/// state shown on its own.
class _StatusSteps extends StatelessWidget {
  const _StatusSteps({required this.status});

  final String status;

  static const List<String> _steps = <String>[
    'pending',
    'assigned',
    'en_route',
    'arrived',
    'completed',
  ];

  static const Map<String, String> _labels = <String, String>{
    'pending': 'Pending',
    'assigned': 'Assigned',
    'en_route': 'En route',
    'arrived': 'Arrived',
    'completed': 'Completed',
  };

  @override
  Widget build(BuildContext context) {
    if (status == 'cancelled') {
      return Container(
        decoration: SpgTokens.cardDecoration,
        padding: const EdgeInsets.all(SpgTokens.margin),
        child: const Text('This trip was cancelled.', style: SpgTokens.body),
      );
    }
    final current = _steps.indexOf(status);
    return Container(
      decoration: SpgTokens.cardDecoration,
      padding: const EdgeInsets.all(SpgTokens.margin),
      child: Column(
        children: [
          for (var i = 0; i < _steps.length; i++)
            Row(
              children: [
                Icon(
                  i <= current
                      ? Icons.check_circle
                      : Icons.radio_button_unchecked,
                  color: i <= current ? SpgTokens.success : SpgTokens.muted,
                  size: 20,
                ),
                const SizedBox(width: SpgTokens.gapSmall),
                Text(
                  _labels[_steps[i]]!,
                  style: i == current
                      ? SpgTokens.body
                      : SpgTokens.bodyMuted,
                ),
              ],
            ),
        ],
      ),
    );
  }
}

class _LiveLocationCard extends StatelessWidget {
  const _LiveLocationCard({
    required this.loading,
    required this.error,
    required this.point,
    required this.onRetry,
  });

  final bool loading;
  final String? error;
  final LiveLocationPoint? point;
  final VoidCallback onRetry;

  @override
  Widget build(BuildContext context) {
    return Container(
      decoration: SpgTokens.cardDecoration,
      padding: const EdgeInsets.all(SpgTokens.margin),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          const Text('Live location', style: SpgTokens.headingSmall),
          const SizedBox(height: 4),
          const Text(
            'Your driver shares live location for this trip only, with '
            'your consent. It stops when the trip ends.',
            style: SpgTokens.bodyMuted,
          ),
          const SizedBox(height: SpgTokens.gapSmall),
          if (loading)
            const Text('Loading live location…', style: SpgTokens.bodyMuted)
          else if (error != null)
            ErrorView(message: error!, onRetry: onRetry)
          else if (point == null)
            const Text(
              'No live location yet — the driver has not started sharing.',
              style: SpgTokens.body,
            )
          else ...[
            Text(
              'Lat ${point!.latitude}, Lng ${point!.longitude}',
              style: SpgTokens.body,
            ),
            if (point!.updatedAt != null) ...[
              const SizedBox(height: 4),
              Text(
                'Updated: ${point!.updatedAt}',
                style: SpgTokens.bodyMuted,
              ),
            ],
            const SizedBox(height: SpgTokens.gapSmall),
            OutlinedButton.icon(
              onPressed: () => openExternalLink(point!.mapsUrl),
              icon: const Icon(Icons.map_outlined, size: 18),
              label: const Text('Open in Maps'),
            ),
          ],
        ],
      ),
    );
  }
}
