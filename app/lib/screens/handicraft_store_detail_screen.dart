import 'package:flutter/material.dart';

import '../design_tokens.dart';
import '../models/handicraft_model.dart';
import '../services/api_service.dart';
import '../services/handicraft_api.dart';
import '../widgets/state_views.dart';
import 'handicraft_item_detail_screen.dart';

/// Handicraft store page — Phase 6, blueprint Section 19
/// (Handicrafts screens, Phase 2).
///
/// The store's item catalog (photo, price, stock) with the partner
/// discount shown on each item that has one. Tap an item for its
/// detail and the apply-discount action.
class HandicraftStoreDetailScreen extends StatefulWidget {
  const HandicraftStoreDetailScreen({super.key, required this.store, this.api});

  final HandicraftStore store;

  /// Injected for widget tests; defaults to the real [ApiService].
  final HandicraftApi? api;

  @override
  State<HandicraftStoreDetailScreen> createState() =>
      _HandicraftStoreDetailScreenState();
}

class _HandicraftStoreDetailScreenState
    extends State<HandicraftStoreDetailScreen> {
  HandicraftApi get _api => widget.api ?? ApiService.instance;

  List<HandicraftItem> _items = <HandicraftItem>[];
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
      final items = await _api.getStoreItems(widget.store.id);
      if (!mounted) return;
      setState(() {
        _items = items;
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

  void _openItem(HandicraftItem item) {
    Navigator.of(context).push(
      MaterialPageRoute<void>(
        builder: (context) => HandicraftItemDetailScreen(
          item: item,
          api: widget.api,
        ),
      ),
    ).then((_) => _load());
  }

  @override
  Widget build(BuildContext context) {
    final store = widget.store;
    return Scaffold(
      appBar: AppBar(title: Text(store.name)),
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
                            if (store.address != null)
                              Text(store.address!, style: SpgTokens.body),
                            const SizedBox(height: 4),
                            Text(
                              '★ ${store.ratingLabel}',
                              style: SpgTokens.body,
                            ),
                          ],
                        ),
                      ),
                      const SizedBox(height: SpgTokens.gapLarge),
                      const Text('Items', style: SpgTokens.headingSmall),
                      const SizedBox(height: SpgTokens.gapSmall),
                      if (_items.isEmpty)
                        const Text(
                          'No items listed yet.',
                          style: SpgTokens.bodyMuted,
                        )
                      else
                        for (final item in _items)
                          Padding(
                            padding: const EdgeInsets.only(
                              bottom: SpgTokens.gapMedium,
                            ),
                            child: InkWell(
                              onTap: () => _openItem(item),
                              borderRadius: BorderRadius.circular(
                                SpgTokens.cardRadius,
                              ),
                              child: Container(
                                decoration: SpgTokens.cardDecoration,
                                padding: const EdgeInsets.all(
                                  SpgTokens.margin,
                                ),
                                child: Row(
                                  children: [
                                    Expanded(
                                      child: Column(
                                        crossAxisAlignment:
                                            CrossAxisAlignment.start,
                                        children: [
                                          Text(
                                            item.name,
                                            style: SpgTokens.headingSmall,
                                          ),
                                          const SizedBox(height: 4),
                                          if (item.hasDiscount)
                                            Row(
                                              children: [
                                                Text(
                                                  item.priceLabel,
                                                  style: const TextStyle(
                                                    decoration: TextDecoration
                                                        .lineThrough,
                                                    color: SpgTokens.muted,
                                                  ),
                                                ),
                                                const SizedBox(width: 8),
                                                Text(
                                                  item.discountedPriceLabel,
                                                  style: SpgTokens.body,
                                                ),
                                                const SizedBox(width: 8),
                                                Container(
                                                  padding:
                                                      const EdgeInsets.symmetric(
                                                    horizontal: 6,
                                                    vertical: 2,
                                                  ),
                                                  decoration: BoxDecoration(
                                                    color: SpgTokens.gold,
                                                    borderRadius:
                                                        BorderRadius.circular(
                                                      8,
                                                    ),
                                                  ),
                                                  child: Text(
                                                    item.bestDiscount!.label,
                                                    style: const TextStyle(
                                                      color: SpgTokens.surface,
                                                      fontSize: 12,
                                                      fontWeight:
                                                          FontWeight.w700,
                                                    ),
                                                  ),
                                                ),
                                              ],
                                            )
                                          else
                                            Text(
                                              item.priceLabel,
                                              style: SpgTokens.body,
                                            ),
                                          const SizedBox(height: 4),
                                          Text(
                                            item.stockLabel,
                                            style: SpgTokens.bodyMuted,
                                          ),
                                        ],
                                      ),
                                    ),
                                    const Icon(
                                      Icons.chevron_right,
                                      color: SpgTokens.muted,
                                    ),
                                  ],
                                ),
                              ),
                            ),
                          ),
                    ],
                  ),
                ),
    );
  }
}
