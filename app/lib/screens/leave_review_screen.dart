import 'package:flutter/material.dart';

import '../design_tokens.dart';
import '../models/review_model.dart';
import '../services/api_service.dart';
import '../services/review_api.dart';

/// Leave a review — Phase 4, blueprint Section 19 item 15.
///
/// Star rating (1–5) plus a text box, shown only after a completed
/// booking, hotel stay or trip. The form is reached from a past
/// booking ("Rate this visit"). No booking id is sent: the backend
/// enforces the booking rule from the signed-in customer (merge fix,
/// Phase 4). Submitting posts to POST /restaurants/:id/reviews.
///
/// States: already reviewed ("You already reviewed this visit" —
/// kept defensively; the backend does not 409 on duplicates today);
/// error (snackbar, form kept so nothing typed is lost). Photo
/// upload is NOT offered: the `reviews` table has a `photos` column
/// but there is no upload endpoint yet (same rule as the payment
/// screenshot in Phase 3).
class LeaveReviewScreen extends StatefulWidget {
  const LeaveReviewScreen({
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
  State<LeaveReviewScreen> createState() => _LeaveReviewScreenState();
}

class _LeaveReviewScreenState extends State<LeaveReviewScreen> {
  ReviewApi get _api => widget.api ?? ApiService.instance;

  final _formKey = GlobalKey<FormState>();
  final _textController = TextEditingController();

  int _rating = 0;
  bool _submitting = false;
  bool _submitted = false;
  String? _alreadyReviewed;

  @override
  void dispose() {
    _textController.dispose();
    super.dispose();
  }

  Future<void> _submit() async {
    if (_rating < 1 || _rating > 5) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('Pick a star rating first')),
      );
      return;
    }
    if (!_formKey.currentState!.validate()) return;
    setState(() => _submitting = true);
    try {
      await _api.createReview(
        widget.restaurantId,
        CreateReviewRequest(
          rating: _rating,
          text: _textController.text.trim().isEmpty
              ? null
              : _textController.text.trim(),
        ),
      );
      if (!mounted) return;
      setState(() {
        _submitting = false;
        _submitted = true;
      });
    } on ApiException catch (e) {
      if (!mounted) return;
      setState(() => _submitting = false);
      if (e.message == 'You already reviewed this visit.') {
        setState(() => _alreadyReviewed = e.message);
      } else {
        ScaffoldMessenger.of(
          context,
        ).showSnackBar(SnackBar(content: Text(e.message)));
      }
    } on Object {
      if (!mounted) return;
      setState(() => _submitting = false);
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
      appBar: AppBar(title: Text('Review ${widget.restaurantName}')),
      body: SingleChildScrollView(
        padding: const EdgeInsets.all(SpgTokens.margin),
        child: _submitted
            ? _SubmittedCard(
                restaurantName: widget.restaurantName,
                onViewReviews: () {
                  Navigator.of(context).pushNamed(
                    '/reviews',
                    arguments: <String, String>{
                      'restaurantId': widget.restaurantId,
                      'restaurantName': widget.restaurantName,
                    },
                  );
                },
              )
            : _alreadyReviewed != null
                ? _AlreadyReviewedCard(message: _alreadyReviewed!)
                : _ReviewForm(
                    formKey: _formKey,
                    textController: _textController,
                    rating: _rating,
                    onRate: (rating) => setState(() => _rating = rating),
                    submitting: _submitting,
                    onSubmit: _submit,
                  ),
      ),
    );
  }
}

class _ReviewForm extends StatelessWidget {
  const _ReviewForm({
    required this.formKey,
    required this.textController,
    required this.rating,
    required this.onRate,
    required this.submitting,
    required this.onSubmit,
  });

  final GlobalKey<FormState> formKey;
  final TextEditingController textController;
  final int rating;
  final ValueChanged<int> onRate;
  final bool submitting;
  final VoidCallback onSubmit;

  @override
  Widget build(BuildContext context) {
    return Form(
      key: formKey,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          const Text(
            'How was your visit?',
            style: SpgTokens.headingSmall,
          ),
          const SizedBox(height: SpgTokens.gapSmall),
          Row(
            mainAxisAlignment: MainAxisAlignment.center,
            children: [
              for (var star = 1; star <= 5; star++)
                IconButton(
                  tooltip: 'Rate $star ${star == 1 ? 'star' : 'stars'}',
                  icon: Icon(
                    star <= rating ? Icons.star : Icons.star_border,
                    size: 40,
                    color: SpgTokens.gold,
                  ),
                  onPressed: () => onRate(star),
                ),
            ],
          ),
          const SizedBox(height: SpgTokens.gapSmall),
          Text(
            rating == 0
                ? 'Tap a star to rate your visit'
                : 'You rated it $rating ${rating == 1 ? 'star' : 'stars'}',
            style: SpgTokens.bodyMuted,
            textAlign: TextAlign.center,
          ),
          const SizedBox(height: SpgTokens.gapLarge),
          TextFormField(
            controller: textController,
            decoration: const InputDecoration(
              labelText: 'Tell us more (optional)',
              hintText: 'What did you like? What could be better?',
            ),
            maxLines: 5,
            maxLength: 1000,
            validator: validateReviewText,
          ),
          const SizedBox(height: SpgTokens.gapSmall),
          const Text(
            'Be honest, and do not include abuse or anyone\'s personal '
            'details. The restaurant can reply to your review.',
            style: SpgTokens.caption,
          ),
          const SizedBox(height: SpgTokens.gapLarge),
          ElevatedButton(
            onPressed: submitting ? null : onSubmit,
            child: Text(submitting ? 'Submitting…' : 'Submit review'),
          ),
        ],
      ),
    );
  }
}

class _SubmittedCard extends StatelessWidget {
  const _SubmittedCard({
    required this.restaurantName,
    required this.onViewReviews,
  });

  final String restaurantName;
  final VoidCallback onViewReviews;

  @override
  Widget build(BuildContext context) {
    return Container(
      decoration: SpgTokens.cardDecoration,
      padding: const EdgeInsets.all(SpgTokens.margin),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          const Icon(Icons.check_circle, size: 48, color: SpgTokens.success),
          const SizedBox(height: SpgTokens.gapSmall),
          const Text(
            'Thank you for your review',
            style: SpgTokens.headingSmall,
            textAlign: TextAlign.center,
          ),
          const SizedBox(height: 4),
          Text(
            'Your review of $restaurantName is live. The restaurant '
            'can reply to it.',
            style: SpgTokens.bodyMuted,
            textAlign: TextAlign.center,
          ),
          const SizedBox(height: SpgTokens.gapMedium),
          ElevatedButton(
            onPressed: onViewReviews,
            child: const Text('View reviews'),
          ),
        ],
      ),
    );
  }
}

class _AlreadyReviewedCard extends StatelessWidget {
  const _AlreadyReviewedCard({required this.message});

  final String message;

  @override
  Widget build(BuildContext context) {
    return Container(
      decoration: SpgTokens.cardDecoration,
      padding: const EdgeInsets.all(SpgTokens.margin),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          const Icon(Icons.info_outline, size: 48, color: SpgTokens.gold),
          const SizedBox(height: SpgTokens.gapSmall),
          Text(
            message,
            style: SpgTokens.headingSmall,
            textAlign: TextAlign.center,
          ),
          const SizedBox(height: 4),
          const Text(
            'Each visit can be reviewed once.',
            style: SpgTokens.bodyMuted,
            textAlign: TextAlign.center,
          ),
        ],
      ),
    );
  }
}
