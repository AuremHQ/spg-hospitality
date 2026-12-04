import 'package:flutter/material.dart';

import '../design_tokens.dart';
import '../models/call_model.dart';
import '../models/payment_model.dart' show formatDateTimeLabel;
import '../services/api_service.dart';
import '../services/call_api.dart';
import '../services/link_opener.dart';
import '../widgets/state_views.dart';

/// Call history — Phase 3, blueprint Section 5; Phase 4 adds the
/// masked caller phone, recording playback and the booking link.
///
/// The signed-in customer's calls to one restaurant, newest first:
/// restaurant, time, duration and outcome (connected / missed /
/// voicemail). Tap a call to see its detail (GET /calls/:id) —
/// including the recording link when the provider stored one.
/// Recordings are never public: only the restaurant involved and
/// super admins can listen; the app only shows the link to the
/// customer who made the call.
///
/// Caller phone: ONLY the backend-masked value is ever shown
/// (`callerPhoneMasked`, e.g. "981******42"). The full number is
/// never in the payload and never displayed.
///
/// Recording playback: the recording opens in the browser/player in
/// a new tab — the app never downloads the audio file itself.
/// NOTE: GET /calls/:id is admin-only on the backend (Lane 1's
/// controller allows restaurant_admin / super_admin), so a customer
/// tapping a call gets a 403 there — the dialog falls back to the
/// list row, which already carries time, duration, outcome and the
/// recording link.
class CallHistoryScreen extends StatefulWidget {
  const CallHistoryScreen({
    super.key,
    required this.restaurantId,
    required this.restaurantName,
    this.api,
    this.onOpenRecording,
  });

  final String restaurantId;
  final String restaurantName;

  /// Injected for widget tests; defaults to the real [ApiService].
  final CallApi? api;

  /// Opens a recording URL. Defaults to [openExternalLink] (new
  /// browser tab). Injected so widget tests can assert the exact URL
  /// without opening a browser.
  final void Function(String url)? onOpenRecording;

  @override
  State<CallHistoryScreen> createState() => _CallHistoryScreenState();
}

class _CallHistoryScreenState extends State<CallHistoryScreen> {
  CallApi get _api => widget.api ?? ApiService.instance;

  List<RestaurantCall> _calls = <RestaurantCall>[];
  bool _loading = true;
  String? _error;

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    setState(() {
      _loading = true;
      _error = null;
    });
    try {
      final calls = await _api.getRestaurantCalls(widget.restaurantId);
      if (!mounted) return;
      setState(() {
        _calls = calls;
        _loading = false;
      });
    } on ApiException catch (e) {
      if (!mounted) return;
      setState(() {
        _loading = false;
        _error = e.message;
      });
    } on Object {
      if (!mounted) return;
      setState(() {
        _loading = false;
        _error = 'No connection. Check your internet and try again.';
      });
    }
  }

  Future<void> _openCallDetail(RestaurantCall call) async {
    RestaurantCall detail = call;
    try {
      detail = await _api.getCall(call.id);
    } on Object {
      // The list row already has time, duration and outcome — a
      // failed detail fetch still shows those. (For customers the
      // detail endpoint is admin-only, so this path is expected.)
    }
    if (!mounted) return;
    await showDialog<void>(
      context: context,
      builder: (context) => AlertDialog(
        title: Text(detail.restaurantLabel),
        content: SingleChildScrollView(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            mainAxisSize: MainAxisSize.min,
            children: [
              _DetailRow(
                label: 'When',
                value: formatDateTimeLabel(detail.startTime),
              ),
              _DetailRow(label: 'Duration', value: detail.durationLabel),
              _DetailRow(label: 'Outcome', value: detail.outcomeLabel),
              if (detail.callerPhoneMasked != null)
                _DetailRow(
                  label: 'Caller',
                  value: detail.callerPhoneMasked!,
                ),
              if (detail.pooledNumber != null)
                _DetailRow(
                  label: 'SPG number',
                  value: detail.pooledNumber!,
                ),
              if (detail.bookingId != null)
                _DetailRow(label: 'Booking ID', value: detail.bookingId!),
              if (detail.recordingUrl != null) ...[
                const SizedBox(height: SpgTokens.gapSmall),
                const Text(
                  'Recording',
                  style: TextStyle(
                    fontSize: 14,
                    color: SpgTokens.muted,
                  ),
                ),
                const SizedBox(height: 2),
                SelectableText(
                  detail.recordingUrl!,
                  style: SpgTokens.body,
                ),
              ],
            ],
          ),
        ),
        actions: [
          if (detail.recordingUrl != null)
            TextButton.icon(
              onPressed: () {
                Navigator.of(context).pop();
                _openRecording(detail.recordingUrl!);
              },
              icon: const Icon(Icons.play_arrow_outlined),
              label: const Text('Listen to recording'),
            ),
          if (detail.bookingId != null)
            TextButton(
              onPressed: () {
                Navigator.of(context).pop();
                Navigator.of(context).pushNamed('/bookings');
              },
              child: const Text('View booking'),
            ),
          TextButton(
            onPressed: () => Navigator.of(context).pop(),
            child: const Text('Close'),
          ),
        ],
      ),
    );
  }

  void _openRecording(String url) {
    final open = widget.onOpenRecording ?? openExternalLink;
    open(url);
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: Text('Calls — ${widget.restaurantName}')),
      body: _buildBody(),
    );
  }

  Widget _buildBody() {
    if (_loading) {
      return const LoadingSkeleton(rows: 4);
    }
    if (_error != null) {
      return ErrorView(message: _error!, onRetry: _load);
    }
    if (_calls.isEmpty) {
      return EmptyView(
        title: 'No calls yet',
        message: 'You have not called ${widget.restaurantName} through '
            'SPG yet.',
        icon: Icons.call_outlined,
      );
    }
    return ListView.builder(
      padding: const EdgeInsets.all(SpgTokens.margin),
      itemCount: _calls.length,
      itemBuilder: (context, index) {
        final call = _calls[index];
        return Padding(
          padding: const EdgeInsets.only(bottom: SpgTokens.gapMedium),
          child: InkWell(
            onTap: () => _openCallDetail(call),
            borderRadius: BorderRadius.circular(SpgTokens.cardRadius),
            child: Container(
              decoration: SpgTokens.cardDecoration,
              padding: const EdgeInsets.all(SpgTokens.margin),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Row(
                    children: [
                      Expanded(
                        child: Text(
                          call.restaurantLabel,
                          style: SpgTokens.headingSmall,
                        ),
                      ),
                      _OutcomeChip(outcome: call.outcome),
                    ],
                  ),
                  const SizedBox(height: 4),
                  Text(
                    formatDateTimeLabel(call.startTime),
                    style: SpgTokens.body,
                  ),
                  const SizedBox(height: 4),
                  Text(
                    'Duration: ${call.durationLabel}',
                    style: SpgTokens.bodyMuted,
                  ),
                  if (call.callerPhoneMasked != null) ...[
                    const SizedBox(height: 4),
                    Text(
                      'Caller: ${call.callerPhoneMasked}',
                      style: SpgTokens.bodyMuted,
                    ),
                  ],
                  if (call.recordingUrl != null) ...[
                    const SizedBox(height: SpgTokens.gapSmall),
                    Align(
                      alignment: Alignment.centerLeft,
                      child: TextButton.icon(
                        onPressed: () =>
                            _openRecording(call.recordingUrl!),
                        icon: const Icon(
                          Icons.play_arrow_outlined,
                          size: 18,
                        ),
                        label: const Text('Listen to recording'),
                      ),
                    ),
                  ],
                ],
              ),
            ),
          ),
        );
      },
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
          SizedBox(width: 100, child: Text(label, style: SpgTokens.bodyMuted)),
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

/// Outcome chip: connected green, missed muted, voicemail gold.
class _OutcomeChip extends StatelessWidget {
  const _OutcomeChip({required this.outcome});

  final String outcome;

  @override
  Widget build(BuildContext context) {
    final Color color;
    final String label;
    switch (outcome) {
      case 'connected':
        color = SpgTokens.success;
        label = 'Connected';
      case 'voicemail':
        color = SpgTokens.gold;
        label = 'Voicemail';
      case 'missed':
      default:
        color = SpgTokens.muted;
        label = 'Missed';
    }
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 2),
      decoration: BoxDecoration(
        color: color,
        borderRadius: BorderRadius.circular(8),
      ),
      child: Text(
        label,
        style: const TextStyle(
          color: SpgTokens.surface,
          fontSize: 12,
          fontWeight: FontWeight.w700,
        ),
      ),
    );
  }
}
