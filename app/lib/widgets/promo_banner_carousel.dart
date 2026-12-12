import 'dart:async';

import 'package:flutter/material.dart';

import '../design_tokens.dart';
import '../models/offer_loyalty_model.dart';

/// One banner in the Home promo carousel: a restaurant + its real
/// offer. Banners are the promotion surface — when a campaign runs,
/// it runs on the banner. There is NO campaign management in the
/// app: banners come from the restaurants' own offers only (see
/// [seededPromoBanners] and the live feed in HomeScreen).
class PromoBannerData {
  const PromoBannerData({
    required this.restaurantName,
    required this.offerLabel,
    required this.terms,
    this.restaurantId,
  });

  factory PromoBannerData.fromOffer(Offer offer) {
    return PromoBannerData(
      restaurantName: offer.restaurantName ?? '',
      offerLabel: offer.typeLabel,
      terms: offer.terms ?? '',
      restaurantId: offer.restaurantId,
    );
  }

  final String restaurantName;
  final String offerLabel;
  final String terms;
  final String? restaurantId;
}

/// The seeded offers (backend/seed/offers.json — the real seeded
/// offers, verified from blueprint §2). Used when the live offers
/// feed is unavailable, so Home still shows real offers and never
/// an invented campaign. No flat/universal discount exists.
const List<PromoBannerData> seededPromoBanners = <PromoBannerData>[
  PromoBannerData(
    restaurantName: 'Moets Since 1965',
    offerLabel: '15% off',
    terms: 'Pre-book offer — flat 15% off, booking required.',
  ),
  PromoBannerData(
    restaurantName: 'Dramz Delhi',
    offerLabel: '15% off',
    terms: 'Flat 15% off pre-booking. Booking fee ₹25.',
  ),
  PromoBannerData(
    restaurantName: 'Brewtally Honest Brewery',
    offerLabel: '25% off',
    terms: 'Flat 25% off — as shown on District.',
  ),
  PromoBannerData(
    restaurantName: 'Brewtally Honest Brewery',
    offerLabel: '15% off',
    terms: 'Flat 15% off — as shown on District.',
  ),
];

/// Promo banner carousel at the top of Home (blueprint §4, §19).
/// Auto-rotates every 5 seconds, swipes by hand, dots show the
/// position. Tapping a banner opens restaurant discovery. Renders
/// nothing when there are no banners to show.
class PromoBannerCarousel extends StatefulWidget {
  const PromoBannerCarousel({
    super.key,
    required this.banners,
    this.autoRotate = true,
  });

  final List<PromoBannerData> banners;
  final bool autoRotate;

  @override
  State<PromoBannerCarousel> createState() => _PromoBannerCarouselState();
}

class _PromoBannerCarouselState extends State<PromoBannerCarousel> {
  final PageController _controller = PageController();
  Timer? _timer;
  int _page = 0;

  static const Duration _rotateEvery = Duration(seconds: 5);

  @override
  void initState() {
    super.initState();
    if (widget.autoRotate && widget.banners.length > 1) {
      _timer = Timer.periodic(_rotateEvery, (_) {
        if (!mounted) return;
        final next = (_page + 1) % widget.banners.length;
        _controller.animateToPage(
          next,
          duration: const Duration(milliseconds: 400),
          curve: Curves.easeInOut,
        );
      });
    }
  }

  @override
  void dispose() {
    _timer?.cancel();
    _controller.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    if (widget.banners.isEmpty) return const SizedBox.shrink();
    return Column(
      children: [
        SizedBox(
          height: 132,
          child: PageView.builder(
            controller: _controller,
            itemCount: widget.banners.length,
            onPageChanged: (index) => setState(() => _page = index),
            itemBuilder: (context, index) {
              final banner = widget.banners[index];
              return Padding(
                padding: const EdgeInsets.symmetric(horizontal: 2),
                child: _BannerCard(
                  banner: banner,
                  onTap: () =>
                      Navigator.of(context).pushNamed('/discovery'),
                ),
              );
            },
          ),
        ),
        const SizedBox(height: 8),
        Row(
          mainAxisAlignment: MainAxisAlignment.center,
          children: [
            for (var i = 0; i < widget.banners.length; i++)
              Container(
                key: Key('promo-dot-$i'),
                width: 8,
                height: 8,
                margin: const EdgeInsets.symmetric(horizontal: 3),
                decoration: BoxDecoration(
                  shape: BoxShape.circle,
                  color: i == _page ? SpgTokens.gold : SpgTokens.muted,
                ),
              ),
          ],
        ),
      ],
    );
  }
}

class _BannerCard extends StatelessWidget {
  const _BannerCard({required this.banner, required this.onTap});

  final PromoBannerData banner;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    return InkWell(
      onTap: onTap,
      borderRadius: BorderRadius.circular(SpgTokens.cardRadius),
      child: Container(
        decoration: BoxDecoration(
          color: SpgTokens.navy,
          borderRadius: BorderRadius.circular(SpgTokens.cardRadius),
        ),
        padding: const EdgeInsets.all(SpgTokens.margin),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          mainAxisAlignment: MainAxisAlignment.center,
          children: [
            Text(
              banner.offerLabel,
              style: const TextStyle(
                color: SpgTokens.goldLight,
                fontSize: 22,
                fontWeight: FontWeight.w700,
              ),
            ),
            const SizedBox(height: 2),
            Text(
              banner.restaurantName,
              style: const TextStyle(
                color: Colors.white,
                fontSize: 16,
                fontWeight: FontWeight.w600,
              ),
            ),
            const SizedBox(height: 2),
            Text(
              banner.terms,
              style: const TextStyle(
                color: Colors.white70,
                fontSize: 12,
              ),
              maxLines: 2,
              overflow: TextOverflow.ellipsis,
            ),
          ],
        ),
      ),
    );
  }
}
