import 'package:flutter/material.dart';

import '../design_tokens.dart';
import '../models/hotel_model.dart';
import '../services/api_service.dart';
import '../services/hotel_api.dart';
import '../widgets/state_views.dart';
import 'hotel_detail_screen.dart';

/// Hotel list — Phase 5, blueprint Section 19.11.
///
/// Hotels with rooms free on the searched dates, each with a photo,
/// name, star rating, price per night and amenities. Tapping a hotel
/// opens its page with rooms and availability.
///
/// Empty state (exact blueprint wording): "No rooms available on
/// those dates".
class HotelListScreen extends StatefulWidget {
  const HotelListScreen({
    super.key,
    this.city,
    required this.checkIn,
    required this.checkOut,
    required this.guests,
    this.api,
  });

  /// City/area filter, or null for all of Delhi.
  final String? city;

  /// "yyyy-MM-dd".
  final String checkIn;

  /// "yyyy-MM-dd".
  final String checkOut;
  final int guests;

  /// Injected for widget tests; defaults to the real [ApiService].
  final HotelApi? api;

  @override
  State<HotelListScreen> createState() => _HotelListScreenState();
}

class _HotelListScreenState extends State<HotelListScreen> {
  HotelApi get _api => widget.api ?? ApiService.instance;

  List<Hotel> _items = <Hotel>[];
  bool _loading = true;
  bool _loadingMore = false;
  String? _error;
  int _page = 1;
  int _total = 0;
  bool _hasMore = false;

  @override
  void initState() {
    super.initState();
    _load(reset: true);
  }

  Future<void> _load({bool reset = false}) async {
    if (reset) {
      setState(() {
        _loading = true;
        _error = null;
        _page = 1;
      });
    }
    try {
      final page = await _api.getHotels(
        city: widget.city,
        checkIn: widget.checkIn,
        checkOut: widget.checkOut,
        guests: widget.guests,
        page: reset ? 1 : _page,
      );
      if (!mounted) return;
      setState(() {
        _items = reset ? page.items : <Hotel>[..._items, ...page.items];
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

  void _openDetail(Hotel hotel) {
    Navigator.of(context).push(
      MaterialPageRoute<void>(
        builder: (context) => HotelDetailScreen(
          hotelId: hotel.id,
          checkIn: widget.checkIn,
          checkOut: widget.checkOut,
          guests: widget.guests,
          api: widget.api,
          initial: hotel,
        ),
      ),
    );
  }

  String get _staySummary {
    final city = widget.city;
    final dates =
        '${HotelBooking.dateLabel(widget.checkIn)} → '
        '${HotelBooking.dateLabel(widget.checkOut)}';
    final guests =
        '${widget.guests} ${widget.guests == 1 ? 'guest' : 'guests'}';
    return [
      if (city != null && city.isNotEmpty) city,
      dates,
      guests,
    ].join(' · ');
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('Hotels')),
      body: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Container(
            padding: const EdgeInsets.fromLTRB(
              SpgTokens.margin,
              SpgTokens.gapSmall,
              SpgTokens.margin,
              SpgTokens.gapSmall,
            ),
            decoration: const BoxDecoration(
              color: SpgTokens.surface,
              border: Border(
                bottom: BorderSide(color: Color(0xFFE8E2D5)),
              ),
            ),
            child: Text(_staySummary, style: SpgTokens.bodyMuted),
          ),
          Expanded(child: _buildBody()),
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
      return const EmptyView(
        title: 'No rooms available on those dates',
        message: 'Try different dates, another area, or fewer guests.',
        icon: Icons.hotel_outlined,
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
              padding:
                  const EdgeInsets.symmetric(vertical: SpgTokens.gapSmall),
              child: ElevatedButton(
                onPressed: _loadingMore ? null : _loadMore,
                child: Text(_loadingMore ? 'Loading…' : 'Load more'),
              ),
            );
          }
          return _HotelCard(
            hotel: _items[index],
            onTap: () => _openDetail(_items[index]),
          );
        },
      ),
    );
  }
}

class _HotelCard extends StatelessWidget {
  const _HotelCard({required this.hotel, required this.onTap});

  final Hotel hotel;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final photo = hotel.photos.isEmpty ? null : hotel.photos.first;
    return Container(
      key: Key('hotel-card-${hotel.id}'),
      margin: const EdgeInsets.only(bottom: SpgTokens.gapMedium),
      decoration: SpgTokens.cardDecoration,
      child: InkWell(
        onTap: onTap,
        borderRadius: BorderRadius.circular(SpgTokens.cardRadius),
        child: Padding(
          padding: const EdgeInsets.all(SpgTokens.margin),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              if (photo != null)
                Padding(
                  padding: const EdgeInsets.only(bottom: SpgTokens.gapSmall),
                  child: ClipRRect(
                    borderRadius:
                        BorderRadius.circular(SpgTokens.cardRadius),
                    child: Image.network(
                      photo,
                      height: 140,
                      width: double.infinity,
                      fit: BoxFit.cover,
                      errorBuilder: (context, error, stackTrace) {
                        return Container(
                          height: 140,
                          width: double.infinity,
                          color: const Color(0xFFF0EDE4),
                          child: const Icon(
                            Icons.broken_image_outlined,
                            color: SpgTokens.muted,
                          ),
                        );
                      },
                    ),
                  ),
                ),
              Row(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Expanded(
                    child: Text(hotel.name, style: SpgTokens.headingSmall),
                  ),
                  const SizedBox(width: SpgTokens.gapSmall),
                  const Icon(Icons.star, size: 16, color: SpgTokens.gold),
                  const SizedBox(width: 4),
                  Text(hotel.starLabel, style: SpgTokens.body),
                ],
              ),
              const SizedBox(height: 4),
              Text(hotel.address, style: SpgTokens.bodyMuted),
              const SizedBox(height: SpgTokens.gapSmall),
              Text(hotel.priceLabel, style: SpgTokens.body),
              if (hotel.amenities.isNotEmpty) ...[
                const SizedBox(height: 4),
                Text(hotel.amenitiesLabel, style: SpgTokens.bodyMuted),
              ],
            ],
          ),
        ),
      ),
    );
  }
}
