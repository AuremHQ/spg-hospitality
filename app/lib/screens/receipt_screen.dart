import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

import '../design_tokens.dart';
import '../models/payment_model.dart';
import '../services/api_service.dart';
import '../services/payment_api.dart';
import '../widgets/payment_status_chip.dart';
import '../widgets/state_views.dart';

/// Receipt for one payment — Phase 3, blueprint Section 6.
///
/// Loads GET /payments/:id and shows amount, UTR, restaurant, booking,
/// status and time. The restaurant's own bill (paper or digital)
/// remains the real bill — this is SPG's record of the payment, not
/// the bill itself. "Confirmed" means the restaurant confirmed
/// receipt; the UTR is a record, not automatic verification.
class ReceiptScreen extends StatefulWidget {
  const ReceiptScreen({super.key, required this.paymentId, this.api});

  final String paymentId;

  /// Injected for widget tests; defaults to the real [ApiService].
  final PaymentApi? api;

  @override
  State<ReceiptScreen> createState() => _ReceiptScreenState();
}

class _ReceiptScreenState extends State<ReceiptScreen> {
  PaymentApi get _api => widget.api ?? ApiService.instance;

  Payment? _payment;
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
      final payment = await _api.getPayment(widget.paymentId);
      if (!mounted) return;
      setState(() {
        _payment = payment;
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

  Future<void> _copyUtr(String utr) async {
    await Clipboard.setData(ClipboardData(text: utr));
    if (!mounted) return;
    ScaffoldMessenger.of(
      context,
    ).showSnackBar(const SnackBar(content: Text('UTR copied')));
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('Receipt')),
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
    final payment = _payment;
    if (payment == null) {
      return const EmptyView(
        title: 'Payment not found',
        message: 'This payment may have been removed.',
        icon: Icons.receipt_long_outlined,
      );
    }
    return SingleChildScrollView(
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
                Row(
                  children: [
                    Expanded(
                      child: Text(
                        payment.amountLabel,
                        style: SpgTokens.headingLarge,
                      ),
                    ),
                    PaymentStatusChip(status: payment.status),
                  ],
                ),
                const SizedBox(height: SpgTokens.gapSmall),
                _DetailRow(
                  label: 'Restaurant',
                  value: payment.restaurantLabel,
                ),
                _DetailRow(label: 'Booking ID', value: payment.bookingId),
                _DetailRow(
                  label: 'UTR',
                  value: payment.utr,
                  onCopy: () => _copyUtr(payment.utr),
                ),
                _DetailRow(label: 'Method', value: payment.method),
                _DetailRow(label: 'Recorded', value: payment.recordedLabel),
                if (payment.confirmedAt != null)
                  _DetailRow(
                    label: 'Confirmed',
                    value: payment.confirmedLabel,
                  ),
                if (payment.receiptNumber != null)
                  _DetailRow(
                    label: 'Receipt no.',
                    value: payment.receiptNumber!,
                  ),
              ],
            ),
          ),
          const SizedBox(height: SpgTokens.gapMedium),
          Container(
            decoration: SpgTokens.cardDecoration,
            padding: const EdgeInsets.all(SpgTokens.margin),
            child: const Text(
              'This is SPG\'s record of the payment. The restaurant\'s '
              'own bill remains the real bill.\n\n'
              '"Confirmed" means the restaurant confirmed receipt — the '
              'UTR is a record to check, not automatic verification.',
              style: SpgTokens.bodyMuted,
            ),
          ),
        ],
      ),
    );
  }
}

class _DetailRow extends StatelessWidget {
  const _DetailRow({
    required this.label,
    required this.value,
    this.onCopy,
  });

  final String label;
  final String value;
  final VoidCallback? onCopy;

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.symmetric(vertical: 4),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          SizedBox(width: 120, child: Text(label, style: SpgTokens.bodyMuted)),
          Expanded(
            child: Text(
              value,
              style: SpgTokens.body.copyWith(fontWeight: FontWeight.w600),
            ),
          ),
          if (onCopy != null)
            IconButton(
              icon: const Icon(Icons.copy_outlined, size: 18),
              tooltip: 'Copy UTR',
              onPressed: onCopy,
              padding: EdgeInsets.zero,
              constraints: const BoxConstraints(),
            ),
        ],
      ),
    );
  }
}

