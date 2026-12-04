import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

import '../design_tokens.dart';
import '../models/offer_loyalty_model.dart';
import '../services/api_service.dart';
import '../services/offers_api.dart';
import '../widgets/state_views.dart';

/// Referrals — Phase 6, blueprint Section 14 item 12.
///
/// Shows the customer's own referral code, a copy action to share it,
/// and their referrals with each reward's status (pending / rewarded).
/// The reward itself is an offer row — there is no points currency.
class ReferralScreen extends StatefulWidget {
  const ReferralScreen({super.key, this.api});

  /// Injected for widget tests; defaults to the real [ApiService].
  final OffersApi? api;

  @override
  State<ReferralScreen> createState() => _ReferralScreenState();
}

class _ReferralScreenState extends State<ReferralScreen> {
  OffersApi get _api => widget.api ?? ApiService.instance;

  ReferralInfo? _info;
  bool _loading = true;
  String? _error;
  bool _copied = false;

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
      final info = await _api.getMyReferrals();
      if (!mounted) return;
      setState(() {
        _info = info;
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

  Future<void> _copyCode() async {
    final info = _info;
    if (info == null || info.code.isEmpty) return;
    await Clipboard.setData(ClipboardData(text: info.code));
    if (!mounted) return;
    setState(() => _copied = true);
    ScaffoldMessenger.of(context).showSnackBar(
      const SnackBar(content: Text('Referral code copied — share it with a friend')),
    );
  }

  @override
  Widget build(BuildContext context) {
    final info = _info;
    return Scaffold(
      appBar: AppBar(title: const Text('Refer & earn')),
      body: _loading
          ? const LoadingSkeleton(rows: 4)
          : _error != null
              ? ErrorView(message: _error!, onRetry: _load)
              : SingleChildScrollView(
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
                            const Text(
                              'Your referral code',
                              style: SpgTokens.headingSmall,
                            ),
                            const SizedBox(height: SpgTokens.gapSmall),
                            Text(
                              info == null || info.code.isEmpty
                                  ? 'No code yet'
                                  : info.code,
                              style: SpgTokens.headingMedium,
                            ),
                            const SizedBox(height: 4),
                            const Text(
                              'Share your code — when a friend signs up '
                              'with it, you both get a reward offer.',
                              style: SpgTokens.bodyMuted,
                            ),
                            const SizedBox(height: SpgTokens.gapMedium),
                            ElevatedButton.icon(
                              onPressed:
                                  info == null || info.code.isEmpty
                                      ? null
                                      : _copyCode,
                              icon: const Icon(Icons.copy_outlined, size: 18),
                              label: Text(
                                _copied ? 'Code copied' : 'Copy code',
                              ),
                            ),
                          ],
                        ),
                      ),
                      const SizedBox(height: SpgTokens.gapLarge),
                      Row(
                        children: [
                          Expanded(
                            child: _CountCard(
                              label: 'Friends joined',
                              value: '${info?.referrals.length ?? 0}',
                            ),
                          ),
                          const SizedBox(width: SpgTokens.gapMedium),
                          Expanded(
                            child: _CountCard(
                              label: 'Rewards given',
                              value: '${info?.rewardedCount ?? 0}',
                            ),
                          ),
                        ],
                      ),
                      const SizedBox(height: SpgTokens.gapLarge),
                      const Text(
                        'My referrals',
                        style: SpgTokens.headingSmall,
                      ),
                      const SizedBox(height: SpgTokens.gapSmall),
                      if (info == null || info.referrals.isEmpty)
                        const Text(
                          'No referrals yet — share your code to get started.',
                          style: SpgTokens.bodyMuted,
                        )
                      else
                        for (final row in info.referrals)
                          Padding(
                            padding: const EdgeInsets.only(
                              bottom: SpgTokens.gapMedium,
                            ),
                            child: Container(
                              decoration: SpgTokens.cardDecoration,
                              padding: const EdgeInsets.all(SpgTokens.margin),
                              child: Row(
                                children: [
                                  Expanded(
                                    child: Text(
                                      row.referredName ?? 'Friend',
                                      style: SpgTokens.body,
                                    ),
                                  ),
                                  Text(
                                    row.statusLabel,
                                    style: SpgTokens.bodyMuted,
                                  ),
                                ],
                              ),
                            ),
                          ),
                    ],
                  ),
                ),
    );
  }
}

class _CountCard extends StatelessWidget {
  const _CountCard({required this.label, required this.value});

  final String label;
  final String value;

  @override
  Widget build(BuildContext context) {
    return Container(
      decoration: SpgTokens.cardDecoration,
      padding: const EdgeInsets.all(SpgTokens.margin),
      child: Column(
        children: [
          Text(value, style: SpgTokens.headingMedium),
          const SizedBox(height: 4),
          Text(label, style: SpgTokens.bodyMuted, textAlign: TextAlign.center),
        ],
      ),
    );
  }
}
