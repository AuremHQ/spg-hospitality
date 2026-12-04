import 'package:flutter/material.dart';

import '../design_tokens.dart';
import '../models/offer_loyalty_model.dart';
import '../services/api_service.dart';
import '../services/offers_api.dart';
import '../widgets/state_views.dart';

/// Offers list — Phase 6, blueprint Section 14 item 12.
///
/// Restaurant offers and repeat-customer offers (tabs). Each card
/// shows the offer, the restaurant it belongs to, its validity window
/// and its terms. There is no loyalty-points currency — repeat offers
/// are offer rows flagged for repeat customers.
class OffersScreen extends StatefulWidget {
  const OffersScreen({super.key, this.api});

  /// Injected for widget tests; defaults to the real [ApiService].
  final OffersApi? api;

  @override
  State<OffersScreen> createState() => _OffersScreenState();
}

class _OffersScreenState extends State<OffersScreen> {
  OffersApi get _api => widget.api ?? ApiService.instance;

  List<Offer> _offers = <Offer>[];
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
      final offers = await _api.getOffers();
      if (!mounted) return;
      setState(() {
        _offers = offers;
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

  @override
  Widget build(BuildContext context) {
    final all = _offers.where((offer) => offer.isCurrentlyValid).toList();
    final repeat = all.where((offer) => offer.repeatCustomer).toList();
    return DefaultTabController(
      length: 2,
      child: Scaffold(
        appBar: AppBar(
          title: const Text('Offers'),
          bottom: const TabBar(
            tabs: <Widget>[
              Tab(text: 'All offers'),
              Tab(text: 'For repeat customers'),
            ],
          ),
        ),
        body: _loading
            ? const LoadingSkeleton(rows: 4)
            : _error != null
                ? ErrorView(message: _error!, onRetry: _load)
                : TabBarView(
                    children: [
                      _OfferList(
                        offers: all,
                        emptyMessage:
                            'No offers right now — check back soon',
                      ),
                      _OfferList(
                        offers: repeat,
                        emptyMessage:
                            'No repeat-customer offers right now',
                      ),
                    ],
                  ),
      ),
    );
  }
}

class _OfferList extends StatelessWidget {
  const _OfferList({required this.offers, required this.emptyMessage});

  final List<Offer> offers;
  final String emptyMessage;

  @override
  Widget build(BuildContext context) {
    if (offers.isEmpty) {
      return EmptyView(
        title: 'No offers',
        message: emptyMessage,
        icon: Icons.local_offer_outlined,
      );
    }
    return ListView.builder(
      padding: const EdgeInsets.all(SpgTokens.margin),
      itemCount: offers.length,
      itemBuilder: (context, index) {
        final offer = offers[index];
        return Padding(
          padding: const EdgeInsets.only(bottom: SpgTokens.gapMedium),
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
                        offer.typeLabel,
                        style: SpgTokens.headingSmall,
                      ),
                    ),
                    if (offer.repeatCustomer)
                      Container(
                        padding: const EdgeInsets.symmetric(
                          horizontal: 8,
                          vertical: 2,
                        ),
                        decoration: BoxDecoration(
                          color: SpgTokens.gold,
                          borderRadius: BorderRadius.circular(8),
                        ),
                        child: const Text(
                          'REPEAT',
                          style: TextStyle(
                            color: SpgTokens.surface,
                            fontSize: 12,
                            fontWeight: FontWeight.w700,
                          ),
                        ),
                      ),
                  ],
                ),
                const SizedBox(height: 4),
                Text(offer.restaurantLabel, style: SpgTokens.body),
                if (offer.validLabel.isNotEmpty) ...[
                  const SizedBox(height: 4),
                  Text(offer.validLabel, style: SpgTokens.bodyMuted),
                ],
                if (offer.terms != null && offer.terms!.isNotEmpty) ...[
                  const SizedBox(height: 4),
                  Text(offer.terms!, style: SpgTokens.bodyMuted),
                ],
              ],
            ),
          ),
        );
      },
    );
  }
}
