import 'package:flutter/material.dart';

import 'design_tokens.dart';
import 'models/booking_model.dart';
import 'screens/booking_flow_screen.dart';
import 'screens/call_history_screen.dart';
import 'screens/coming_soon_screen.dart';
import 'screens/discovery_screen.dart';
import 'screens/driver_earnings_screen.dart';
import 'screens/driver_guide_list_screen.dart';
import 'screens/handicraft_store_list_screen.dart';
import 'screens/help_screen.dart';
import 'screens/home_screen.dart';
import 'screens/hotel_search_screen.dart';
import 'screens/i_paid_screen.dart';
import 'screens/join_waitlist_screen.dart';
import 'screens/leave_review_screen.dart';
import 'screens/my_bookings_screen.dart';
import 'screens/my_trips_screen.dart';
import 'screens/my_waitlist_screen.dart';
import 'screens/notifications_screen.dart';
import 'screens/offers_screen.dart';
import 'screens/onboarding_screen.dart';
import 'screens/payment_history_screen.dart';
import 'screens/profile_screen.dart';
import 'screens/receipt_screen.dart';
import 'screens/referral_screen.dart';
import 'screens/reviews_screen.dart';
import 'screens/sign_in_screen.dart';
import 'services/api_service.dart';
import 'services/beep_service.dart';
import 'services/notification_socket.dart';

/// SPG Hospitality — Phase 0 entry point + Phase 1 discovery + Phase 2
/// booking + Phase 3 payments and calls + Phase 4 reviews, walk-ins,
/// call logs and help + Phase 5 hotel booking + Phase 6 drivers/guides,
/// offers/loyalty and handicrafts. Routes: /signin, /home,
/// /notifications, /discovery, /booking (booking flow, takes
/// restaurantId + restaurantName as arguments), /bookings (my
/// bookings), /hotels (hotel search), /i-paid (record a payment, takes a booking), /payments
/// (payment history, takes a booking), /receipt (one payment, takes a
/// paymentId), /calls (call history, takes restaurantId +
/// restaurantName), /reviews (restaurant reviews, takes restaurantId
/// + restaurantName), /leave-review (leave a review, takes
/// restaurantId + restaurantName), /join-waitlist
/// (join the waitlist, takes restaurantId + restaurantName),
/// /my-waitlist (waitlist status, takes restaurantId +
/// restaurantName + optional walkinId), /help (FAQ + support),
/// /drivers (drivers & guides list), /my-trips (my driver/guide
/// trips), /earnings (driver/guide earnings + remittances), /offers
/// (offers list), /referrals (referral code + my referrals),
/// /handicrafts (artisan & gift stores).
/// If a JWT is already stored, the app opens straight on /home.
///
/// Note: Phase 1 has no bottom tab bar — the blueprint's Home / Bookings /
/// Notifications / Profile tabs are routes, not a tab bar, so Bookings is
/// wired as a route reached from Home and from the booking flow. No
/// restructure.
Future<void> main() async {
  WidgetsFlutterBinding.ensureInitialized();
  await ApiService.instance.init();
  await BeepService.instance.init();
  runApp(const SpgApp());
}

class SpgApp extends StatefulWidget {
  const SpgApp({super.key});

  @override
  State<SpgApp> createState() => _SpgAppState();
}

class _SpgAppState extends State<SpgApp> {
  @override
  void initState() {
    super.initState();
    if (ApiService.instance.isSignedIn) {
      NotificationSocket.instance.connect();
    }
  }

  @override
  void dispose() {
    NotificationSocket.instance.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return MaterialApp(
      title: 'SPG Hospitality',
      debugShowCheckedModeBanner: false,
      theme: SpgTokens.theme,
      initialRoute:
          ApiService.instance.isSignedIn ? '/home' : '/onboarding',
      routes: <String, WidgetBuilder>{
        '/onboarding': (context) => const OnboardingScreen(),
        '/signin': (context) => const SignInScreen(),
        '/home': (context) => const HomeScreen(),
        '/notifications': (context) => const NotificationsScreen(),
        '/discovery': (context) => const DiscoveryScreen(),
        '/bookings': (context) => MyBookingsScreen(
              hotelApi: ApiService.instance,
            ),
        '/hotels': (context) => const HotelSearchScreen(),
        '/drivers': (context) => const DriverGuideListScreen(),
        '/my-trips': (context) => const MyTripsScreen(),
        '/earnings': (context) => const DriverEarningsScreen(),
        '/offers': (context) => const OffersScreen(),
        '/referrals': (context) => const ReferralScreen(),
        '/handicrafts': (context) => const HandicraftStoreListScreen(),
        '/help': (context) => const HelpScreen(),
        '/profile': (context) => const ProfileScreen(),
      },
      onGenerateRoute: (settings) {
        if (settings.name == '/coming-soon') {
          final args = settings.arguments;
          final title = args is Map<String, String>
              ? args['title'] ?? 'Coming soon'
              : 'Coming soon';
          final message =
              args is Map<String, String> ? args['message'] : null;
          return MaterialPageRoute<void>(
            builder: (context) => ComingSoonScreen(
              title: title,
              message: message,
            ),
            settings: settings,
          );
        }
        if (settings.name == '/booking') {
          final args = settings.arguments;
          if (args is Map<String, String>) {
            return MaterialPageRoute<void>(
              builder: (context) => BookingFlowScreen(
                restaurantId: args['restaurantId'] ?? '',
                restaurantName: args['restaurantName'] ?? '',
              ),
              settings: settings,
            );
          }
        }
        if (settings.name == '/i-paid') {
          final args = settings.arguments;
          if (args is Map<String, Object?> && args['booking'] is Booking) {
            return MaterialPageRoute<void>(
              builder: (context) => IPaidScreen(
                booking: args['booking'] as Booking,
              ),
              settings: settings,
            );
          }
        }
        if (settings.name == '/payments') {
          final args = settings.arguments;
          if (args is Map<String, Object?> && args['booking'] is Booking) {
            return MaterialPageRoute<void>(
              builder: (context) => PaymentHistoryScreen(
                booking: args['booking'] as Booking,
              ),
              settings: settings,
            );
          }
        }
        if (settings.name == '/receipt') {
          final args = settings.arguments;
          if (args is Map<String, Object?> &&
              args['paymentId'] is String) {
            return MaterialPageRoute<void>(
              builder: (context) => ReceiptScreen(
                paymentId: args['paymentId'] as String,
              ),
              settings: settings,
            );
          }
        }
        if (settings.name == '/calls') {
          final args = settings.arguments;
          if (args is Map<String, String>) {
            return MaterialPageRoute<void>(
              builder: (context) => CallHistoryScreen(
                restaurantId: args['restaurantId'] ?? '',
                restaurantName: args['restaurantName'] ?? '',
              ),
              settings: settings,
            );
          }
        }
        if (settings.name == '/reviews') {
          final args = settings.arguments;
          if (args is Map<String, String>) {
            return MaterialPageRoute<void>(
              builder: (context) => ReviewsScreen(
                restaurantId: args['restaurantId'] ?? '',
                restaurantName: args['restaurantName'] ?? '',
              ),
              settings: settings,
            );
          }
        }
        if (settings.name == '/leave-review') {
          final args = settings.arguments;
          if (args is Map<String, String>) {
            return MaterialPageRoute<void>(
              builder: (context) => LeaveReviewScreen(
                restaurantId: args['restaurantId'] ?? '',
                restaurantName: args['restaurantName'] ?? '',
              ),
              settings: settings,
            );
          }
        }
        if (settings.name == '/join-waitlist') {
          final args = settings.arguments;
          if (args is Map<String, String>) {
            return MaterialPageRoute<void>(
              builder: (context) => JoinWaitlistScreen(
                restaurantId: args['restaurantId'] ?? '',
                restaurantName: args['restaurantName'] ?? '',
              ),
              settings: settings,
            );
          }
        }
        if (settings.name == '/my-waitlist') {
          final args = settings.arguments;
          if (args is Map<String, String>) {
            return MaterialPageRoute<void>(
              builder: (context) => MyWaitlistScreen(
                restaurantId: args['restaurantId'] ?? '',
                restaurantName: args['restaurantName'] ?? '',
                walkinId: args['walkinId'],
              ),
              settings: settings,
            );
          }
        }
        return null;
      },
    );
  }
}
