import 'package:flutter/material.dart';

import '../design_tokens.dart';

/// Honest placeholder for a menu item with no screen behind it yet
/// (Item 2, Dec 5 2026). A tap never dies silently and never opens
/// a fake screen — it opens this, which says plainly what is coming.
class ComingSoonScreen extends StatelessWidget {
  const ComingSoonScreen({
    super.key,
    required this.title,
    this.message,
  });

  final String title;
  final String? message;

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: Text(title)),
      body: Padding(
        padding: const EdgeInsets.all(SpgTokens.margin),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Container(
              decoration: SpgTokens.cardDecoration,
              padding: const EdgeInsets.all(SpgTokens.margin),
              child: Column(
                children: [
                  const Icon(
                    Icons.hourglass_top_outlined,
                    size: 40,
                    color: SpgTokens.gold,
                  ),
                  const SizedBox(height: SpgTokens.gapSmall),
                  Text(title, style: SpgTokens.headingMedium),
                  const SizedBox(height: SpgTokens.gapSmall),
                  Text(
                    message ??
                        'This is coming soon. We are still building it.',
                    style: SpgTokens.body,
                    textAlign: TextAlign.center,
                  ),
                ],
              ),
            ),
            const SizedBox(height: SpgTokens.gapMedium),
            FilledButton(
              onPressed: () => Navigator.of(context).pop(),
              child: const Text('Back to Home'),
            ),
          ],
        ),
      ),
    );
  }
}
