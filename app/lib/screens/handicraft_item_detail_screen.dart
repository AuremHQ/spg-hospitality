import 'package:flutter/material.dart';

import '../design_tokens.dart';
import '../models/handicraft_model.dart';
import '../services/api_service.dart';
import '../services/handicraft_api.dart';

/// Handicraft item detail — Phase 6, blueprint Section 19
/// (Handicrafts screens, Phase 2).
///
/// Photo, description, price and stock, with the partner discount
/// shown as the discounted price. "Apply discount" records one
/// redemption with the backend — the customer then shows this screen
/// at the store and pays the discounted price there. The app never
/// takes payment for handicrafts.
class HandicraftItemDetailScreen extends StatefulWidget {
  const HandicraftItemDetailScreen({super.key, required this.item, this.api});

  final HandicraftItem item;

  /// Injected for widget tests; defaults to the real [ApiService].
  final HandicraftApi? api;

  @override
  State<HandicraftItemDetailScreen> createState() =>
      _HandicraftItemDetailScreenState();
}

class _HandicraftItemDetailScreenState
    extends State<HandicraftItemDetailScreen> {
  HandicraftApi get _api => widget.api ?? ApiService.instance;

  late HandicraftItem _item;
  bool _applying = false;
  String? _message;
  String? _error;

  @override
  void initState() {
    super.initState();
    _item = widget.item;
  }

  Future<void> _applyDiscount() async {
    final discount = _item.bestDiscount;
    if (discount == null) return;
    setState(() {
      _applying = true;
      _message = null;
      _error = null;
    });
    try {
      final updated = await _api.redeemDiscount(discount.id, price: _item.price);
      if (!mounted) return;
      setState(() {
        _applying = false;
        _message = 'Discount applied — show this screen at the store and '
            'pay ${_item.discountedPriceLabel}. '
            'Redemptions so far: ${updated.redemptions}.';
      });
    } on ApiException catch (e) {
      if (!mounted) return;
      setState(() {
        _applying = false;
        _error = e.message;
      });
    } on Object {
      if (!mounted) return;
      setState(() {
        _applying = false;
        _error = 'No connection. Check your internet and try again.';
      });
    }
  }

  @override
  Widget build(BuildContext context) {
    final item = _item;
    final discount = item.bestDiscount;
    return Scaffold(
      appBar: AppBar(title: Text(item.name)),
      body: SingleChildScrollView(
        padding: const EdgeInsets.all(SpgTokens.margin),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            if (item.photo != null && item.photo!.isNotEmpty)
              ClipRRect(
                borderRadius: BorderRadius.circular(SpgTokens.cardRadius),
                child: Image.network(
                  item.photo!,
                  height: 220,
                  fit: BoxFit.cover,
                  errorBuilder: (context, error, stackTrace) => Container(
                    height: 220,
                    color: SpgTokens.cream,
                    alignment: Alignment.center,
                    child: const Icon(
                      Icons.image_outlined,
                      size: 56,
                      color: SpgTokens.muted,
                    ),
                  ),
                ),
              ),
            const SizedBox(height: SpgTokens.gapMedium),
            Container(
              decoration: SpgTokens.cardDecoration,
              padding: const EdgeInsets.all(SpgTokens.margin),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(item.name, style: SpgTokens.headingMedium),
                  if (item.storeName != null) ...[
                    const SizedBox(height: 4),
                    Text(item.storeName!, style: SpgTokens.bodyMuted),
                  ],
                  if (item.description != null &&
                      item.description!.isNotEmpty) ...[
                    const SizedBox(height: SpgTokens.gapSmall),
                    Text(item.description!, style: SpgTokens.body),
                  ],
                  const SizedBox(height: SpgTokens.gapSmall),
                  if (discount != null)
                    Row(
                      children: [
                        Text(
                          item.priceLabel,
                          style: const TextStyle(
                            decoration: TextDecoration.lineThrough,
                            color: SpgTokens.muted,
                            fontSize: 16,
                          ),
                        ),
                        const SizedBox(width: SpgTokens.gapSmall),
                        Text(
                          item.discountedPriceLabel,
                          style: SpgTokens.headingMedium,
                        ),
                        const SizedBox(width: SpgTokens.gapSmall),
                        Container(
                          padding: const EdgeInsets.symmetric(
                            horizontal: 8,
                            vertical: 2,
                          ),
                          decoration: BoxDecoration(
                            color: SpgTokens.gold,
                            borderRadius: BorderRadius.circular(8),
                          ),
                          child: Text(
                            discount.label,
                            style: const TextStyle(
                              color: SpgTokens.surface,
                              fontSize: 12,
                              fontWeight: FontWeight.w700,
                            ),
                          ),
                        ),
                      ],
                    )
                  else
                    Text(item.priceLabel, style: SpgTokens.headingMedium),
                  const SizedBox(height: 4),
                  Text(item.stockLabel, style: SpgTokens.bodyMuted),
                  if (discount != null &&
                      discount.terms != null &&
                      discount.terms!.isNotEmpty) ...[
                    const SizedBox(height: 4),
                    Text(discount.terms!, style: SpgTokens.bodyMuted),
                  ],
                ],
              ),
            ),
            if (discount != null) ...[
              const SizedBox(height: SpgTokens.gapLarge),
              ElevatedButton(
                onPressed:
                    !item.isBuyable || _applying ? null : _applyDiscount,
                child: Text(
                  _applying
                      ? 'Applying…'
                      : 'Apply discount — pay ${item.discountedPriceLabel} at the store',
                ),
              ),
            ],
            if (_message != null) ...[
              const SizedBox(height: SpgTokens.gapMedium),
              Text(
                _message!,
                style: const TextStyle(color: SpgTokens.success),
              ),
            ],
            if (_error != null) ...[
              const SizedBox(height: SpgTokens.gapMedium),
              Text(_error!, style: const TextStyle(color: SpgTokens.error)),
            ],
            if (!item.isBuyable) ...[
              const SizedBox(height: SpgTokens.gapMedium),
              const Text(
                'This item is not available right now.',
                style: SpgTokens.bodyMuted,
              ),
            ],
          ],
        ),
      ),
    );
  }
}
