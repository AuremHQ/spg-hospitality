import 'dart:async';

import 'package:flutter/material.dart';

import '../design_tokens.dart';
import '../models/restaurant_model.dart';
import '../services/api_service.dart';
import '../services/restaurant_api.dart';
import '../widgets/restaurant_photo.dart';
import '../widgets/state_views.dart';
import 'restaurant_detail_screen.dart';

/// Restaurant discovery — Phase 1.
/// Search + filters (Veg, Serves alcohol, Open now, cuisine, sort) over
/// GET /restaurants. Only `approved` restaurants are listed by the API.
/// Tapping a card opens the restaurant detail screen.
class DiscoveryScreen extends StatefulWidget {
  const DiscoveryScreen({super.key, this.api});

  /// Injected for widget tests; defaults to the real [ApiService].
  final RestaurantApi? api;

  @override
  State<DiscoveryScreen> createState() => _DiscoveryScreenState();
}

class _DiscoveryScreenState extends State<DiscoveryScreen> {
  RestaurantApi get _api => widget.api ?? ApiService.instance;

  final TextEditingController _searchController = TextEditingController();
  Timer? _searchDebounce;

  List<Restaurant> _items = [];
  bool _loading = true;
  bool _loadingMore = false;
  String? _error;
  int _page = 1;
  int _total = 0;
  bool _hasMore = false;

  String? _cuisine; // null = all cuisines
  bool _vegOnly = false;
  bool _alcoholOnly = false;
  bool _openNowOnly = false;
  String _sort = 'rating';

  static const List<String> _sortOptions = <String>[
    'rating',
    'distance',
    'name',
  ];

  static const Map<String, String> _sortLabels = <String, String>{
    'rating': 'Top rated',
    'distance': 'Nearest',
    'name': 'Name A–Z',
  };

  @override
  void initState() {
    super.initState();
    _load();
  }

  @override
  void dispose() {
    _searchDebounce?.cancel();
    _searchController.dispose();
    super.dispose();
  }

  void _onSearchChanged(String value) {
    _searchDebounce?.cancel();
    _searchDebounce = Timer(const Duration(milliseconds: 400), () {
      _load(reset: true);
    });
  }

  Future<void> _load({bool reset = false}) async {
    if (reset) {
      setState(() {
        _loading = true;
        _error = null;
        _page = 1;
      });
    } else if (_items.isEmpty) {
      setState(() {
        _loading = true;
        _error = null;
      });
    }
    try {
      final page = await _api.getRestaurants(
        q: _searchController.text.trim().isEmpty
            ? null
            : _searchController.text.trim(),
        cuisine: _cuisine,
        veg: _vegOnly ? true : null,
        alcohol: _alcoholOnly ? true : null,
        openNow: _openNowOnly ? true : null,
        sort: _sort,
        page: reset ? 1 : _page,
      );
      if (!mounted) return;
      setState(() {
        _items = reset ? page.items : <Restaurant>[..._items, ...page.items];
        _page = page.page;
        _total = page.total;
        _hasMore = page.hasMore;
        _loading = false;
        _loadingMore = false;
        _error = null;
      });
    } on ApiException catch (e) {
      if (!mounted) return;
      setState(() {
        _loading = false;
        _loadingMore = false;
        _error = e.message;
      });
    } on Object {
      if (!mounted) return;
      setState(() {
        _loading = false;
        _loadingMore = false;
        _error = 'No connection. Check your internet and try again.';
      });
    }
  }

  Future<void> _loadMore() async {
    if (_loadingMore || !_hasMore) return;
    setState(() {
      _loadingMore = true;
      _page = _page + 1;
    });
    await _load();
  }

  void _clearFilters() {
    _searchDebounce?.cancel();
    _searchController.clear();
    setState(() {
      _cuisine = null;
      _vegOnly = false;
      _alcoholOnly = false;
      _openNowOnly = false;
      _sort = 'rating';
    });
    _load(reset: true);
  }

  bool get _hasActiveFilters =>
      _searchController.text.trim().isNotEmpty ||
      _cuisine != null ||
      _vegOnly ||
      _alcoholOnly ||
      _openNowOnly;

  List<String> get _cuisineOptions {
    final seen = <String>{};
    for (final item in _items) {
      seen.addAll(item.cuisines);
    }
    if (_cuisine != null) seen.add(_cuisine!);
    final options = seen.toList()..sort();
    return options;
  }

  void _openDetail(Restaurant restaurant) {
    Navigator.of(context).push(
      MaterialPageRoute<void>(
        builder: (context) => RestaurantDetailScreen(
          restaurantId: restaurant.id,
          api: widget.api,
          initial: restaurant,
        ),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('Restaurants')),
      body: Column(
        children: [
          _buildFilters(),
          Expanded(child: _buildBody()),
        ],
      ),
    );
  }

  Widget _buildFilters() {
    return Container(
      padding: const EdgeInsets.fromLTRB(
        SpgTokens.margin,
        SpgTokens.gapSmall,
        SpgTokens.margin,
        SpgTokens.gapSmall,
      ),
      decoration: const BoxDecoration(
        color: SpgTokens.surface,
        border: Border(bottom: BorderSide(color: Color(0xFFE8E2D5))),
      ),
      child: Column(
        children: [
          TextField(
            controller: _searchController,
            onChanged: _onSearchChanged,
            textInputAction: TextInputAction.search,
            onSubmitted: (_) => _load(reset: true),
            decoration: const InputDecoration(
              hintText: 'Search restaurants or cuisines',
              prefixIcon: Icon(Icons.search_outlined),
            ),
          ),
          const SizedBox(height: SpgTokens.gapSmall),
          Row(
            children: [
              Expanded(
                child: DropdownButtonFormField<String>(
                  key: const Key('cuisine-picker'),
                  value: _cuisine,
                  decoration: const InputDecoration(
                    hintText: 'All cuisines',
                    contentPadding: EdgeInsets.symmetric(
                      horizontal: SpgTokens.margin,
                      vertical: 10,
                    ),
                  ),
                  items: <DropdownMenuItem<String>>[
                    const DropdownMenuItem<String>(
                      value: null,
                      child: Text('All cuisines'),
                    ),
                    for (final cuisine in _cuisineOptions)
                      DropdownMenuItem<String>(
                        value: cuisine,
                        child: Text(cuisine),
                      ),
                  ],
                  onChanged: (value) {
                    setState(() => _cuisine = value);
                    _load(reset: true);
                  },
                ),
              ),
              const SizedBox(width: SpgTokens.gapSmall),
              Expanded(
                child: DropdownButtonFormField<String>(
                  key: const Key('sort-picker'),
                  value: _sort,
                  decoration: const InputDecoration(
                    contentPadding: EdgeInsets.symmetric(
                      horizontal: SpgTokens.margin,
                      vertical: 10,
                    ),
                  ),
                  items: <DropdownMenuItem<String>>[
                    for (final option in _sortOptions)
                      DropdownMenuItem<String>(
                        value: option,
                        child: Text(_sortLabels[option] ?? option),
                      ),
                  ],
                  onChanged: (value) {
                    if (value == null) return;
                    setState(() => _sort = value);
                    _load(reset: true);
                  },
                ),
              ),
            ],
          ),
          const SizedBox(height: SpgTokens.gapSmall),
          SingleChildScrollView(
            scrollDirection: Axis.horizontal,
            child: Row(
              children: [
                FilterChip(
                  key: const Key('filter-veg'),
                  label: const Text('Veg'),
                  selected: _vegOnly,
                  onSelected: (selected) {
                    setState(() => _vegOnly = selected);
                    _load(reset: true);
                  },
                ),
                const SizedBox(width: SpgTokens.gapSmall),
                FilterChip(
                  key: const Key('filter-alcohol'),
                  label: const Text('Serves alcohol'),
                  selected: _alcoholOnly,
                  onSelected: (selected) {
                    setState(() => _alcoholOnly = selected);
                    _load(reset: true);
                  },
                ),
                const SizedBox(width: SpgTokens.gapSmall),
                FilterChip(
                  key: const Key('filter-open-now'),
                  label: const Text('Open now'),
                  selected: _openNowOnly,
                  onSelected: (selected) {
                    setState(() => _openNowOnly = selected);
                    _load(reset: true);
                  },
                ),
                if (_hasActiveFilters) ...[
                  const SizedBox(width: SpgTokens.gapSmall),
                  TextButton(
                    onPressed: _clearFilters,
                    child: const Text('Clear'),
                  ),
                ],
              ],
            ),
          ),
        ],
      ),
    );
  }

  Widget _buildBody() {
    if (_loading) return const LoadingSkeleton();
    if (_error != null) {
      return ErrorView(message: _error!, onRetry: () => _load(reset: true));
    }
    if (_items.isEmpty) {
      return EmptyView(
        title: 'No restaurants found',
        message: _hasActiveFilters
            ? 'Nothing matches these filters. Try a different search or '
                'clear the filters.'
            : 'No restaurants are listed yet. Check back soon.',
        icon: Icons.restaurant_outlined,
        actionLabel: _hasActiveFilters ? 'Clear filters' : null,
        onAction: _hasActiveFilters ? _clearFilters : null,
      );
    }
    return RefreshIndicator(
      onRefresh: () => _load(reset: true),
      color: SpgTokens.navy,
      child: ListView.builder(
        padding: const EdgeInsets.all(SpgTokens.margin),
        itemCount: _items.length + (_hasMore ? 1 : 0),
        itemBuilder: (context, index) {
          if (index >= _items.length) {
            return Padding(
              padding: const EdgeInsets.symmetric(vertical: SpgTokens.gapSmall),
              child: ElevatedButton(
                onPressed: _loadingMore ? null : _loadMore,
                child: Text(_loadingMore ? 'Loading…' : 'Load more'),
              ),
            );
          }
          return _RestaurantCard(
            restaurant: _items[index],
            onTap: () => _openDetail(_items[index]),
          );
        },
      ),
    );
  }
}

class _RestaurantCard extends StatelessWidget {
  const _RestaurantCard({required this.restaurant, required this.onTap});

  final Restaurant restaurant;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    return Container(
      key: Key('restaurant-card-${restaurant.id}'),
      margin: const EdgeInsets.only(bottom: SpgTokens.gapMedium),
      decoration: SpgTokens.cardDecoration,
      child: InkWell(
        onTap: onTap,
        borderRadius: BorderRadius.circular(SpgTokens.cardRadius),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            RestaurantPhoto(
              restaurantName: restaurant.name,
              photos: restaurant.photos,
              height: 140,
            ),
            Padding(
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
                          style: SpgTokens.headingSmall,
                        ),
                      ),
                      const SizedBox(width: SpgTokens.gapSmall),
                      OpenNowBadge(isOpenNow: restaurant.isOpenNow),
                    ],
                  ),
                  const SizedBox(height: 4),
                  Text(restaurant.cuisineLabel, style: SpgTokens.bodyMuted),
                  const SizedBox(height: 4),
                  Text(restaurant.address, style: SpgTokens.bodyMuted),
                  const SizedBox(height: SpgTokens.gapSmall),
                  Row(
                    children: [
                      const Icon(
                        Icons.star,
                        size: 16,
                        color: SpgTokens.gold,
                      ),
                      const SizedBox(width: 4),
                      Text(restaurant.ratingLabel, style: SpgTokens.body),
                      const SizedBox(width: SpgTokens.gapMedium),
                      Text(restaurant.priceLabel, style: SpgTokens.bodyMuted),
                      if (restaurant.distanceLabel != null) ...[
                        const SizedBox(width: SpgTokens.gapMedium),
                        const Icon(
                          Icons.place_outlined,
                          size: 16,
                          color: SpgTokens.muted,
                        ),
                        const SizedBox(width: 2),
                        Text(
                          restaurant.distanceLabel!,
                          style: SpgTokens.bodyMuted,
                        ),
                      ],
                      if (restaurant.hasActiveOffer) ...[
                        const SizedBox(width: SpgTokens.gapMedium),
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
                          child: const Text(
                            'Offer available',
                            style: TextStyle(
                              color: SpgTokens.gold,
                              fontWeight: FontWeight.w600,
                              fontSize: 12,
                            ),
                          ),
                        ),
                      ],
                    ],
                  ),
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }
}

/// Green "Open now" / grey "Closed now" pill. Renders nothing when the
/// open-now state is unknown (null) instead of guessing.
class OpenNowBadge extends StatelessWidget {
  const OpenNowBadge({super.key, required this.isOpenNow});

  final bool? isOpenNow;

  @override
  Widget build(BuildContext context) {
    if (isOpenNow == null) return const SizedBox.shrink();
    final open = isOpenNow!;
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 2),
      decoration: BoxDecoration(
        color: open ? const Color(0xFFE6F4EC) : const Color(0xFFF0EDE4),
        borderRadius: BorderRadius.circular(8),
        border: Border.all(
          color: open ? SpgTokens.success : SpgTokens.muted,
        ),
      ),
      child: Text(
        open ? 'Open now' : 'Closed now',
        style: TextStyle(
          color: open ? SpgTokens.success : SpgTokens.muted,
          fontWeight: FontWeight.w600,
          fontSize: 12,
        ),
      ),
    );
  }
}
