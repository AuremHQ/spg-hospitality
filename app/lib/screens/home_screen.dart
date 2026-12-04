import 'package:flutter/material.dart';

import '../design_tokens.dart';
import '../services/api_service.dart';
import '../services/notification_socket.dart';
import '../widgets/notification_bell.dart';

/// Home screen — Phase 0 foundation + Phase 1 restaurant discovery +
/// Phase 2 table booking + Phase 3 QR-direct payments and calls +
/// Phase 4 reviews, walk-ins and help + Phase 5 hotel booking.
class HomeScreen extends StatelessWidget {
  const HomeScreen({super.key});

  Future<void> _signOut(BuildContext context) async {
    NotificationSocket.instance.disconnect();
    await ApiService.instance.signOut();
    if (context.mounted) {
      Navigator.of(context).pushReplacementNamed('/signin');
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(
        title: const Row(
          children: [
            Text('SPG', style: TextStyle(letterSpacing: 2)),
            SizedBox(width: 6),
            Text(
              'Hospitality',
              style: TextStyle(
                fontFamily: SpgTokens.headingFontFamily,
                fontSize: 16,
                fontWeight: FontWeight.w400,
                color: SpgTokens.goldLight,
              ),
            ),
          ],
        ),
        actions: [
          const NotificationBell(),
          IconButton(
            icon: const Icon(Icons.logout_outlined),
            tooltip: 'Sign out',
            onPressed: () => _signOut(context),
          ),
        ],
      ),
      body: SingleChildScrollView(
        padding: const EdgeInsets.all(SpgTokens.margin),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Container(
              decoration: SpgTokens.cardDecoration,
              padding: const EdgeInsets.all(SpgTokens.margin),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  const Text('Welcome to SPG', style: SpgTokens.headingMedium),
                  const SizedBox(height: SpgTokens.gapSmall),
                  const Text(
                    'Restaurants and hotels in Delhi, booked in one place. '
                    'Browse restaurants, menus and offers — and book a '
                    'table or a hotel stay.',
                    style: SpgTokens.body,
                  ),
                  const SizedBox(height: SpgTokens.gapSmall),
                  Container(
                    padding: const EdgeInsets.symmetric(
                      horizontal: 10,
                      vertical: 4,
                    ),
                    decoration: BoxDecoration(
                      color: SpgTokens.cream,
                      borderRadius: BorderRadius.circular(8),
                      border: Border.all(color: SpgTokens.goldLight),
                    ),
                    child: const Text(
                      'Phase 5 — hotel booking live',
                      style: TextStyle(
                        color: SpgTokens.gold,
                        fontWeight: FontWeight.w600,
                        fontSize: 12,
                      ),
                    ),
                  ),
                ],
              ),
            ),
            const SizedBox(height: SpgTokens.gapMedium),
            _PlaceholderCard(
              icon: Icons.restaurant_outlined,
              title: 'Restaurants',
              subtitle: 'Browse menus and book a table',
              onTap: () =>
                  Navigator.of(context).pushNamed('/discovery'),
            ),
            const SizedBox(height: SpgTokens.gapMedium),
            _PlaceholderCard(
              icon: Icons.calendar_today_outlined,
              title: 'My bookings',
              subtitle: 'Upcoming and past table bookings',
              onTap: () =>
                  Navigator.of(context).pushNamed('/bookings'),
            ),
            const SizedBox(height: SpgTokens.gapMedium),
            _PlaceholderCard(
              icon: Icons.hotel_outlined,
              title: 'Hotels',
              subtitle: 'Find a stay in Delhi',
              onTap: () => Navigator.of(context).pushNamed('/hotels'),
            ),
            const SizedBox(height: SpgTokens.gapMedium),
            _PlaceholderCard(
              icon: Icons.directions_car_outlined,
              title: 'Drivers & guides',
              subtitle: 'Book a driver or guide for your guest',
              onTap: () =>
                  Navigator.of(context).pushNamed('/drivers'),
            ),
            const SizedBox(height: SpgTokens.gapMedium),
            _PlaceholderCard(
              icon: Icons.route_outlined,
              title: 'My trips',
              subtitle: 'Driver and guide trips, live location and SOS',
              onTap: () =>
                  Navigator.of(context).pushNamed('/my-trips'),
            ),
            const SizedBox(height: SpgTokens.gapMedium),
            _PlaceholderCard(
              icon: Icons.local_offer_outlined,
              title: 'Offers',
              subtitle: 'Restaurant and repeat-customer offers',
              onTap: () => Navigator.of(context).pushNamed('/offers'),
            ),
            const SizedBox(height: SpgTokens.gapMedium),
            _PlaceholderCard(
              icon: Icons.group_add_outlined,
              title: 'Refer & earn',
              subtitle: 'Your referral code and rewards',
              onTap: () =>
                  Navigator.of(context).pushNamed('/referrals'),
            ),
            const SizedBox(height: SpgTokens.gapMedium),
            _PlaceholderCard(
              icon: Icons.storefront_outlined,
              title: 'Handicrafts',
              subtitle: 'Artisan and gift stores with partner discounts',
              onTap: () =>
                  Navigator.of(context).pushNamed('/handicrafts'),
            ),
            const SizedBox(height: SpgTokens.gapMedium),
            _PlaceholderCard(
              icon: Icons.account_balance_wallet_outlined,
              title: 'My earnings',
              subtitle: 'Driver/guide fees, commission and remittances',
              onTap: () =>
                  Navigator.of(context).pushNamed('/earnings'),
            ),
            const SizedBox(height: SpgTokens.gapMedium),
            _PlaceholderCard(
              icon: Icons.help_outline,
              title: 'Help & support',
              subtitle: 'FAQs and how to reach us',
              onTap: () => Navigator.of(context).pushNamed('/help'),
            ),
            const SizedBox(height: SpgTokens.gapLarge),
            const Text(
              'Questions? Open Help & support above, or email '
              'Sales@spghospitality.com.',
              style: SpgTokens.caption,
              textAlign: TextAlign.center,
            ),
          ],
        ),
      ),
    );
  }
}

class _PlaceholderCard extends StatelessWidget {
  const _PlaceholderCard({
    required this.icon,
    required this.title,
    required this.subtitle,
    required this.onTap,
  });

  final IconData icon;
  final String title;
  final String subtitle;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    return InkWell(
      onTap: onTap,
      borderRadius: BorderRadius.circular(SpgTokens.cardRadius),
      child: Container(
        decoration: SpgTokens.cardDecoration,
        padding: const EdgeInsets.all(SpgTokens.margin),
        child: Row(
          children: [
            Container(
              width: 48,
              height: 48,
              decoration: BoxDecoration(
                color: SpgTokens.navy,
                borderRadius: BorderRadius.circular(SpgTokens.cardRadius),
              ),
              child: Icon(icon, color: SpgTokens.goldLight),
            ),
            const SizedBox(width: SpgTokens.gapMedium),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(title, style: SpgTokens.headingSmall),
                  Text(subtitle, style: SpgTokens.bodyMuted),
                ],
              ),
            ),
            const Icon(Icons.chevron_right, color: SpgTokens.muted),
          ],
        ),
      ),
    );
  }
}
