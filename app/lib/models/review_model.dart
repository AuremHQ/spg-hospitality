/// Review models for Phase 4 reviews (blueprint Sections 4 and 11).
///
/// A customer rates and reviews a restaurant after a completed visit
/// (booking, stay or trip — Section 19 item 15). The restaurant can
/// reply, and the reply shows under the review. Only a customer who
/// completed a visit can review (Section 22); the backend enforces
/// that — a second review of the same visit comes back as a 409 and
/// the app shows "You already reviewed this visit".
///
/// Field names match the `Reviews` table (Section 11) in camelCase,
/// like the Phase 2 booking model. Verified against Lane 1's
/// controller (merge fix, Phase 4): `data` is `{items, meta,
/// averageRating, reviewCount}` inside the usual `{success, data}`
/// envelope, and a bare list is also accepted — the average is then
/// computed from the rows that came back.
class Review {
  const Review({
    required this.id,
    this.restaurantId,
    this.hotelId,
    this.customerName,
    required this.rating,
    this.text,
    this.reply,
    required this.createdAt,
  });

  factory Review.fromJson(Map<String, dynamic> json) {
    return Review(
      id: json['id']?.toString() ?? json['reviewId']?.toString() ?? '',
      restaurantId: json['restaurantId']?.toString() ??
          json['restaurant_id']?.toString(),
      hotelId: json['hotelId']?.toString() ??
          json['hotel_id']?.toString(),
      customerName: json['customerName'] as String? ??
          json['customer_name'] as String?,
      rating: _asInt(json['rating']) ?? 0,
      text: json['text'] as String?,
      reply: json['reply'] as String?,
      createdAt: json['createdAt'] as String? ??
          json['created_at'] as String? ??
          '',
    );
  }

  Map<String, dynamic> toJson() {
    return <String, dynamic>{
      'id': id,
      'restaurantId': restaurantId,
      'hotelId': hotelId,
      'customerName': customerName,
      'rating': rating,
      'text': text,
      'reply': reply,
      'createdAt': createdAt,
    };
  }

  final String id;
  final String? restaurantId;
  final String? hotelId;

  /// Display name of the reviewer, when the backend joins it in.
  /// The `reviews` table stores only a customer id.
  final String? customerName;

  /// 1–5 stars.
  final int rating;
  final String? text;

  /// The restaurant's reply, shown under the review. Null when the
  /// restaurant has not replied yet.
  final String? reply;

  /// ISO timestamp of when the review was written.
  final String createdAt;

  bool get hasReply => reply != null && reply!.isNotEmpty;
  bool get hasText => text != null && text!.trim().isNotEmpty;

  String get reviewerLabel =>
      customerName != null && customerName!.isNotEmpty
          ? customerName!
          : 'A customer';

  /// "★★★★☆" — filled stars for the rating, empty for the rest.
  String get starsLabel {
    final buffer = StringBuffer();
    for (var i = 1; i <= 5; i++) {
      buffer.write(i <= rating ? '★' : '☆');
    }
    return buffer.toString();
  }
}

/// One page of GET /restaurants/:id/reviews: the rows (newest first),
/// the page info, and the restaurant's average rating.
///
/// The average comes from the backend when it sends `averageRating`
/// (or `average`) with the page. When it does not — e.g. a bare list —
/// the average is computed from the rows on this page, which is only
/// exact when the page holds every review; the screen says how many
/// reviews the average covers.
class ReviewPage {
  const ReviewPage({
    required this.items,
    required this.page,
    required this.limit,
    required this.total,
    this.averageRating,
    required this.totalReviews,
    required this.averageIsExact,
  });

  /// Parses the `data` of GET /restaurants/:id/reviews. Accepts the
  /// `{items, meta, averageRating, reviewCount}` shape, and a bare
  /// list (average computed from the rows, marked inexact).
  factory ReviewPage.fromJson(
    Object? data, {
    int page = 1,
    int limit = 20,
  }) {
    final List<Map<String, dynamic>> itemMaps;
    Map<String, dynamic>? meta;
    double? average;
    int? totalReviews;
    if (data is Map<String, dynamic>) {
      final itemsRaw = data['items'];
      itemMaps = itemsRaw is List
          ? itemsRaw.whereType<Map<String, dynamic>>().toList()
          : <Map<String, dynamic>>[];
      final metaRaw = data['meta'];
      meta = metaRaw is Map<String, dynamic> ? metaRaw : null;
      final averageRaw =
          data['averageRating'] ?? data['average'] ?? data['avgRating'];
      if (averageRaw is num) {
        average = averageRaw.toDouble();
      } else if (averageRaw is String) {
        average = double.tryParse(averageRaw);
      }
      totalReviews = _asInt(
        data['totalReviews'] ?? data['reviewCount'] ?? data['total'],
      );
    } else if (data is List) {
      itemMaps = data.whereType<Map<String, dynamic>>().toList();
    } else {
      itemMaps = <Map<String, dynamic>>[];
    }
    final items = itemMaps.map(Review.fromJson).toList();
    var metaPage = page;
    var metaLimit = limit;
    var total = items.length;
    if (meta != null) {
      if (meta['page'] is num) metaPage = (meta['page'] as num).toInt();
      if (meta['limit'] is num) metaLimit = (meta['limit'] as num).toInt();
      if (meta['total'] is num) total = (meta['total'] as num).toInt();
    }
    totalReviews ??= total;
    var averageIsExact = true;
    average ??= _averageOf(items);
    if (data is List) {
      // A bare list has no total, so the average only covers the rows
      // we were given.
      averageIsExact = false;
    }
    return ReviewPage(
      items: items,
      page: metaPage,
      limit: metaLimit,
      total: total,
      averageRating: average,
      totalReviews: totalReviews,
      averageIsExact: averageIsExact,
    );
  }

  static double? _averageOf(List<Review> items) {
    if (items.isEmpty) return null;
    var sum = 0;
    for (final review in items) {
      sum += review.rating;
    }
    return sum / items.length;
  }

  final List<Review> items;
  final int page;
  final int limit;
  final int total;

  /// Mean rating, 1–5. Null when there are no reviews at all.
  final double? averageRating;
  final int totalReviews;

  /// False when the average was computed from the returned rows only
  /// (bare-list shape) instead of from every review.
  final bool averageIsExact;

  /// True when another page exists after this one. Based on the page
  /// number, not on this page's item count — a short last page (or
  /// an empty one) must not keep "Load more" on screen forever.
  bool get hasMore => page * limit < total;

  /// "4.2" — one decimal, or "" when there is no average.
  String get averageLabel =>
      averageRating == null ? '' : averageRating!.toStringAsFixed(1);

  /// "★★★★☆" for the rounded average, or "" when there is none.
  String get averageStarsLabel {
    final average = averageRating;
    if (average == null) return '';
    final rounded = average.round().clamp(0, 5);
    final buffer = StringBuffer();
    for (var i = 1; i <= 5; i++) {
      buffer.write(i <= rounded ? '★' : '☆');
    }
    return buffer.toString();
  }
}

/// Body for POST /restaurants/:id/reviews. No booking id is sent:
/// the backend enforces the booking rule from the signed-in
/// customer (a confirmed/completed booking for the restaurant must
/// exist, else 403). The screen is reached from a completed booking
/// ("Rate this visit") only as an entry point — the visit itself is
/// not part of the request.
class CreateReviewRequest {
  const CreateReviewRequest({
    required this.rating,
    this.text,
  });

  /// 1–5 stars.
  final int rating;
  final String? text;

  Map<String, dynamic> toJson() {
    return <String, dynamic>{
      'rating': rating,
      'text': text,
    };
  }
}

/// Review-text validator for the leave-a-review form. The text is
/// optional — a star rating alone is a valid review — but when the
/// customer writes one it must be under 1000 characters.
String? validateReviewText(String? value) {
  if (value == null || value.trim().isEmpty) return null;
  if (value.trim().length > 1000) {
    return 'Keep your review under 1000 characters';
  }
  return null;
}

int? _asInt(Object? value) {
  if (value is int) return value;
  if (value is num) return value.toInt();
  if (value is String) return int.tryParse(value);
  return null;
}
