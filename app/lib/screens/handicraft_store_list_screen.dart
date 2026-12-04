import 'package:flutter/material.dart';

import '../design_tokens.dart';
import '../models/handicraft_model.dart';
import '../services/api_service.dart';
import '../services/handicraft_api.dart';
import '../widgets/state_views.dart';
import 'handicraft_store_detail_screen.dart';

/// Handicraft stores list — Phase 6, blueprint Section 19
/// (Handicrafts screens, Phase 2).
///
/// A list of artisan & gift stores (photo, name, area, rating). Tap a
/// store to open its item catalog. Owner contact is hidden by the
/// backend and never shown.
class HandicraftStoreListScreen extends StatefulWidget {
  const HandicraftStoreListScreen({super.key, this.api});

  /// Injected for widget tests; defaults to the real [ApiService].
  final HandicraftApi? api;

  @override
  State<HandicraftStoreListScreen> createState() =>
      _HandicraftStoreListScreenState();
}

class _HandicraftStoreListScreenState
    extends State<HandicraftStoreListScreen> {
  HandicraftApi get _api => widget.api ?? ApiService.instance;

  List<HandicraftStore> _stores = <HandicraftStore>[];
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
      final stores = await _api.getStores();
      if (!mounted) return;
      setState(() {
        _stores = stores;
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

  void _openStore(HandicraftStore store) {
    Navigator.of(context).push(
      MaterialPageRoute<void>(
        builder: (context) => HandicraftStoreDetailScreen(
          store: store,
          api: widget.api,
        ),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('Handicrafts')),
      body: _loading
          ? const LoadingSkeleton(rows: 4)
          : _error != null
              ? ErrorView(message: _error!, onRetry: _load)
              : _stores.isEmpty
                  ? const EmptyView(
                      title: 'No stores yet',
                      message: 'No artisan stores listed yet — check back soon',
                      icon: Icons.storefront_outlined,
                    )
                  : ListView.builder(
                      padding: const EdgeInsets.all(SpgTokens.margin),
                      itemCount: _stores.length,
                      itemBuilder: (context, index) {
                        final store = _stores[index];
                        return Padding(
                          padding: const EdgeInsets.only(
                            bottom: SpgTokens.gapMedium,
                          ),
                          child: InkWell(
                            onTap: () => _openStore(store),
                            borderRadius: BorderRadius.circular(
                              SpgTokens.cardRadius,
                            ),
                            child: Container(
                              decoration: SpgTokens.cardDecoration,
                              padding: const EdgeInsets.all(SpgTokens.margin),
                              child: Row(
                                children: [
                                  if (store.photoUrl != null)
                                    ClipRRect(
                                      borderRadius: BorderRadius.circular(8),
                                      child: Image.network(
                                        store.photoUrl!,
                                        width: 64,
                                        height: 64,
                                        fit: BoxFit.cover,
                                        errorBuilder:
                                            (context, error, stackTrace) =>
                                                const Icon(
                                          Icons.storefront_outlined,
                                          size: 48,
                                          color: SpgTokens.muted,
                                        ),
                                      ),
                                    )
                                  else
                                    const Icon(
                                      Icons.storefront_outlined,
                                      size: 48,
                                      color: SpgTokens.muted,
                                    ),
                                  const SizedBox(width: SpgTokens.gapMedium),
                                  Expanded(
                                    child: Column(
                                      crossAxisAlignment:
                                          CrossAxisAlignment.start,
                                      children: [
                                        Text(
                                          store.name,
                                          style: SpgTokens.headingSmall,
                                        ),
                                        const SizedBox(height: 4),
                                        if (store.address != null)
                                          Text(
                                            store.address!,
                                            style: SpgTokens.bodyMuted,
                                          ),
                                        const SizedBox(height: 4),
                                        Text(
                                          '★ ${store.ratingLabel}',
                                          style: SpgTokens.body,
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
                        );
                      },
                    ),
    );
  }
}
