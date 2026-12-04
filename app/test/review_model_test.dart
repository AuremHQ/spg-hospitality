import 'package:flutter_test/flutter_test.dart';
import 'package:spg_hospitality/models/review_model.dart';

void main() {
  group('Review.fromJson', () {
    test('parses the Section 11 fields plus reply and reviewer', () {
      final review = Review.fromJson(<String, dynamic>{
        'id': 'r-1',
        'restaurantId': 'r-moets',
        'customerName': 'Asha',
        'rating': 5,
        'text': 'Lovely food.',
        'reply': 'Thank you!',
        'createdAt': '2026-12-05T20:15:00.000Z',
      });

      expect(review.id, 'r-1');
      expect(review.rating, 5);
      expect(review.text, 'Lovely food.');
      expect(review.hasReply, isTrue);
      expect(review.reviewerLabel, 'Asha');
      expect(review.starsLabel, '★★★★★');
    });

    test('4 stars renders four filled stars', () {
      const review = Review(
        id: 'r-2',
        rating: 4,
        createdAt: '2026-12-04T19:40:00.000Z',
      );

      expect(review.starsLabel, '★★★★☆');
      expect(review.hasReply, isFalse);
      expect(review.reviewerLabel, 'A customer');
    });

    test('accepts snake_case keys from a raw entity row', () {
      final review = Review.fromJson(<String, dynamic>{
        'id': 'r-3',
        'restaurant_id': 'r-moets',
        'rating': 3,
        'created_at': '2026-12-04T19:40:00.000Z',
      });

      expect(review.restaurantId, 'r-moets');
      expect(review.rating, 3);
    });
  });

  group('ReviewPage.fromJson', () {
    test('parses items, meta, average and total', () {
      final page = ReviewPage.fromJson(<String, dynamic>{
        'items': <Map<String, dynamic>>[
          <String, dynamic>{
            'id': 'r-1',
            'rating': 5,
            'createdAt': '2026-12-05T20:15:00.000Z',
          },
          <String, dynamic>{
            'id': 'r-2',
            'rating': 4,
            'createdAt': '2026-12-04T19:40:00.000Z',
          },
        ],
        'meta': <String, dynamic>{
          'page': 1,
          'limit': 20,
          'total': 2,
          'totalPages': 1,
        },
        'averageRating': 4.5,
        'totalReviews': 2,
      });

      expect(page.items.length, 2);
      expect(page.averageLabel, '4.5');
      expect(page.averageStarsLabel, '★★★★★');
      expect(page.totalReviews, 2);
      expect(page.hasMore, isFalse);
      expect(page.averageIsExact, isTrue);
    });

    test('hasMore is true while items are fewer than the total', () {
      final page = ReviewPage.fromJson(<String, dynamic>{
        'items': <Map<String, dynamic>>[
          <String, dynamic>{
            'id': 'r-1',
            'rating': 5,
            'createdAt': '2026-12-05T20:15:00.000Z',
          },
        ],
        'meta': <String, dynamic>{
          'page': 1,
          'limit': 1,
          'total': 3,
          'totalPages': 3,
        },
        'averageRating': 4,
        'totalReviews': 3,
      });

      expect(page.hasMore, isTrue);
    });

    test('bare list falls back to an average from the rows', () {
      final page = ReviewPage.fromJson(<Map<String, dynamic>>[
        <String, dynamic>{
          'id': 'r-1',
          'rating': 5,
          'createdAt': '2026-12-05T20:15:00.000Z',
        },
        <String, dynamic>{
          'id': 'r-2',
          'rating': 3,
          'createdAt': '2026-12-04T19:40:00.000Z',
        },
      ]);

      expect(page.items.length, 2);
      expect(page.averageLabel, '4.0');
      expect(page.averageIsExact, isFalse);
    });

    test('no reviews means no average', () {
      final page = ReviewPage.fromJson(<String, dynamic>{
        'items': <Map<String, dynamic>>[],
        'meta': <String, dynamic>{
          'page': 1,
          'limit': 20,
          'total': 0,
          'totalPages': 0,
        },
        'averageRating': null,
        'totalReviews': 0,
      });

      expect(page.averageRating, isNull);
      expect(page.averageLabel, '');
      expect(page.totalReviews, 0);
    });
  });

  group('validateReviewText', () {
    test('empty text is fine — stars alone are a valid review', () {
      expect(validateReviewText(null), isNull);
      expect(validateReviewText(''), isNull);
      expect(validateReviewText('Great food'), isNull);
    });

    test('over 1000 characters is rejected', () {
      expect(validateReviewText('x' * 1001), isNotNull);
      expect(validateReviewText('x' * 1000), isNull);
    });
  });
}
