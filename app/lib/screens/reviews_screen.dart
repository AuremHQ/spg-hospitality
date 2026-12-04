import 'package:flutter/material.dart';

import '../design_tokens.dart';
import '../models/payment_model.dart' show formatDateTimeLabel;
import '../models/review_model.dart';
import '../services/api_service.dart';
import '../services/review_api.dart';
import '../widgets/state_views.dart';

/// Restaurant reviews — Phase 4, blueprint Sections 4 and 19 item 15.
///
/// The restaurant's reviews, newest first, paginated. The header
/// shows the average rating (stars + number) and how many reviews
/// there are. Each review shows the reviewer, the stars, the date and
/// the text; the restaurant's reply, when there is one, shows under
/// the review in its own card.
///
/// "Write a review" opens the leave-a-review form — it is only for a
/// completed visit, so it is reached from a past booking, not from
/// here on its own. (The button below still offers it for a visit
/// the customer picks there.)
class ReviewsScreen extends StatefulWidget {
  const ReviewsScreen({
    super.key,
    required this.restaurantId,
    required this.restaurantName,
    this.api,
  });

  final String restaurantId;
  final String restaurantName;

  /// Injected for widget tests; defaults to the real [ApiService].
  final ReviewApi? api;

  @override
  State<ReviewsScreen> createState() => _ReviewsScreenState();
}

class _ReviewsScreenState extends State<ReviewsScreen> {
  ReviewApi get _api => widget.api ?? ApiService.instance;

  static const int _pageSize = 20;

  List<Review> _reviews = <Review>[];
  ReviewPage? _page;
  bool _loading = true;
  bool _loadingMore = false;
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
      final page = await _api.getRestaurantReviews(
        widget.restaurantId,
        page: 1,
        limit: _pageSize,
      );
      if (!mounted) return;
      setState(() {
        _page = page;
        _reviews = page.items;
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

  Future<void> _loadMore() async {
    final page = _page;
    if (page == null || _loadingMore || !page.hasMore) return;
    setState(() => _loadingMore = true);
    try {
      final next = await _api.getRestaurantReviews(
        widget.restaurantId,
        page: page.page + 1,
        limit: _pageSize,
      );
      if (!mounted) return;
      setState(() {
        _page = next;
        _reviews = [..._reviews, ...next.items];
        _loadingMore = false;
      });
    } on ApiException catch (e) {
      if (!mounted) return;
      setState(() => _loadingMore = false);
      ScaffoldMessenger.of(
        context,
      ).showSnackBar(SnackBar(content: Text(e.message)));
    } on Object {
      if (!mounted) return;
      setState(() => _loadingMore = false);
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(
          content: Text('No connection. Check your internet and try again.'),
        ),
      );
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: Text('Reviews — ${widget.restaurantName}')),
      body: _buildBody(),
    );
  }

  Widget _buildBody() {
    if (_loading) {
      return const LoadingSkeleton(rows: 4);
    }
    if (_error != null) {
      return ErrorView(message: _error!, onRetry: _load);
    }
    if (_reviews.isEmpty) {
      return EmptyView(
        title: 'No reviews yet',
        message: 'Nobody has reviewed ${widget.restaurantName} yet. '
            'Be the first after your visit.',
        icon: Icons.star_outline,
      );
    }
    final page = _page;
    return ListView.builder(
      padding: const EdgeInsets.all(SpgTokens.margin),
      itemCount: _reviews.length + 2,
      itemBuilder: (context, index) {
        if (index == 0) {
          return Padding(
            padding: const EdgeInsets.only(bottom: SpgTokens.gapMedium),
            child: _AverageCard(page: page),
          );
        }
        if (index == _reviews.length + 1) {
          if (page == null || !page.hasMore) {
            return const SizedBox.shrink();
          }
          return Padding(
            padding: const EdgeInsets.symmetric(
              vertical: SpgTokens.gapMedium,
            ),
            child: OutlinedButton(
              onPressed: _loadingMore ? null : _loadMore,
              child: Text(
                _loadingMore ? 'Loading…' : 'Load more reviews',
              ),
            ),
          );
        }
        return Padding(
          padding: const EdgeInsets.only(bottom: SpgTokens.gapMedium),
          child: _ReviewCard(review: _reviews[index - 1]),
        );
      },
    );
  }
}

class _AverageCard extends StatelessWidget {
  const _AverageCard({required this.page});

  final ReviewPage? page;

  @override
  Widget build(BuildContext context) {
    final average = page?.averageRating;
    final total = page?.totalReviews ?? 0;
    return Container(
      decoration: SpgTokens.cardDecoration,
      padding: const EdgeInsets.all(SpgTokens.margin),
      child: Row(
        children: [
          Text(
            average == null ? '—' : page!.averageLabel,
            style: SpgTokens.headingLarge,
          ),
          const SizedBox(width: SpgTokens.gapMedium),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  average == null ? 'No rating yet' : page!.averageStarsLabel,
                  style: const TextStyle(
                    fontSize: 18,
                    color: SpgTokens.gold,
                    letterSpacing: 2,
                  ),
                ),
                const SizedBox(height: 2),
                Text(
                  total == 1 ? '1 review' : '$total reviews',
                  style: SpgTokens.bodyMuted,
                ),
                if (page != null && !page.averageIsExact)
                  const Text(
                    'Average from the reviews shown here.',
                    style: SpgTokens.caption,
                  ),
              ],
            ),
          ),
        ],
      ),
    );
  }
}

class _ReviewCard extends StatelessWidget {
  const _ReviewCard({required this.review});

  final Review review;

  @override
  Widget build(BuildContext context) {
    return Container(
      decoration: SpgTokens.cardDecoration,
      padding: const EdgeInsets.all(SpgTokens.margin),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              Expanded(
                child: Text(
                  review.reviewerLabel,
                  style: SpgTokens.headingSmall,
                ),
              ),
              Text(
                review.starsLabel,
                style: const TextStyle(
                  fontSize: 15,
                  color: SpgTokens.gold,
                  letterSpacing: 1,
                ),
              ),
            ],
          ),
          const SizedBox(height: 4),
          Text(
            formatDateTimeLabel(review.createdAt),
            style: SpgTokens.bodyMuted,
          ),
          if (review.hasText) ...[
            const SizedBox(height: SpgTokens.gapSmall),
            Text(review.text!, style: SpgTokens.body),
          ],
          if (review.hasReply) ...[
            const SizedBox(height: SpgTokens.gapMedium),
            Container(
              decoration: BoxDecoration(
                color: SpgTokens.cream,
                borderRadius: BorderRadius.circular(SpgTokens.cardRadius),
                border: Border.all(color: const Color(0xFFE8E2D5)),
              ),
              padding: const EdgeInsets.all(SpgTokens.gapMedium),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  const Text(
                    'Reply from the restaurant',
                    style: TextStyle(
                      fontSize: 13,
                      fontWeight: FontWeight.w700,
                      color: SpgTokens.navy,
                    ),
                  ),
                  const SizedBox(height: 4),
                  Text(review.reply!, style: SpgTokens.body),
                ],
              ),
            ),
          ],
        ],
      ),
    );
  }
}
