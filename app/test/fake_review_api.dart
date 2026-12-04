import 'package:spg_hospitality/models/review_model.dart';
import 'package:spg_hospitality/services/api_service.dart';
import 'package:spg_hospitality/services/review_api.dart';

/// In-memory fake of [ReviewApi] for widget tests — no HTTP.
class FakeReviewApi implements ReviewApi {
  FakeReviewApi({List<Review>? reviews})
    : reviews = reviews ?? _seedReviews();

  static List<Review> _seedReviews() {
    return const <Review>[
      Review(
        id: 'r-1',
        restaurantId: 'r-moets',
        customerName: 'Asha',
        rating: 5,
        text: 'Lovely food and quick service.',
        reply: 'Thank you, Asha! Hope to see you again soon.',
        createdAt: '2026-12-05T20:15:00.000Z',
      ),
      Review(
        id: 'r-2',
        restaurantId: 'r-moets',
        customerName: 'Rohan',
        rating: 4,
        text: 'Good butter chicken, a bit crowded.',
        createdAt: '2026-12-04T19:40:00.000Z',
      ),
    ];
  }

  List<Review> reviews;

  /// When true, the next create throws the already-reviewed error.
  bool alreadyReviewed = false;

  /// When set, the next call of that kind throws this message.
  String? throwOnList;
  String? throwOnSubmit;

  /// Last review request the form submitted.
  CreateReviewRequest? lastRequest;
  String? lastRestaurantId;

  @override
  Future<ReviewPage> getRestaurantReviews(
    String restaurantId, {
    int page = 1,
    int limit = 20,
  }) async {
    if (throwOnList != null) {
      throw ApiException(throwOnList!);
    }
    final mine = reviews
        .where((item) => item.restaurantId == restaurantId)
        .toList();
    final start = (page - 1) * limit;
    final end = (start + limit).clamp(0, mine.length);
    final pageItems = start >= mine.length
        ? <Review>[]
        : mine.sublist(start, end);
    double? average;
    if (mine.isNotEmpty) {
      var sum = 0;
      for (final review in mine) {
        sum += review.rating;
      }
      average = sum / mine.length;
    }
    return ReviewPage(
      items: pageItems,
      page: page,
      limit: limit,
      total: mine.length,
      averageRating: average,
      totalReviews: mine.length,
      averageIsExact: true,
    );
  }

  @override
  Future<Review> createReview(
    String restaurantId,
    CreateReviewRequest request,
  ) async {
    lastRestaurantId = restaurantId;
    lastRequest = request;
    if (throwOnSubmit != null) {
      throw ApiException(throwOnSubmit!);
    }
    if (alreadyReviewed) {
      throw const ApiException('You already reviewed this visit.');
    }
    final review = Review(
      id: 'r-new',
      restaurantId: restaurantId,
      customerName: 'You',
      rating: request.rating,
      text: request.text,
      createdAt: '2026-12-06T12:00:00.000Z',
    );
    reviews = [...reviews, review];
    return review;
  }
}
