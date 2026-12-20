import 'package:flutter/material.dart';

import '../design_tokens.dart';
import '../services/api_service.dart';
import '../services/notification_socket.dart';
import '../services/offers_api.dart';
import '../services/onboarding_service.dart';
import '../services/restaurant_api.dart';
import '../widgets/notification_bell.dart';
import '../widgets/promo_banner_carousel.dart';

/// Home screen — Phase 0 foundation + Phase 1 restaurant discovery +
/// Phase 2 table booking + Phase 3 QR-direct payments and calls +
/// Phase 4 reviews, walk-ins and help + Phase 5 hotel booking +
/// Item 2: per-role menus + promo banner carousel + profile entry.
///
/// The menu depends on the signed-in role (blueprint §19 screen 2):
/// Guest, Guide, Driver and Company each get their own menu. A menu
/// item with no screen behind it yet opens an honest "Coming soon"
/// state — never a dead tap, never a fake screen.
///
/// The banner carousel at the top is fed by the live offers feed
/// (GET /offers joined to restaurant names); when the feed is
/// unavailable it falls back to the real seeded offers
/// ([seededPromoBanners]) — never an invented campaign.
class HomeScreen extends StatefulWidget {
  const HomeScreen({
    super.key,
    this.profile,
    this.offersApi,
    this.restaurantApi,
  });

  /// Injected in tests; loaded from the device when null.
  final OnboardingProfile? profile;
  final OffersApi? offersApi;
  final RestaurantApi? restaurantApi;

  @override
  State<HomeScreen> createState() => _HomeScreenState();
}

class _HomeScreenState extends State<HomeScreen> {
  late final Future<_HomeData> _future;

  @override
  void initState() {
    super.initState();
    _future = _load();
  }

  Future<_HomeData> _load() async {
    final profile = widget.profile ??
        await OnboardingService.loadSavedProfile();
    final role = profile?.role ?? OnboardingRole.guest;
    final banners = await _loadBanners();
    return _HomeData(role: role, banners: banners);
  }

  Future<List<PromoBannerData>> _loadBanners() async {
    final offersApi = widget.offersApi ?? ApiService.instance;
    final restaurantApi = widget.restaurantApi ?? ApiService.instance;
    try {
      final offers = await offersApi.getOffers();
      final restaurants = await restaurantApi.getRestaurants(limit: 50);
      final names = <String, String>{
        for (final r in restaurants.items) r.id: r.name,
      };
      final live = offers
          .where((o) => o.status == 'active')
          .map((o) {
            final name = (o.restaurantName?.isNotEmpty ?? false)
                ? o.restaurantName!
                : (names[o.restaurantId] ?? '');
            return PromoBannerData(
              restaurantName: name,
              offerLabel: o.typeLabel,
              terms: o.terms ?? '',
              restaurantId: o.restaurantId,
            );
          })
          .where((b) => b.restaurantName.isNotEmpty)
          .toList();
      if (live.isNotEmpty) return live;
    } on ApiException {
      // Fall through to the seeded offers below.
    }
    return seededPromoBanners;
  }

  Future<void> _signOut(BuildContext context) async {
    NotificationSocket.instance.disconnect();
    await ApiService.instance.signOut();
    if (context.mounted) {
      Navigator.of(context).pushReplacementNamed('/onboarding');
    }
  }

  void _openMenuItem(BuildContext context, _MenuItem item) {
    if (item.route != null) {
      Navigator.of(context).pushNamed(item.route!);
    } else {
      Navigator.of(context).pushNamed(
        '/coming-soon',
        arguments: <String, String>{
          'title': item.title,
          'message': item.comingSoonMessage ??
              'This is coming soon. We are still building it.',
        },
      );
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(
        leading: Padding(
          padding: const EdgeInsets.only(left: 12, top: 8, bottom: 8),
          child: Image.asset(
            'assets/spg-logo-mark.png',
            height: 40,
            errorBuilder: (context, error, stackTrace) =>
                const Icon(Icons.account_balance_outlined),
          ),
        ),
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
            icon: const Icon(Icons.person_outline),
            tooltip: 'My profile',
            onPressed: () => Navigator.of(context).pushNamed('/profile'),
          ),
          IconButton(
            icon: const Icon(Icons.logout_outlined),
            tooltip: 'Sign out',
            onPressed: () => _signOut(context),
          ),
        ],
      ),
      body: FutureBuilder<_HomeData>(
        future: _future,
        builder: (context, snapshot) {
          final data = snapshot.data;
          final role = data?.role ?? OnboardingRole.guest;
          final banners = data?.banners ?? seededPromoBanners;
          final menu = _menuFor(role);
          return SingleChildScrollView(
            padding: const EdgeInsets.all(SpgTokens.margin),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                PromoBannerCarousel(banners: banners),
                const SizedBox(height: SpgTokens.gapMedium),
                Container(
                  decoration: SpgTokens.cardDecoration,
                  padding: const EdgeInsets.all(SpgTokens.margin),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      const Text('Welcome to SPG', style: SpgTokens.headingMedium),
                      const SizedBox(height: SpgTokens.gapSmall),
                      Text(
                        _welcomeText(role),
                        style: SpgTokens.body,
                      ),
                    ],
                  ),
                ),
                const SizedBox(height: SpgTokens.gapMedium),
                for (var i = 0; i < menu.length; i++) ...[
                  _MenuCard(
                    item: menu[i],
                    onTap: () => _openMenuItem(context, menu[i]),
                  ),
                  if (i < menu.length - 1)
                    const SizedBox(height: SpgTokens.gapMedium),
                ],
                const SizedBox(height: SpgTokens.gapLarge),
                const Text(
                  'Questions? Open Help & support above, or email '
                  'Sales@spghospitality.com.',
                  style: SpgTokens.caption,
                  textAlign: TextAlign.center,
                ),
              ],
            ),
          );
        },
      ),
    );
  }

  String _welcomeText(OnboardingRole role) {
    switch (role) {
      case OnboardingRole.guide:
        return 'Book tables and hotel stays for your guests, and keep '
            'track of your trips and earnings.';
      case OnboardingRole.driver:
        return 'Your trips, guest bookings and earnings in one place.';
      case OnboardingRole.company:
        return 'Book tables and hotel stays for your staff and guests.';
      case OnboardingRole.guest:
        return 'Restaurants and hotels in Delhi, booked in one place. '
            'Browse restaurants, menus and offers — and book a '
            'table or a hotel stay.';
    }
  }
}

class _HomeData {
  const _HomeData({required this.role, required this.banners});

  final OnboardingRole role;
  final List<PromoBannerData> banners;
}

class _MenuItem {
  const _MenuItem({
    required this.title,
    required this.subtitle,
    required this.icon,
    this.route,
    this.comingSoonMessage,
  });

  final String title;
  final String subtitle;
  final IconData icon;

  /// Named route to open; null means no screen exists yet.
  final String? route;
  final String? comingSoonMessage;
}

/// Per-role Home menus (blueprint §19 screen 2; Item 2, Dec 5 2026).
/// Items with `route: null` have no screen behind them yet and open
/// the honest "Coming soon" state.
List<_MenuItem> _menuFor(OnboardingRole role) {
  switch (role) {
    case OnboardingRole.guest:
      return const <_MenuItem>[
        _MenuItem(
          title: 'Discover restaurants',
          subtitle: 'Browse menus and book a table',
          icon: Icons.restaurant_outlined,
          route: '/discovery',
        ),
        _MenuItem(
          title: 'My bookings',
          subtitle: 'Upcoming and past table bookings',
          icon: Icons.calendar_today_outlined,
          route: '/bookings',
        ),
        _MenuItem(
          title: 'Book a hotel',
          subtitle: 'Find a stay in Delhi',
          icon: Icons.hotel_outlined,
          route: '/hotels',
        ),
        _MenuItem(
          title: 'Offers',
          subtitle: 'Restaurant and repeat-customer offers',
          icon: Icons.local_offer_outlined,
          route: '/offers',
        ),
        _MenuItem(
          title: 'Direct bill',
          subtitle: 'Pay a restaurant bill directly',
          icon: Icons.receipt_long_outlined,
          comingSoonMessage:
              'Paying a restaurant bill directly, without a booking, '
              'is coming soon.',
        ),
        _MenuItem(
          title: 'Help',
          subtitle: 'FAQs and how to reach us',
          icon: Icons.help_outline,
          route: '/help',
        ),
      ];
    case OnboardingRole.guide:
      return const <_MenuItem>[
        _MenuItem(
          title: 'Book for my guest',
          subtitle: 'Book a table or a hotel stay for your guest',
          icon: Icons.group_add_outlined,
          comingSoonMessage:
              'Booking for your guest is coming soon. You will pick '
              'the restaurant, date, time and party size, and add '
              'your guest’s name and phone.',
        ),
        _MenuItem(
          title: 'Guest bookings',
          subtitle: 'Bookings you made for your guests',
          icon: Icons.calendar_today_outlined,
          route: '/bookings',
        ),
        _MenuItem(
          title: 'Restaurants for guests',
          subtitle: 'Browse restaurants for your guests',
          icon: Icons.restaurant_outlined,
          route: '/discovery',
        ),
        _MenuItem(
          title: 'Hotels for guests',
          subtitle: 'Find a stay for your guests',
          icon: Icons.hotel_outlined,
          route: '/hotels',
        ),
        _MenuItem(
          title: 'My languages & area',
          subtitle: 'Languages you speak and where you work',
          icon: Icons.language_outlined,
          route: '/profile',
        ),
        _MenuItem(
          title: 'My earnings',
          subtitle: 'Fees, commission and remittances',
          icon: Icons.account_balance_wallet_outlined,
          route: '/earnings',
        ),
      ];
    case OnboardingRole.driver:
      return const <_MenuItem>[
        _MenuItem(
          title: 'My trips',
          subtitle: 'Driver trips, live location and SOS',
          icon: Icons.route_outlined,
          route: '/my-trips',
        ),
        _MenuItem(
          title: 'Book for my guest',
          subtitle: 'Book a table or a hotel stay for your guest',
          icon: Icons.group_add_outlined,
          comingSoonMessage:
              'Booking for your guest is coming soon. You will pick '
              'the restaurant, date, time and party size, and add '
              'your guest’s name and phone.',
        ),
        _MenuItem(
          title: 'Guest bookings',
          subtitle: 'Bookings you made for your guests',
          icon: Icons.calendar_today_outlined,
          route: '/bookings',
        ),
        _MenuItem(
          title: 'Restaurants',
          subtitle: 'Browse menus and book a table',
          icon: Icons.restaurant_outlined,
          route: '/discovery',
        ),
        _MenuItem(
          title: 'Hotels',
          subtitle: 'Find a stay in Delhi',
          icon: Icons.hotel_outlined,
          route: '/hotels',
        ),
        _MenuItem(
          title: 'Vehicle & earnings',
          subtitle: 'Your vehicle, fees and remittances',
          icon: Icons.directions_car_outlined,
          route: '/earnings',
        ),
      ];
    case OnboardingRole.company:
      return const <_MenuItem>[
        _MenuItem(
          title: 'Book for our guest',
          subtitle: 'Book a table or a hotel stay for your guest',
          icon: Icons.group_add_outlined,
          comingSoonMessage:
              'Booking for your guest is coming soon. You will pick '
              'the restaurant, date, time and party size, and add '
              'your guest’s name and phone.',
        ),
        _MenuItem(
          title: 'Company bookings',
          subtitle: 'Bookings made for your staff and guests',
          icon: Icons.calendar_today_outlined,
          route: '/bookings',
        ),
        _MenuItem(
          title: 'Guests & staff',
          subtitle: 'People your company books for',
          icon: Icons.people_outline,
          comingSoonMessage:
              'Your guests and staff list is coming soon.',
        ),
        _MenuItem(
          title: 'Restaurants',
          subtitle: 'Browse menus and book a table',
          icon: Icons.restaurant_outlined,
          route: '/discovery',
        ),
        _MenuItem(
          title: 'Hotels',
          subtitle: 'Find a stay in Delhi',
          icon: Icons.hotel_outlined,
          route: '/hotels',
        ),
        _MenuItem(
          title: 'Bills & reports',
          subtitle: 'Bills for company bookings, and reports',
          icon: Icons.receipt_long_outlined,
          comingSoonMessage:
              'Company bills and reports are coming soon.',
        ),
      ];
  }
}

class _MenuCard extends StatelessWidget {
  const _MenuCard({required this.item, required this.onTap});

  final _MenuItem item;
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
              child: Icon(item.icon, color: SpgTokens.goldLight),
            ),
            const SizedBox(width: SpgTokens.gapMedium),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(item.title, style: SpgTokens.headingSmall),
                  Text(item.subtitle, style: SpgTokens.bodyMuted),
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
