import 'package:flutter/material.dart';

import '../design_tokens.dart';
import '../models/menu_model.dart';
import '../models/restaurant_model.dart';
import '../services/api_service.dart';
import '../services/call_api.dart';
import '../services/restaurant_api.dart';
import '../widgets/call_restaurant_button.dart';
import '../widgets/state_views.dart';
import 'call_history_screen.dart';
import 'discovery_screen.dart';

/// Restaurant detail — Phase 1.
/// Loads GET /restaurants/:id (info, weekly hours, active offers, table
/// summary) and GET /restaurants/:id/menu in parallel.
///
/// PLACEHOLDER RULE: seeded menu names and prices are placeholders. Names
/// are shown verbatim with their "PLACEHOLDER —" prefix, a null price
/// renders as "Price to be confirmed", and a banner says the menu is a
/// sample to be confirmed by the restaurant. Never invent a dish or price.
class RestaurantDetailScreen extends StatefulWidget {
  const RestaurantDetailScreen({
    super.key,
    required this.restaurantId,
    this.api,
    this.callApi,
    this.initial,
  });

  final String restaurantId;

  /// Injected for widget tests; defaults to the real [ApiService].
  final RestaurantApi? api;

  /// Injected for widget tests; defaults to the real [ApiService].
  final CallApi? callApi;

  /// List item from discovery, used for the title while loading.
  final Restaurant? initial;

  @override
  State<RestaurantDetailScreen> createState() =>
      _RestaurantDetailScreenState();
}

class _RestaurantDetailScreenState extends State<RestaurantDetailScreen> {
  RestaurantApi get _api => widget.api ?? ApiService.instance;

  RestaurantDetail? _detail;
  List<MenuItem> _menu = <MenuItem>[];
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
      final results = await Future.wait(<Future<Object>>[
        _api.getRestaurant(widget.restaurantId),
        _api.getRestaurantMenu(widget.restaurantId),
      ]);
      if (!mounted) return;
      setState(() {
        _detail = results[0] as RestaurantDetail;
        _menu = results[1] as List<MenuItem>;
        _loading = false;
        _error = null;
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
    final title = _detail?.restaurant.name ?? widget.initial?.name ?? '';
    return Scaffold(
      appBar: AppBar(title: Text(title)),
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
    final detail = _detail;
    if (detail == null) {
      return const EmptyView(
        title: 'Restaurant not found',
        message: 'This restaurant may have been removed.',
        icon: Icons.restaurant_outlined,
      );
    }
    final restaurant = detail.restaurant;
    final setMenus = _menu.where((item) => item.isFixedPrice).toList();
    final alaCarte = _menu.where((item) => !item.isFixedPrice).toList();
    final categories = <String>[];
    for (final item in alaCarte) {
      if (!categories.contains(item.category)) categories.add(item.category);
    }
    categories.sort();
    return SingleChildScrollView(
      padding: const EdgeInsets.all(SpgTokens.margin),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          _InfoCard(detail: detail),
          const SizedBox(height: SpgTokens.gapMedium),
          _HoursCard(detail: detail),
          if (detail.offers.isNotEmpty) ...[
            const SizedBox(height: SpgTokens.gapMedium),
            _OffersCard(offers: detail.offers),
          ],
          if (_menu.isNotEmpty) ...[
            const SizedBox(height: SpgTokens.gapMedium),
            _MenuCard(
              setMenus: setMenus,
              alaCarte: alaCarte,
              categories: categories,
            ),
          ],
          const SizedBox(height: SpgTokens.gapLarge),
          ElevatedButton.icon(
            onPressed: () => Navigator.of(context).pushNamed(
              '/booking',
              arguments: <String, String>{
                'restaurantId': restaurant.id,
                'restaurantName': restaurant.name,
              },
            ),
            icon: const Icon(Icons.table_restaurant_outlined),
            label: const Text('Book a table'),
          ),
          const SizedBox(height: SpgTokens.gapMedium),
          CallRestaurantButton(
            restaurantId: restaurant.id,
            restaurantName: restaurant.name,
            api: widget.callApi,
            filled: false,
          ),
          TextButton.icon(
            onPressed: () => Navigator.of(context).push(
              MaterialPageRoute<void>(
                builder: (context) => CallHistoryScreen(
                  restaurantId: restaurant.id,
                  restaurantName: restaurant.name,
                  api: widget.callApi,
                ),
              ),
            ),
            icon: const Icon(Icons.history_outlined),
            label: const Text('Call history'),
          ),
          TextButton.icon(
            onPressed: () => Navigator.of(context).pushNamed(
              '/reviews',
              arguments: <String, String>{
                'restaurantId': restaurant.id,
                'restaurantName': restaurant.name,
              },
            ),
            icon: const Icon(Icons.star_outline),
            label: const Text('Reviews'),
          ),
          TextButton.icon(
            onPressed: () => Navigator.of(context).pushNamed(
              '/join-waitlist',
              arguments: <String, String>{
                'restaurantId': restaurant.id,
                'restaurantName': restaurant.name,
              },
            ),
            icon: const Icon(Icons.hourglass_empty_outlined),
            label: const Text('Join waitlist'),
          ),
          TextButton.icon(
            onPressed: () => Navigator.of(context).pushNamed(
              '/my-waitlist',
              arguments: <String, String>{
                'restaurantId': restaurant.id,
                'restaurantName': restaurant.name,
              },
            ),
            icon: const Icon(Icons.list_outlined),
            label: const Text('My waitlist status'),
          ),
        ],
      ),
    );
  }
}

class _InfoCard extends StatelessWidget {
  const _InfoCard({required this.detail});

  final RestaurantDetail detail;

  @override
  Widget build(BuildContext context) {
    final restaurant = detail.restaurant;
    return Container(
      decoration: SpgTokens.cardDecoration,
      padding: const EdgeInsets.all(SpgTokens.margin),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Expanded(
                child: Text(
                  restaurant.name,
                  style: SpgTokens.headingMedium,
                ),
              ),
              const SizedBox(width: SpgTokens.gapSmall),
              OpenNowBadge(isOpenNow: restaurant.isOpenNow),
            ],
          ),
          const SizedBox(height: 4),
          Text(restaurant.cuisineLabel, style: SpgTokens.bodyMuted),
          const SizedBox(height: 4),
          Row(
            children: [
              const Icon(Icons.star, size: 16, color: SpgTokens.gold),
              const SizedBox(width: 4),
              Text(restaurant.ratingLabel, style: SpgTokens.body),
              const SizedBox(width: SpgTokens.gapMedium),
              Text(restaurant.priceLabel, style: SpgTokens.bodyMuted),
            ],
          ),
          const SizedBox(height: SpgTokens.gapSmall),
          Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              const Icon(
                Icons.place_outlined,
                size: 16,
                color: SpgTokens.muted,
              ),
              const SizedBox(width: 4),
              Expanded(
                child: Text(restaurant.address, style: SpgTokens.body),
              ),
            ],
          ),
          if (detail.tableSummary != null) ...[
            const SizedBox(height: 4),
            Row(
              children: [
                const Icon(
                  Icons.table_restaurant_outlined,
                  size: 16,
                  color: SpgTokens.muted,
                ),
                const SizedBox(width: 4),
                Text(
                  detail.tableSummary!.label,
                  style: SpgTokens.bodyMuted,
                ),
              ],
            ),
          ],
          const SizedBox(height: SpgTokens.gapSmall),
          _PhotosPlaceholder(photos: restaurant.photos),
        ],
      ),
    );
  }
}

/// Photos are not seeded yet: show a placeholder strip. Real photo URLs
/// render when the backend returns them.
class _PhotosPlaceholder extends StatelessWidget {
  const _PhotosPlaceholder({required this.photos});

  final List<String> photos;

  @override
  Widget build(BuildContext context) {
    if (photos.isEmpty) {
      return Container(
        height: 120,
        decoration: BoxDecoration(
          color: const Color(0xFFF0EDE4),
          borderRadius: BorderRadius.circular(SpgTokens.cardRadius),
        ),
        child: const Center(
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              Icon(Icons.photo_outlined, size: 32, color: SpgTokens.muted),
              SizedBox(height: 4),
              Text('Photos coming soon', style: SpgTokens.caption),
            ],
          ),
        ),
      );
    }
    return SizedBox(
      height: 120,
      child: ListView.builder(
        scrollDirection: Axis.horizontal,
        itemCount: photos.length,
        itemBuilder: (context, index) {
          return Padding(
            padding: const EdgeInsets.only(right: SpgTokens.gapSmall),
            child: ClipRRect(
              borderRadius: BorderRadius.circular(SpgTokens.cardRadius),
              child: Image.network(
                photos[index],
                width: 160,
                height: 120,
                fit: BoxFit.cover,
                errorBuilder: (context, error, stackTrace) {
                  return Container(
                    width: 160,
                    height: 120,
                    color: const Color(0xFFF0EDE4),
                    child: const Icon(
                      Icons.broken_image_outlined,
                      color: SpgTokens.muted,
                    ),
                  );
                },
              ),
            ),
          );
        },
      ),
    );
  }
}

class _HoursCard extends StatelessWidget {
  const _HoursCard({required this.detail});

  final RestaurantDetail detail;

  @override
  Widget build(BuildContext context) {
    final hours = detail.sortedHours;
    final today = DateTime.now().weekday % 7;
    return Container(
      decoration: SpgTokens.cardDecoration,
      padding: const EdgeInsets.all(SpgTokens.margin),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          const Text('Opening hours', style: SpgTokens.headingSmall),
          const SizedBox(height: SpgTokens.gapSmall),
          if (hours.isEmpty)
            const Text(
              'Opening hours to be confirmed.',
              style: SpgTokens.bodyMuted,
            )
          else
            for (final hour in hours)
              Padding(
                padding: const EdgeInsets.symmetric(vertical: 3),
                child: Row(
                  children: [
                    Expanded(
                      child: Text(
                        hour.dayLabel,
                        style: SpgTokens.body.copyWith(
                          fontWeight: hour.dayOfWeek == today
                              ? FontWeight.w700
                              : FontWeight.w400,
                        ),
                      ),
                    ),
                    if (hour.dayOfWeek == today)
                      Container(
                        margin: const EdgeInsets.only(right: SpgTokens.gapSmall),
                        padding: const EdgeInsets.symmetric(
                          horizontal: 6,
                          vertical: 2,
                        ),
                        decoration: BoxDecoration(
                          color: SpgTokens.navy,
                          borderRadius: BorderRadius.circular(6),
                        ),
                        child: const Text(
                          'Today',
                          style: TextStyle(
                            color: SpgTokens.surface,
                            fontSize: 11,
                            fontWeight: FontWeight.w600,
                          ),
                        ),
                      ),
                    Text(hour.hoursLabel, style: SpgTokens.bodyMuted),
                  ],
                ),
              ),
        ],
      ),
    );
  }
}

class _OffersCard extends StatelessWidget {
  const _OffersCard({required this.offers});

  final List<Offer> offers;

  @override
  Widget build(BuildContext context) {
    return Container(
      decoration: SpgTokens.cardDecoration,
      padding: const EdgeInsets.all(SpgTokens.margin),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          const Text('Active offers', style: SpgTokens.headingSmall),
          const SizedBox(height: SpgTokens.gapSmall),
          for (final offer in offers)
            Padding(
              padding: const EdgeInsets.symmetric(vertical: 4),
              child: Row(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Container(
                    padding: const EdgeInsets.symmetric(
                      horizontal: 8,
                      vertical: 2,
                    ),
                    decoration: BoxDecoration(
                      color: SpgTokens.cream,
                      borderRadius: BorderRadius.circular(8),
                      border: Border.all(color: SpgTokens.goldLight),
                    ),
                    child: Text(
                      offer.valueLabel,
                      style: const TextStyle(
                        color: SpgTokens.gold,
                        fontWeight: FontWeight.w700,
                        fontSize: 13,
                      ),
                    ),
                  ),
                  const SizedBox(width: SpgTokens.gapSmall),
                  Expanded(
                    child: Text(offer.terms, style: SpgTokens.body),
                  ),
                ],
              ),
            ),
        ],
      ),
    );
  }
}

class _MenuCard extends StatelessWidget {
  const _MenuCard({
    required this.setMenus,
    required this.alaCarte,
    required this.categories,
  });

  final List<MenuItem> setMenus;
  final List<MenuItem> alaCarte;
  final List<String> categories;

  @override
  Widget build(BuildContext context) {
    return Container(
      decoration: SpgTokens.cardDecoration,
      padding: const EdgeInsets.all(SpgTokens.margin),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          const Text('Menu', style: SpgTokens.headingSmall),
          const SizedBox(height: SpgTokens.gapSmall),
          Container(
            padding: const EdgeInsets.all(10),
            decoration: BoxDecoration(
              color: SpgTokens.cream,
              borderRadius: BorderRadius.circular(8),
              border: Border.all(color: SpgTokens.goldLight),
            ),
            child: const Text(
              'Sample menu — dish names and prices are placeholders '
              'to be confirmed by the restaurant.',
              style: SpgTokens.caption,
            ),
          ),
          if (setMenus.isNotEmpty) ...[
            const SizedBox(height: SpgTokens.gapMedium),
            const Text('Set menu', style: SpgTokens.headingSmall),
            for (final setMenu in setMenus) _SetMenuSection(menu: setMenu),
          ],
          if (alaCarte.isNotEmpty) ...[
            const SizedBox(height: SpgTokens.gapMedium),
            const Text('A la carte', style: SpgTokens.headingSmall),
            for (final category in categories)
              _AlaCarteSection(
                category: category,
                items: alaCarte
                    .where((item) => item.category == category)
                    .toList(),
              ),
          ],
        ],
      ),
    );
  }
}

class _SetMenuSection extends StatelessWidget {
  const _SetMenuSection({required this.menu});

  final MenuItem menu;

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.only(top: SpgTokens.gapSmall),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              Expanded(
                child: Text(
                  menu.name,
                  style: SpgTokens.body.copyWith(
                    fontWeight: FontWeight.w700,
                  ),
                ),
              ),
              Text(menu.priceLabel, style: SpgTokens.bodyMuted),
            ],
          ),
          if (menu.timings != null && menu.timings!.isNotEmpty)
            Text(menu.timings!, style: SpgTokens.caption),
          const SizedBox(height: 4),
          for (final dish in menu.sortedDishes)
            Padding(
              padding: const EdgeInsets.symmetric(vertical: 2),
              child: Row(
                children: [
                  const Icon(
                    Icons.restaurant_menu_outlined,
                    size: 14,
                    color: SpgTokens.muted,
                  ),
                  const SizedBox(width: 6),
                  Expanded(
                    child: Text(dish.dishName, style: SpgTokens.body),
                  ),
                ],
              ),
            ),
        ],
      ),
    );
  }
}

class _AlaCarteSection extends StatelessWidget {
  const _AlaCarteSection({required this.category, required this.items});

  final String category;
  final List<MenuItem> items;

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.only(top: SpgTokens.gapSmall),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(
            _categoryLabel(category),
            style: SpgTokens.body.copyWith(fontWeight: FontWeight.w700),
          ),
          const SizedBox(height: 4),
          for (final item in items)
            Padding(
              padding: const EdgeInsets.symmetric(vertical: 4),
              child: Opacity(
                opacity: item.available ? 1.0 : 0.5,
                child: Row(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    _VegMark(veg: item.veg),
                    const SizedBox(width: 6),
                    Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(item.name, style: SpgTokens.body),
                          if (item.description != null &&
                              item.description!.isNotEmpty)
                            Text(
                              item.description!,
                              style: SpgTokens.caption,
                            ),
                          if (!item.available)
                            const Text(
                              'Not available',
                              style: TextStyle(
                                fontSize: 12,
                                color: SpgTokens.error,
                              ),
                            ),
                        ],
                      ),
                    ),
                    const SizedBox(width: SpgTokens.gapSmall),
                    Text(item.priceLabel, style: SpgTokens.bodyMuted),
                  ],
                ),
              ),
            ),
        ],
      ),
    );
  }

  String _categoryLabel(String category) {
    if (category.isEmpty) return 'Other';
    return category[0].toUpperCase() + category.substring(1);
  }
}

/// Small square veg mark: green for veg, brown for non-veg, none when
/// unknown. Set-menu dishes carry no veg flag, so they show no mark.
class _VegMark extends StatelessWidget {
  const _VegMark({required this.veg});

  final bool? veg;

  @override
  Widget build(BuildContext context) {
    if (veg == null) return const SizedBox(width: 14);
    return Container(
      width: 14,
      height: 14,
      margin: const EdgeInsets.only(top: 2),
      decoration: BoxDecoration(
        border: Border.all(
          color: veg! ? SpgTokens.success : const Color(0xFF8B4513),
          width: 1.5,
        ),
        borderRadius: BorderRadius.circular(3),
      ),
      child: Center(
        child: Container(
          width: 6,
          height: 6,
          decoration: BoxDecoration(
            color: veg! ? SpgTokens.success : const Color(0xFF8B4513),
            shape: BoxShape.circle,
          ),
        ),
      ),
    );
  }
}
