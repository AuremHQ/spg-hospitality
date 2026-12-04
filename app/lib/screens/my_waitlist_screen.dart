import 'package:flutter/material.dart';

import '../design_tokens.dart';
import '../models/payment_model.dart' show formatDateTimeLabel;
import '../models/walkin_model.dart';
import '../services/api_service.dart';
import '../services/walkin_api.dart';
import '../widgets/state_views.dart';

/// My waitlist status — Phase 4, blueprint Section 19 item 8.
///
/// Restaurant name, your waitlist number (big), party size,
/// estimated wait time, your position in the queue, and a "Leave
/// waitlist" button. When the table is ready, a big "Your table is
/// ready — arrive in 10 minutes" banner shows with an "I'm on my
/// way" button.
///
/// Empty state (not on any waitlist): offers to join the waitlist.
/// The status refreshes on load and on "Refresh" — the backend also
/// pushes table-ready notifications, so this screen is the fallback
/// when a push is missed.
///
/// NOTE: "I'm on my way" is a local acknowledgement for now — there
/// is no backend endpoint for it in the Phase 4 contract, so nothing
/// is sent. If Lane 1 adds one, wire this button to it.
class MyWaitlistScreen extends StatefulWidget {
  const MyWaitlistScreen({
    super.key,
    required this.restaurantId,
    required this.restaurantName,
    this.walkinId,
    this.api,
  });

  final String restaurantId;
  final String restaurantName;

  /// A known waitlist entry to load directly (passed after joining).
  /// When null there is no entry to load — joins are anonymous, so
  /// the app can only track the id returned at join (merge fix,
  /// Phase 4); the screen shows the "not on a waitlist" state.
  final String? walkinId;

  /// Injected for widget tests; defaults to the real [ApiService].
  final WalkinApi? api;

  @override
  State<MyWaitlistScreen> createState() => _MyWaitlistScreenState();
}

class _MyWaitlistScreenState extends State<MyWaitlistScreen> {
  WalkinApi get _api => widget.api ?? ApiService.instance;

  Walkin? _walkin;
  bool _loading = true;
  String? _error;
  bool _leaving = false;
  bool _onMyWay = false;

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
      final Walkin? walkin;
      if (widget.walkinId != null) {
        walkin = await _api.getWalkinStatus(widget.walkinId!);
      } else {
        // No stored entry id: joins are anonymous, so there is
        // nothing to look up. Show the "not on a waitlist" state.
        walkin = null;
      }
      if (!mounted) return;
      setState(() {
        _walkin = walkin;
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

  Future<void> _leave() async {
    final walkin = _walkin;
    if (walkin == null) return;
    final confirmed = await showDialog<bool>(
      context: context,
      builder: (context) => AlertDialog(
        title: const Text('Leave the waitlist?'),
        content: const Text(
          'You will lose your place in the queue. You can join again '
          'any time.',
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.of(context).pop(false),
            child: const Text('Stay'),
          ),
          TextButton(
            onPressed: () => Navigator.of(context).pop(true),
            child: const Text('Leave waitlist'),
          ),
        ],
      ),
    );
    if (confirmed != true) return;
    setState(() => _leaving = true);
    try {
      final updated = await _api.leaveWalkin(walkin.id);
      if (!mounted) return;
      setState(() {
        _leaving = false;
        _walkin = updated;
      });
    } on ApiException catch (e) {
      if (!mounted) return;
      setState(() => _leaving = false);
      ScaffoldMessenger.of(
        context,
      ).showSnackBar(SnackBar(content: Text(e.message)));
    } on Object {
      if (!mounted) return;
      setState(() => _leaving = false);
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
      appBar: AppBar(
        title: Text('My waitlist — ${widget.restaurantName}'),
        actions: [
          IconButton(
            icon: const Icon(Icons.refresh_outlined),
            tooltip: 'Refresh',
            onPressed: _loading ? null : _load,
          ),
        ],
      ),
      body: _buildBody(),
    );
  }

  Widget _buildBody() {
    if (_loading) {
      return const LoadingSkeleton(rows: 3);
    }
    if (_error != null) {
      return ErrorView(message: _error!, onRetry: _load);
    }
    final walkin = _walkin;
    if (walkin == null || !walkin.isActive) {
      return EmptyView(
        title: walkin == null
            ? 'Not on a waitlist'
            : 'No longer waiting',
        message: walkin == null
            ? 'You are not on the waitlist at ${widget.restaurantName}. '
                'Join it when you arrive, or book a table instead.'
            : walkin.status == 'seated'
                ? 'You were seated. Enjoy your meal!'
                : 'You left the waitlist. You can join again any time.',
        icon: Icons.hourglass_empty_outlined,
        actionLabel: 'Join waitlist',
        onAction: () => Navigator.of(context).pushNamed(
          '/join-waitlist',
          arguments: <String, String>{
            'restaurantId': widget.restaurantId,
            'restaurantName': widget.restaurantName,
          },
        ),
      );
    }
    return SingleChildScrollView(
      padding: const EdgeInsets.all(SpgTokens.margin),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          if (walkin.isReady) ...[
            _ReadyBanner(
              onMyWay: _onMyWay,
              onOnMyWay: () => setState(() => _onMyWay = true),
            ),
            const SizedBox(height: SpgTokens.gapMedium),
          ] else if (walkin.isCalled) ...[
            Container(
              decoration: BoxDecoration(
                color: SpgTokens.goldLight,
                borderRadius: BorderRadius.circular(SpgTokens.cardRadius),
              ),
              padding: const EdgeInsets.all(SpgTokens.margin),
              child: const Text(
                'Get ready — your table is nearly ready.',
                style: TextStyle(
                  fontSize: 16,
                  fontWeight: FontWeight.w700,
                  color: SpgTokens.navy,
                ),
                textAlign: TextAlign.center,
              ),
            ),
            const SizedBox(height: SpgTokens.gapMedium),
          ],
          Container(
            decoration: SpgTokens.cardDecoration,
            padding: const EdgeInsets.all(SpgTokens.margin),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                Text(
                  walkin.restaurantLabel,
                  style: SpgTokens.headingSmall,
                  textAlign: TextAlign.center,
                ),
                const SizedBox(height: SpgTokens.gapSmall),
                const Text(
                  'Your waitlist number',
                  style: SpgTokens.bodyMuted,
                  textAlign: TextAlign.center,
                ),
                Text(
                  '${walkin.waitlistNumber}',
                  style: SpgTokens.headingLarge,
                  textAlign: TextAlign.center,
                ),
                const SizedBox(height: SpgTokens.gapSmall),
                _StatusRow(label: 'Status', value: walkin.statusLabel),
                if (walkin.positionLabel.isNotEmpty)
                  _StatusRow(label: 'Queue', value: walkin.positionLabel),
                _StatusRow(
                  label: 'Party size',
                  value: '${walkin.partySize} people',
                ),
                _StatusRow(
                  label: 'Estimated wait',
                  value: walkin.estimatedWaitLabel,
                ),
                _StatusRow(
                  label: 'Joined',
                  value: formatDateTimeLabel(walkin.joinedAt),
                ),
              ],
            ),
          ),
          const SizedBox(height: SpgTokens.gapMedium),
          OutlinedButton(
            onPressed: _leaving ? null : _leave,
            child: Text(_leaving ? 'Leaving…' : 'Leave waitlist'),
          ),
        ],
      ),
    );
  }
}

class _StatusRow extends StatelessWidget {
  const _StatusRow({required this.label, required this.value});

  final String label;
  final String value;

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.symmetric(vertical: 2),
      child: Row(
        children: [
          Expanded(child: Text(label, style: SpgTokens.bodyMuted)),
          Text(
            value,
            style: SpgTokens.body.copyWith(fontWeight: FontWeight.w600),
          ),
        ],
      ),
    );
  }
}

class _ReadyBanner extends StatelessWidget {
  const _ReadyBanner({required this.onMyWay, required this.onOnMyWay});

  final bool onMyWay;
  final VoidCallback onOnMyWay;

  @override
  Widget build(BuildContext context) {
    return Container(
      decoration: BoxDecoration(
        color: SpgTokens.success,
        borderRadius: BorderRadius.circular(SpgTokens.cardRadius),
      ),
      padding: const EdgeInsets.all(SpgTokens.margin),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          const Text(
            'Your table is ready — arrive in 10 minutes',
            style: TextStyle(
              fontSize: 18,
              fontWeight: FontWeight.w700,
              color: SpgTokens.surface,
            ),
            textAlign: TextAlign.center,
          ),
          const SizedBox(height: 4),
          const Text(
            'If you do not arrive in time, the table is released.',
            style: TextStyle(color: SpgTokens.surface),
            textAlign: TextAlign.center,
          ),
          const SizedBox(height: SpgTokens.gapMedium),
          ElevatedButton(
            onPressed: onMyWay ? null : onOnMyWay,
            style: ElevatedButton.styleFrom(
              backgroundColor: SpgTokens.surface,
              foregroundColor: SpgTokens.success,
            ),
            child: Text(
              onMyWay ? 'On your way — see you soon' : 'I\'m on my way',
            ),
          ),
        ],
      ),
    );
  }
}
