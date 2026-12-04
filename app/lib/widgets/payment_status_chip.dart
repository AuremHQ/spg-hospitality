import 'package:flutter/material.dart';

import '../design_tokens.dart';

/// Payment status chip — shared by the payment history and receipt
/// screens. Colours: pending gold, confirmed green, disputed red,
/// refunded muted.
class PaymentStatusChip extends StatelessWidget {
  const PaymentStatusChip({super.key, required this.status});

  final String status;

  @override
  Widget build(BuildContext context) {
    final Color color;
    final String label;
    switch (status) {
      case 'confirmed':
        color = SpgTokens.success;
        label = 'Confirmed';
      case 'disputed':
        color = SpgTokens.error;
        label = 'Disputed';
      case 'refunded':
        color = SpgTokens.muted;
        label = 'Refunded';
      case 'pending':
      default:
        color = SpgTokens.gold;
        label = 'Pending';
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
