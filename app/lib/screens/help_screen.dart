import 'package:flutter/material.dart';

import '../design_tokens.dart';
import '../services/link_opener.dart';

/// Help / FAQ — Phase 4, blueprint Sections 20 and 21.
///
/// The most common questions, answered from decisions already made
/// in the blueprint. Where the blueprint has NOT decided something,
/// the answer says so plainly (hotel payment) instead of inventing
/// one.
///
/// Support contact (Section 20): one support email and one separate
/// support number, never mixed with the booking-call number pool.
/// - Email: Sales@spghospitality.com (decided Dec 4, 2026).
/// - Phone: shown ONLY when the app was built with one configured
///   (`--dart-define SPG_SUPPORT_PHONE=+91...`). The number is NOT
///   in the blueprint (Section 16 Q7 is still open — numbers come
///   from the telephony provider), so it is never hardcoded here:
///   with no number configured the screen says "Support number
///   coming soon — email us".
class HelpScreen extends StatelessWidget {
  const HelpScreen({
    super.key,
    this.onOpenLink,
  });

  /// Opens a link (mailto: / tel:). Defaults to [openExternalLink].
  /// Injected so widget tests can assert the exact link.
  final void Function(String url)? onOpenLink;

  /// Support phone from the app build config, or "" when none was
  /// configured. Never a hardcoded number.
  static const String supportPhone = String.fromEnvironment(
    'SPG_SUPPORT_PHONE',
  );

  static const String supportEmail = 'Sales@spghospitality.com';

  void _open(String url) {
    final open = onOpenLink ?? openExternalLink;
    open(url);
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('Help & support')),
      body: ListView(
        padding: const EdgeInsets.all(SpgTokens.margin),
        children: [
          Container(
            decoration: SpgTokens.cardDecoration,
            padding: const EdgeInsets.all(SpgTokens.margin),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                const Text('Contact support', style: SpgTokens.headingSmall),
                const SizedBox(height: SpgTokens.gapSmall),
                const Text(
                  'We aim to reply within 24 hours.',
                  style: SpgTokens.bodyMuted,
                ),
                const SizedBox(height: SpgTokens.gapMedium),
                // ListTile paints its ink on the nearest Material, so
                // it needs its own transparent Material inside this
                // decorated card, or Flutter asserts in debug/tests
                // that the splash would be invisible.
                Material(
                  color: Colors.transparent,
                  child: ListTile(
                    contentPadding: EdgeInsets.zero,
                    leading: const Icon(
                      Icons.email_outlined,
                      color: SpgTokens.navy,
                    ),
                    title: const Text(supportEmail),
                    subtitle: const Text('Email us any time'),
                    onTap: () => _open('mailto:$supportEmail'),
                  ),
                ),
                if (supportPhone.isNotEmpty)
                  Material(
                    color: Colors.transparent,
                    child: ListTile(
                      contentPadding: EdgeInsets.zero,
                      leading: const Icon(
                        Icons.phone_outlined,
                        color: SpgTokens.navy,
                      ),
                      title: Text(supportPhone),
                      subtitle: const Text('Call support'),
                      onTap: () => _open('tel:$supportPhone'),
                    ),
                  )
                else
                  const Material(
                    color: Colors.transparent,
                    child: ListTile(
                      contentPadding: EdgeInsets.zero,
                      leading: Icon(
                        Icons.phone_outlined,
                        color: SpgTokens.muted,
                      ),
                      title: Text('Support number coming soon — email us'),
                      subtitle: Text(
                        'Our support phone number is not set up yet. '
                        'Email us and we will get back to you.',
                      ),
                    ),
                  ),
              ],
            ),
          ),
          const SizedBox(height: SpgTokens.gapLarge),
          const Text(
            'Frequently asked questions',
            style: SpgTokens.headingMedium,
          ),
          const SizedBox(height: SpgTokens.gapSmall),
          for (final item in _faqs)
            _FaqItem(question: item.question, answer: item.answer),
        ],
      ),
    );
  }
}

class _FaqItem extends StatelessWidget {
  const _FaqItem({required this.question, required this.answer});

  final String question;
  final String answer;

  @override
  Widget build(BuildContext context) {
    return Container(
      decoration: SpgTokens.cardDecoration,
      padding: const EdgeInsets.all(SpgTokens.margin),
      margin: const EdgeInsets.only(bottom: SpgTokens.gapMedium),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(question, style: SpgTokens.headingSmall),
          const SizedBox(height: SpgTokens.gapSmall),
          Text(answer, style: SpgTokens.body),
        ],
      ),
    );
  }
}

class _Faq {
  const _Faq(this.question, this.answer);

  final String question;
  final String answer;
}

/// The most common questions from blueprint Section 21. Answers
/// follow the blueprint exactly; open questions say so.
const List<_Faq> _faqs = <_Faq>[
  _Faq(
    'How do I book a table?',
    'Open the app, pick a restaurant, tap "Book a table", pick GROUP '
        'or FIT, pick a date, time, and party size, and confirm. You '
        'get a booking ID and a confirmation on push and WhatsApp.',
  ),
  _Faq(
    'What is the difference between GROUP and FIT booking?',
    'GROUP is for a large party booking together — a family function, '
        'corporate dinner, or tour group. One contact person books for '
        'the whole group, with a group rate or package, an advance '
        'deposit if the restaurant asks for one, and one booking ID. '
        'FIT is for one person or a small party booking on their own — '
        'the standard table booking with instant confirmation.',
  ),
  _Faq(
    'How do I join a walk-in waitlist?',
    'Open the restaurant page, tap "Join waitlist", enter your party '
        'size and name. You get a waitlist number and an estimated '
        'wait. The app tells you when your table is nearly ready and '
        'when it is ready. You then have 10 minutes to arrive, or the '
        'table is released.',
  ),
  _Faq(
    'How do I pay?',
    'You pay by scanning the restaurant\'s own QR code with any UPI '
        'app (Google Pay, PhonePe, Paytm, BHIM). The money goes '
        'straight from your bank to the restaurant\'s bank account. '
        'SPG never holds your money. After paying, tap "I paid" in '
        'the app, enter the amount and the UPI reference/UTR number. '
        'The restaurant confirms receipt, and you get a receipt in '
        'the app. Entering the UTR only records it — the restaurant\'s '
        'manual confirmation is the real check.',
  ),
  _Faq(
    'Does SPG take a cut of my food bill?',
    'No. You pay the restaurant directly by its own QR. SPG does not '
        'take a cut of the food bill.',
  ),
  _Faq(
    'Can I cancel my booking?',
    'Yes. Open your booking and tap "Cancel". The cancellation rule '
        'is shown before you book and on the booking itself — free '
        'cancellation until a fixed time before the booking, and a fee '
        'after that. The exact free-cancellation window is set per '
        'restaurant.',
  ),
  _Faq(
    'What happens if I do not show up?',
    'The restaurant can mark you as a no-show. Repeated no-shows can '
        'be flagged on your account.',
  ),
  _Faq(
    'Can I get a refund?',
    'Refunds are between you and the restaurant directly (for '
        'example, a UPI reversal). The app does not hold your money, '
        'so it cannot refund you.',
  ),
  _Faq(
    'How do I call the restaurant?',
    'Tap "Call" on the restaurant page. The call goes through that '
        'restaurant\'s number from SPG\'s virtual-number pool and is '
        'forwarded to the restaurant. You never see the restaurant\'s '
        'direct number. A message plays first: "This call is being '
        'recorded." Every call is recorded.',
  ),
  _Faq(
    'How do I book a hotel?',
    'Tap "Hotels", pick a city/area, check-in and check-out dates, '
        'and guests. Pick a hotel and a room, and confirm. You get a '
        'booking ID and a confirmation. The cancellation policy is '
        'shown clearly before you book.',
  ),
  _Faq(
    'How do I pay for a hotel?',
    'Not decided yet. The two options are QR-direct to the hotel '
        '(same as restaurants) or paying in the app through a payment '
        'gateway. We will update this answer once it is decided.',
  ),
  _Faq(
    'How do I delete my account and my data?',
    'Go to Profile → Delete my account. You are asked to confirm '
        'twice, and the app explains what is deleted (your personal '
        'data) and what is kept (anonymous booking records, which '
        'cannot identify you).',
  ),
];
