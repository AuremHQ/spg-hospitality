import 'package:flutter/material.dart';

import '../design_tokens.dart';

/// Real restaurant photos, bundled with the app (Item 2, Dec 5 2026).
///
/// The backend seed has no photos yet (`photos: []` in
/// backend/seed/restaurants.json), so the app carries one verified
/// photo per restaurant. Each photo was checked Dec 5, 2026: the
/// source URL returned HTTP 200 with an image content-type AND the
/// image was read and confirmed to show the named restaurant.
///
/// Sources (kept here for provenance; the bytes are bundled, the app
/// does not hotlink):
/// - Moets Since 1965 (Connaught Place): dining room, red napkins
///   and banquette —
///   https://hindi.blitzindiamedia.com/wp-content/uploads/2026/10/motes-1.webp
///   (Blitz India article on the Moets CP opening).
/// - Dramz Delhi (Mehrauli): rooftop terrace with the Qutub Minar —
///   https://vmnk.gumlet.io/assets/delhi/dramz-whiskey-bar-lounge-mehrauli/images/original/dramz-whiskey-bar-lounge-mehrauli-3.jpg
///   (Venuemonk venue photos for Dramz Whiskey Bar & Lounge).
/// - Brewtally Honest Brewery (Connaught Place): interior with the
///   "Brewtally" name on the brick wall —
///   https://dt4l9bx31tioh.cloudfront.net/eazymedia/restaurant/711739/restaurant2698c58d3bd042.jpeg
///   (EazyDiner listing photos for Brewtally Honest).
///
/// Matching is by restaurant name: the backend gives seeded
/// restaurants fresh UUIDs, so the seed ids (seed-moets-cp, ...)
/// never reach the app. A name that matches nothing gets no photo —
/// never a wrong photo.
String? bundledPhotoAssetFor(String restaurantName) {
  final name = restaurantName.toLowerCase();
  if (name.contains('moets')) {
    return 'assets/restaurants/moets-cp.webp';
  }
  if (name.contains('dramz')) {
    return 'assets/restaurants/dramz-delhi.webp';
  }
  if (name.contains('brewtally')) {
    return 'assets/restaurants/brewtally-cp.webp';
  }
  return null;
}

/// One restaurant photo: the backend's photo when it has one, else
/// the bundled verified photo, else an honest "Photo coming soon"
/// placeholder. A photo that fails to load never shows a broken
/// image — it falls back the same way.
class RestaurantPhoto extends StatelessWidget {
  const RestaurantPhoto({
    super.key,
    required this.restaurantName,
    this.photos = const <String>[],
    this.height = 140,
    this.width,
    this.borderRadius = SpgTokens.cardRadius,
  });

  final String restaurantName;
  final List<String> photos;
  final double height;
  final double? width;
  final double borderRadius;

  @override
  Widget build(BuildContext context) {
    final bundled = bundledPhotoAssetFor(restaurantName);
    final Widget fallback = _PhotoComingSoon(
      height: height,
      width: width,
      borderRadius: borderRadius,
    );
    if (photos.isNotEmpty) {
      return ClipRRect(
        borderRadius: BorderRadius.circular(borderRadius),
        child: Image.network(
          photos.first,
          height: height,
          width: width ?? double.infinity,
          fit: BoxFit.cover,
          errorBuilder: (context, error, stackTrace) {
            if (bundled != null) {
              return _BundledPhoto(
                asset: bundled,
                height: height,
                width: width,
              );
            }
            return fallback;
          },
        ),
      );
    }
    if (bundled != null) {
      return _BundledPhoto(asset: bundled, height: height, width: width);
    }
    return fallback;
  }
}

class _BundledPhoto extends StatelessWidget {
  const _BundledPhoto({
    required this.asset,
    required this.height,
    required this.width,
  });

  final String asset;
  final double height;
  final double? width;

  @override
  Widget build(BuildContext context) {
    return ClipRRect(
      borderRadius: BorderRadius.circular(SpgTokens.cardRadius),
      child: Image.asset(
        asset,
        height: height,
        width: width ?? double.infinity,
        fit: BoxFit.cover,
        errorBuilder: (context, error, stackTrace) => _PhotoComingSoon(
          height: height,
          width: width,
          borderRadius: SpgTokens.cardRadius,
        ),
      ),
    );
  }
}

/// Honest empty state: no photo on file, and no made-up one.
class _PhotoComingSoon extends StatelessWidget {
  const _PhotoComingSoon({
    required this.height,
    required this.width,
    required this.borderRadius,
  });

  final double height;
  final double? width;
  final double borderRadius;

  @override
  Widget build(BuildContext context) {
    return Container(
      height: height,
      width: width ?? double.infinity,
      decoration: BoxDecoration(
        color: const Color(0xFFF0EDE4),
        borderRadius: BorderRadius.circular(borderRadius),
      ),
      child: const Center(
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            Icon(Icons.photo_outlined, size: 32, color: SpgTokens.muted),
            SizedBox(height: 4),
            Text('Photo coming soon', style: SpgTokens.caption),
          ],
        ),
      ),
    );
  }
}
