import 'package:flutter/material.dart';

import '../design_tokens.dart';

/// Shared empty / loading / error states. Lists use skeleton loaders —
/// never spinners — so the layout does not jump when data arrives.

/// Shown when a list has no items.
class EmptyView extends StatelessWidget {
  const EmptyView({
    super.key,
    required this.title,
    required this.message,
    this.icon = Icons.inbox_outlined,
    this.actionLabel,
    this.onAction,
  });

  final String title;
  final String message;
  final IconData icon;
  final String? actionLabel;
  final VoidCallback? onAction;

  @override
  Widget build(BuildContext context) {
    return Center(
      child: Padding(
        padding: const EdgeInsets.all(SpgTokens.gapLarge),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            Icon(icon, size: 56, color: SpgTokens.gold),
            const SizedBox(height: SpgTokens.gapMedium),
            Text(title, style: SpgTokens.headingSmall, textAlign: TextAlign.center),
            const SizedBox(height: SpgTokens.gapSmall),
            Text(message, style: SpgTokens.bodyMuted, textAlign: TextAlign.center),
            if (actionLabel != null && onAction != null) ...[
              const SizedBox(height: SpgTokens.gapMedium),
              ElevatedButton(onPressed: onAction, child: Text(actionLabel!)),
            ],
          ],
        ),
      ),
    );
  }
}

/// Skeleton placeholder rows while a list loads.
class LoadingSkeleton extends StatelessWidget {
  const LoadingSkeleton({super.key, this.rows = 4});

  final int rows;

  @override
  Widget build(BuildContext context) {
    return ListView.builder(
      shrinkWrap: true,
      physics: const NeverScrollableScrollPhysics(),
      padding: const EdgeInsets.all(SpgTokens.margin),
      itemCount: rows,
      itemBuilder: (context, index) {
        return Container(
          height: 76,
          margin: const EdgeInsets.only(bottom: SpgTokens.gapMedium),
          decoration: SpgTokens.cardDecoration,
          child: Padding(
            padding: const EdgeInsets.all(SpgTokens.margin),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Container(
                  height: 14,
                  width: MediaQuery.of(context).size.width * 0.5,
                  decoration: BoxDecoration(
                    color: const Color(0xFFE8E2D5),
                    borderRadius: BorderRadius.circular(7),
                  ),
                ),
                const SizedBox(height: SpgTokens.gapSmall),
                Container(
                  height: 12,
                  width: MediaQuery.of(context).size.width * 0.75,
                  decoration: BoxDecoration(
                    color: const Color(0xFFF0EDE4),
                    borderRadius: BorderRadius.circular(6),
                  ),
                ),
              ],
            ),
          ),
        );
      },
    );
  }
}

/// Shown when a request fails, with a Retry button.
class ErrorView extends StatelessWidget {
  const ErrorView({
    super.key,
    required this.message,
    required this.onRetry,
  });

  final String message;
  final VoidCallback onRetry;

  @override
  Widget build(BuildContext context) {
    return Center(
      child: Padding(
        padding: const EdgeInsets.all(SpgTokens.gapLarge),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            const Icon(
              Icons.cloud_off_outlined,
              size: 56,
              color: SpgTokens.error,
            ),
            const SizedBox(height: SpgTokens.gapMedium),
            const Text(
              'Something went wrong',
              style: SpgTokens.headingSmall,
              textAlign: TextAlign.center,
            ),
            const SizedBox(height: SpgTokens.gapSmall),
            Text(message, style: SpgTokens.bodyMuted, textAlign: TextAlign.center),
            const SizedBox(height: SpgTokens.gapMedium),
            ElevatedButton(
              onPressed: onRetry,
              child: const Text('Retry'),
            ),
          ],
        ),
      ),
    );
  }
}
