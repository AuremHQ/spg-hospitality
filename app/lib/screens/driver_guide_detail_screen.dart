import 'package:flutter/material.dart';

import '../design_tokens.dart';
import '../models/driver_guide_model.dart';
import '../services/driver_api.dart';
import 'book_for_guest_screen.dart';

/// Driver/guide profile — Phase 6, blueprint Section 19 item 10.
///
/// Photo, rating, trips completed, languages (guides), vehicle
/// (drivers), areas/themes, verification badges, and the rate. The
/// phone number is NEVER shown — contact goes through the SPG pooled
/// numbers. "Book for your guest" opens the booking flow; the full
/// price is shown before the customer confirms.
class DriverGuideDetailScreen extends StatelessWidget {
  const DriverGuideDetailScreen({super.key, required this.person, this.api});

  final DriverGuide person;
  final DriverApi? api;

  @override
  Widget build(BuildContext context) {
    final kind = person.isGuide ? 'Guide' : 'Driver';
    return Scaffold(
      appBar: AppBar(title: Text(person.name)),
      body: SingleChildScrollView(
        padding: const EdgeInsets.all(SpgTokens.margin),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Container(
              decoration: SpgTokens.cardDecoration,
              padding: const EdgeInsets.all(SpgTokens.margin),
              child: Column(
                children: [
                  if (person.photoUrl != null && person.photoUrl!.isNotEmpty)
                    ClipRRect(
                      borderRadius: BorderRadius.circular(56),
                      child: Image.network(
                        person.photoUrl!,
                        width: 112,
                        height: 112,
                        fit: BoxFit.cover,
                        errorBuilder: (context, error, stackTrace) =>
                            const Icon(
                          Icons.person_outlined,
                          size: 112,
                          color: SpgTokens.muted,
                        ),
                      ),
                    )
                  else
                    const Icon(
                      Icons.person_outlined,
                      size: 112,
                      color: SpgTokens.muted,
                    ),
                  const SizedBox(height: SpgTokens.gapMedium),
                  Text(person.name, style: SpgTokens.headingMedium),
                  const SizedBox(height: 4),
                  Text(
                    '$kind · ★ ${person.ratingLabel} · ${person.tripsLabel}',
                    style: SpgTokens.body,
                  ),
                  const SizedBox(height: SpgTokens.gapSmall),
                  if (person.idVerified)
                    const Row(
                      mainAxisSize: MainAxisSize.min,
                      children: [
                        Icon(
                          Icons.verified_outlined,
                          size: 18,
                          color: SpgTokens.success,
                        ),
                        SizedBox(width: 4),
                        Text('ID verified', style: SpgTokens.body),
                      ],
                    ),
                  if (person.backgroundCheck == 'yes')
                    const Row(
                      mainAxisSize: MainAxisSize.min,
                      children: [
                        Icon(
                          Icons.shield_outlined,
                          size: 18,
                          color: SpgTokens.success,
                        ),
                        SizedBox(width: 4),
                        Text('Background check passed', style: SpgTokens.body),
                      ],
                    ),
                  if (person.backgroundCheck == 'pending' && person.isGuide)
                    const Row(
                      mainAxisSize: MainAxisSize.min,
                      children: [
                        Icon(
                          Icons.shield_outlined,
                          size: 18,
                          color: SpgTokens.gold,
                        ),
                        SizedBox(width: 4),
                        Text(
                          'Background check pending',
                          style: SpgTokens.body,
                        ),
                      ],
                    ),
                ],
              ),
            ),
            const SizedBox(height: SpgTokens.gapMedium),
            _DetailCard(
              title: 'About',
              rows: <String>[
                if (person.isDriver && person.vehicleLabel.isNotEmpty)
                  'Vehicle: ${person.vehicleLabel}',
                if (person.isGuide && person.languages.isNotEmpty)
                  'Languages: ${person.languages.join(', ')}',
                if (person.areas.isNotEmpty)
                  'Areas: ${person.areas.join(', ')}',
                if (person.themes.isNotEmpty)
                  'Tours: ${person.themes.join(', ')}',
                'Rate: ${person.rateLabel}',
              ],
            ),
            if (person.isDriver && person.insuranceExpired) ...[
              const SizedBox(height: SpgTokens.gapMedium),
              Container(
                decoration: SpgTokens.cardDecoration,
                padding: const EdgeInsets.all(SpgTokens.margin),
                child: const Text(
                  'This driver’s vehicle insurance has expired, so new '
                  'trips are blocked until it is renewed.',
                  style: TextStyle(color: SpgTokens.error),
                ),
              ),
            ],
            const SizedBox(height: SpgTokens.gapMedium),
            const Text(
              'You pay the driver/guide directly — their UPI in-app, '
              'or cash. The fee is never on the restaurant bill, and '
              'SPG never holds your money.',
              style: SpgTokens.bodyMuted,
            ),
            if (person.upiId != null && person.upiId!.isNotEmpty) ...[
              const SizedBox(height: SpgTokens.gapSmall),
              Text('UPI: ${person.upiId!}', style: SpgTokens.body),
            ],
            const SizedBox(height: SpgTokens.gapLarge),
            ElevatedButton(
              onPressed: person.isDriver && person.insuranceExpired
                  ? null
                  : () {
                      Navigator.of(context).push(
                        MaterialPageRoute<void>(
                          builder: (context) => BookForGuestScreen(
                            person: person,
                            api: api,
                          ),
                        ),
                      );
                    },
              child: Text('Book ${person.name} for your guest'),
            ),
          ],
        ),
      ),
    );
  }
}

class _DetailCard extends StatelessWidget {
  const _DetailCard({required this.title, required this.rows});

  final String title;
  final List<String> rows;

  @override
  Widget build(BuildContext context) {
    if (rows.isEmpty) return const SizedBox.shrink();
    return Container(
      decoration: SpgTokens.cardDecoration,
      padding: const EdgeInsets.all(SpgTokens.margin),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(title, style: SpgTokens.headingSmall),
          const SizedBox(height: SpgTokens.gapSmall),
          for (final row in rows) ...[
            Text(row, style: SpgTokens.body),
            const SizedBox(height: 4),
          ],
        ],
      ),
    );
  }
}
