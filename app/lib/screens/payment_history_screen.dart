import 'package:flutter/material.dart';

import '../design_tokens.dart';
import '../models/booking_model.dart';
import '../models/payment_model.dart';
import '../services/api_service.dart';
import '../services/payment_api.dart';
import '../widgets/payment_status_chip.dart';
import '../widgets/state_views.dart';
import 'i_paid_screen.dart';
import 'receipt_screen.dart';

/// Payment history for one booking — Phase 3, blueprint Section 6.
///
/// Shows the totals card (recorded vs confirmed vs remaining against
/// the bill) and every payment row with its status — pending /
/// confirmed / disputed — amount, UTR and time. Tap a row to see its
/// receipt. The "I paid" button records another share (bill split).
class PaymentHistoryScreen extends StatefulWidget {
  const PaymentHistoryScreen({super.key, required this.booking, this.api});

  final Booking booking;

  /// Injected for widget tests; defaults to the real [ApiService].
  final PaymentApi? api;

  @override
  State<PaymentHistoryScreen> createState() => _PaymentHistoryScreenState();
}

class _PaymentHistoryScreenState extends State<PaymentHistoryScreen> {
  PaymentApi get _api => widget.api ?? ApiService.instance;

  BookingPayments? _history;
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
      final history = await _api.getBookingPayments(widget.booking.id);
      if (!mounted) return;
      setState(() {
        _history = history;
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

  void _openReceipt(Payment payment) {
    Navigator.of(context).push(
      MaterialPageRoute<void>(
        builder: (context) =>
            ReceiptScreen(paymentId: payment.id, api: widget.api),
      ),
    );
  }

  void _openIPaid() {
    Navigator.of(context)
        .push(
          MaterialPageRoute<void>(
            builder: (context) =>
                IPaidScreen(booking: widget.booking, api: widget.api),
          ),
        )
        .then((_) => _load());
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('Payments')),
      body: _buildBody(),
      floatingActionButton: _history == null
          ? null
          : FloatingActionButton.extended(
              onPressed: _openIPaid,
              icon: const Icon(Icons.payments_outlined),
              label: const Text('I paid'),
            ),
    );
  }

  Widget _buildBody() {
    if (_loading) {
      return const LoadingSkeleton(rows: 4);
    }
    if (_error != null) {
      return ErrorView(message: _error!, onRetry: _load);
    }
    final history = _history;
    if (history == null) {
      return const EmptyView(
        title: 'No payments yet',
        message: 'No payments recorded for this booking yet.',
        icon: Icons.receipt_long_outlined,
      );
    }
    return SingleChildScrollView(
      padding: const EdgeInsets.all(SpgTokens.margin),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          _TotalsCard(
            booking: widget.booking,
            summary: history.summary,
          ),
          const SizedBox(height: SpgTokens.gapMedium),
          if (history.payments.isEmpty)
            const EmptyView(
              title: 'No payments yet',
              message: 'No payments recorded for this booking yet. '
                  'Tap "I paid" after paying by UPI.',
              icon: Icons.receipt_long_outlined,
            )
          else
            for (final payment in history.payments)
              Padding(
                padding: const EdgeInsets.only(bottom: SpgTokens.gapMedium),
                child: _PaymentRow(
                  payment: payment,
                  onTap: () => _openReceipt(payment),
                ),
              ),
        ],
      ),
    );
  }
}

class _TotalsCard extends StatelessWidget {
  const _TotalsCard({required this.booking, required this.summary});

  final Booking booking;
  final PaymentSummary summary;

  @override
  Widget build(BuildContext context) {
    return Container(
      decoration: SpgTokens.cardDecoration,
      padding: const EdgeInsets.all(SpgTokens.margin),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(booking.restaurantLabel, style: SpgTokens.headingSmall),
          Text(
            '${booking.dateLabel} · ${booking.timeLabel}',
            style: SpgTokens.bodyMuted,
          ),
          const SizedBox(height: SpgTokens.gapSmall),
          _TotalsRow(label: 'Recorded', value: '₹${summary.totalRecorded}'),
          _TotalsRow(
            label: 'Confirmed',
            value: '₹${summary.totalConfirmed}',
          ),
          if (summary.totalPending > 0)
            _TotalsRow(
              label: 'Waiting to confirm',
              value: '₹${summary.totalPending}',
            ),
          if (summary.totalDisputed > 0)
            _TotalsRow(
              label: 'Disputed',
              value: '₹${summary.totalDisputed}',
            ),
          if (summary.billKnown) ...[
            _TotalsRow(label: 'Bill total', value: '₹${summary.billAmount}'),
            _TotalsRow(
              label: 'Still to pay',
              value: '₹${summary.remaining ?? 0}',
            ),
            if (summary.isFullyPaid)
              const Padding(
                padding: EdgeInsets.only(top: 4),
                child: Text(
                  'Bill fully paid (confirmed payments cover the bill).',
                  style: TextStyle(
                    fontSize: 13,
                    color: SpgTokens.success,
                    fontWeight: FontWeight.w600,
                  ),
                ),
              ),
          ] else
            const Text(
              'Bill total not set — the restaurant\'s bill is the real '
              'total.',
              style: SpgTokens.caption,
            ),
        ],
      ),
    );
  }
}

class _TotalsRow extends StatelessWidget {
  const _TotalsRow({required this.label, required this.value});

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

class _PaymentRow extends StatelessWidget {
  const _PaymentRow({required this.payment, required this.onTap});

  final Payment payment;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    return InkWell(
      onTap: onTap,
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
                    payment.amountLabel,
                    style: SpgTokens.headingSmall,
                  ),
                ),
                PaymentStatusChip(status: payment.status),
              ],
            ),
            const SizedBox(height: 4),
            Text('UTR ${payment.utr}', style: SpgTokens.body),
            const SizedBox(height: 4),
            Text(payment.recordedLabel, style: SpgTokens.bodyMuted),
          ],
        ),
      ),
    );
  }
}

