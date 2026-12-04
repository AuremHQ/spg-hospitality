import 'package:flutter/material.dart';

import '../design_tokens.dart';
import '../models/driver_guide_model.dart';
import '../services/api_service.dart';
import '../services/driver_api.dart';

/// Rate a driver/guide after a completed trip — Phase 6, blueprint
/// Section 7 ("After the trip: the customer rates the driver/guide.
/// Low ratings trigger a super-admin review" — the review itself is
/// the super admin's job; this screen only records the rating).
class RateDriverGuideScreen extends StatefulWidget {
  const RateDriverGuideScreen({super.key, required this.booking, this.api});

  final DriverGuideBooking booking;

  /// Injected for widget tests; defaults to the real [ApiService].
  final DriverApi? api;

  @override
  State<RateDriverGuideScreen> createState() => _RateDriverGuideScreenState();
}

class _RateDriverGuideScreenState extends State<RateDriverGuideScreen> {
  final _textController = TextEditingController();
  int _rating = 5;
  bool _submitting = false;
  String? _error;
  bool _done = false;

  DriverApi get _api => widget.api ?? ApiService.instance;

  @override
  void dispose() {
    _textController.dispose();
    super.dispose();
  }

  Future<void> _submit() async {
    setState(() {
      _submitting = true;
      _error = null;
    });
    try {
      await _api.rateTrip(
        widget.booking.id,
        rating: _rating,
        text: _textController.text.trim().isEmpty
            ? null
            : _textController.text.trim(),
      );
      if (!mounted) return;
      setState(() {
        _submitting = false;
        _done = true;
      });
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
    final booking = widget.booking;
    return Scaffold(
      appBar: AppBar(title: Text('Rate ${booking.personName}')),
      body: SingleChildScrollView(
        padding: const EdgeInsets.all(SpgTokens.margin),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            if (_done) ...[
              Container(
                decoration: SpgTokens.cardDecoration,
                padding: const EdgeInsets.all(SpgTokens.margin),
                child: const Column(
                  children: [
                    Icon(
                      Icons.check_circle_outline,
                      size: 56,
                      color: SpgTokens.success,
                    ),
                    SizedBox(height: SpgTokens.gapMedium),
                    Text(
                      'Thanks for rating',
                      style: SpgTokens.headingSmall,
                      textAlign: TextAlign.center,
                    ),
                    SizedBox(height: SpgTokens.gapSmall),
                    Text(
                      'Your rating was saved.',
                      style: SpgTokens.bodyMuted,
                      textAlign: TextAlign.center,
                    ),
                  ],
                ),
              ),
              const SizedBox(height: SpgTokens.gapMedium),
              ElevatedButton(
                onPressed: () => Navigator.of(context).pop(),
                child: const Text('Back to trip'),
              ),
            ] else ...[
              Text(
                'How was your trip with ${booking.personName}?',
                style: SpgTokens.headingSmall,
              ),
              const SizedBox(height: SpgTokens.gapMedium),
              Row(
                mainAxisAlignment: MainAxisAlignment.center,
                children: [
                  for (var star = 1; star <= 5; star++)
                    IconButton(
                      icon: Icon(
                        star <= _rating ? Icons.star : Icons.star_border,
                        color: SpgTokens.gold,
                        size: 36,
                      ),
                      tooltip: '$star star${star == 1 ? '' : 's'}',
                      onPressed: () => setState(() => _rating = star),
                    ),
                ],
              ),
              const SizedBox(height: SpgTokens.gapMedium),
              TextField(
                controller: _textController,
                decoration: const InputDecoration(
                  labelText: 'Tell us more (optional)',
                ),
                maxLines: 3,
              ),
              if (_error != null) ...[
                const SizedBox(height: SpgTokens.gapMedium),
                Text(_error!, style: const TextStyle(color: SpgTokens.error)),
              ],
              const SizedBox(height: SpgTokens.gapLarge),
              ElevatedButton(
                onPressed: _submitting ? null : _submit,
                child: Text(_submitting ? 'Saving…' : 'Submit rating'),
              ),
            ],
          ],
        ),
      ),
    );
  }
}
