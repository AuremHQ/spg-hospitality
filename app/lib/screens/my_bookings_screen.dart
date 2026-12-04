import 'package:flutter/material.dart';

import '../design_tokens.dart';
import '../models/booking_model.dart';
import '../models/hotel_model.dart';
import '../services/api_service.dart';
import '../services/booking_api.dart';
import '../services/hotel_api.dart';
import '../widgets/state_views.dart';
import 'booking_confirmed_screen.dart';
import 'hotel_booking_confirmed_screen.dart';

/// My bookings screen — Phase 2, blueprint Section 19 item 7 +
/// Phase 5 hotel bookings.
///
/// Three tabs — Upcoming and Past table bookings, plus Hotels. Each
/// card shows restaurant/hotel, date, party size, a type badge
/// (GROUP/FIT) and status. Tap a booking to open it; cancel an
/// upcoming booking from its card.
///
/// Empty state (exact blueprint wording): "No bookings yet — find a
/// restaurant and book your first table".
class MyBookingsScreen extends StatefulWidget {
  const MyBookingsScreen({super.key, this.api, this.hotelApi});

  /// Injected for widget tests; defaults to the real [ApiService].
  final BookingApi? api;

  /// Injected for widget tests. Null means hotel bookings are not
  /// loaded (widget tests that only fake table bookings pass nothing
  /// here, so no real network call is made). Production passes the
  /// real [ApiService] via the /bookings route.
  final HotelApi? hotelApi;

  @override
  State<MyBookingsScreen> createState() => _MyBookingsScreenState();
}

class _MyBookingsScreenState extends State<MyBookingsScreen> {
  BookingApi get _api => widget.api ?? ApiService.instance;

  List<Booking> _bookings = <Booking>[];
  bool _loading = true;
  String? _error;

  List<HotelBooking> _hotelBookings = <HotelBooking>[];
  bool _hotelLoading = true;
  String? _hotelError;

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    setState(() {
      _loading = true;
      _error = null;
      _hotelLoading = true;
      _hotelError = null;
    });
    try {
      final bookings = await _api.getMyBookings();
      if (!mounted) return;
      setState(() {
        _bookings = bookings;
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
    await _loadHotels();
  }

  /// Hotel bookings load separately: a hotel failure never hides the
  /// table bookings, and no hotel call is made at all when no
  /// [HotelApi] was injected (see [MyBookingsScreen.hotelApi]).
  Future<void> _loadHotels() async {
    final hotelApi = widget.hotelApi;
    if (hotelApi == null) {
      if (!mounted) return;
      setState(() => _hotelLoading = false);
      return;
    }
    try {
      final bookings = await hotelApi.getMyHotelBookings();
      if (!mounted) return;
      setState(() {
        _hotelBookings = bookings;
        _hotelLoading = false;
        _hotelError = null;
      });
    } on ApiException catch (e) {
      if (!mounted) return;
      setState(() {
        _hotelLoading = false;
        _hotelError = e.message;
      });
    } on Object {
      if (!mounted) return;
      setState(() {
        _hotelLoading = false;
        _hotelError = 'No connection. Check your internet and try again.';
      });
    }
  }

  List<Booking> get _upcoming =>
      _bookings.where((booking) => booking.isUpcoming).toList();

  List<Booking> get _past =>
      _bookings.where((booking) => !booking.isUpcoming).toList();

  void _openBooking(Booking booking) {
    Navigator.of(context).push(
      MaterialPageRoute<void>(
        builder: (context) => BookingConfirmedScreen(
          booking: booking,
          api: widget.api,
        ),
      ),
    ).then((_) => _load());
  }

  Future<void> _cancelBooking(Booking booking) async {
    final confirmed = await showDialog<bool>(
      context: context,
      builder: (context) => AlertDialog(
        title: const Text('Cancel this booking?'),
        content: Text(
          booking.cancellationRule ??
              'Cancellation is free until a few hours before your '
                  'booking — the restaurant confirms the exact rule.',
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.of(context).pop(false),
            child: const Text('Keep booking'),
          ),
          TextButton(
            onPressed: () => Navigator.of(context).pop(true),
            child: const Text('Cancel booking'),
          ),
        ],
      ),
    );
    if (confirmed != true) return;
    try {
      await _api.cancelBooking(booking.id);
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('Booking cancelled')),
      );
      await _load();
    } on ApiException catch (e) {
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(content: Text(e.message)),
      );
    } on Object {
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(
          content: Text('No connection. Check your internet and try again.'),
        ),
      );
    }
  }

  void _openHotelBooking(HotelBooking booking) {
    Navigator.of(context).push(
      MaterialPageRoute<void>(
        builder: (context) => HotelBookingConfirmedScreen(
          booking: booking,
          api: widget.hotelApi,
        ),
      ),
    ).then((_) => _load());
  }

  Future<void> _cancelHotelBooking(HotelBooking booking) async {
    final hotelApi = widget.hotelApi;
    if (hotelApi == null) return;
    final confirmed = await showDialog<bool>(
      context: context,
      builder: (context) => AlertDialog(
        title: const Text('Cancel this hotel booking?'),
        content: Text(
          booking.cancellationPolicy ??
              'Cancellation follows the hotel\'s policy — the hotel '
                  'confirms the exact rule on your booking.',
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.of(context).pop(false),
            child: const Text('Keep booking'),
          ),
          TextButton(
            onPressed: () => Navigator.of(context).pop(true),
            child: const Text('Cancel booking'),
          ),
        ],
      ),
    );
    if (confirmed != true) return;
    try {
      await hotelApi.cancelHotelBooking(booking.id);
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('Hotel booking cancelled')),
      );
      await _load();
    } on ApiException catch (e) {
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(content: Text(e.message)),
      );
    } on Object {
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(
          content: Text('No connection. Check your internet and try again.'),
        ),
      );
    }
  }

  @override
  Widget build(BuildContext context) {
    return DefaultTabController(
      length: 3,
      child: Scaffold(
        appBar: AppBar(
          title: const Text('My bookings'),
          bottom: const TabBar(
            tabs: <Widget>[
              Tab(text: 'Upcoming'),
              Tab(text: 'Past'),
              Tab(text: 'Hotels'),
            ],
          ),
        ),
        body: _buildBody(),
      ),
    );
  }

  Widget _buildBody() {
    if (_loading) {
      return const LoadingSkeleton(rows: 4);
    }
    if (_error != null) {
      return ErrorView(message: _error!, onRetry: _load);
    }
    if (_bookings.isEmpty && _hotelBookings.isEmpty) {
      return EmptyView(
        title: 'No bookings yet',
        message: 'No bookings yet — find a restaurant and book your '
            'first table',
        icon: Icons.calendar_today_outlined,
        actionLabel: 'Find a restaurant',
        onAction: () => Navigator.of(context).pushNamed('/discovery'),
      );
    }
    return TabBarView(
      children: [
        _BookingList(
          bookings: _upcoming,
          emptyMessage: 'No upcoming bookings.',
          onOpen: _openBooking,
          onCancel: _cancelBooking,
        ),
        _BookingList(
          bookings: _past,
          emptyMessage: 'No past bookings.',
          onOpen: _openBooking,
          onCancel: null,
        ),
        _HotelBookingList(
          bookings: _hotelBookings,
          loading: _hotelLoading,
          error: _hotelError,
          onRetry: _loadHotels,
          onOpen: _openHotelBooking,
          onCancel: _cancelHotelBooking,
        ),
      ],
    );
  }
}

class _BookingList extends StatelessWidget {
  const _BookingList({
    required this.bookings,
    required this.emptyMessage,
    required this.onOpen,
    required this.onCancel,
  });

  final List<Booking> bookings;
  final String emptyMessage;
  final ValueChanged<Booking> onOpen;
  final ValueChanged<Booking>? onCancel;

  @override
  Widget build(BuildContext context) {
    if (bookings.isEmpty) {
      return EmptyView(
        title: 'Nothing here',
        message: emptyMessage,
        icon: Icons.calendar_today_outlined,
      );
    }
    return ListView.builder(
      padding: const EdgeInsets.all(SpgTokens.margin),
      itemCount: bookings.length,
      itemBuilder: (context, index) {
        final booking = bookings[index];
        return Padding(
          padding: const EdgeInsets.only(bottom: SpgTokens.gapMedium),
          child: InkWell(
            onTap: () => onOpen(booking),
            borderRadius: BorderRadius.circular(SpgTokens.cardRadius),
            child: Container(
              decoration: SpgTokens.cardDecoration,
              padding: const EdgeInsets.all(SpgTokens.margin),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Row(
                    children: [
                      Expanded(
                        child: Text(
                          booking.restaurantLabel,
                          style: SpgTokens.headingSmall,
                        ),
                      ),
                      const SizedBox(width: SpgTokens.gapSmall),
                      _TypeBadge(type: booking.bookingType),
                    ],
                  ),
                  const SizedBox(height: 4),
                  Text(
                    '${booking.dateLabel} · ${booking.timeLabel}',
                    style: SpgTokens.body,
                  ),
                  const SizedBox(height: 4),
                  Row(
                    children: [
                      Text(booking.partyLabel, style: SpgTokens.bodyMuted),
                      const SizedBox(width: SpgTokens.gapMedium),
                      Text(booking.statusLabel, style: SpgTokens.bodyMuted),
                      if (booking.isGroup &&
                          booking.approvalNeeded &&
                          booking.status == 'pending') ...[
                        const SizedBox(width: SpgTokens.gapMedium),
                        const Text(
                          'Needs restaurant approval',
                          style: TextStyle(
                            fontSize: 12,
                            color: SpgTokens.gold,
                          ),
                        ),
                      ],
                    ],
                  ),
                  if (onCancel != null && booking.isCancellable) ...[
                    const SizedBox(height: SpgTokens.gapSmall),
                    Align(
                      alignment: Alignment.centerRight,
                      child: TextButton(
                        onPressed: () => onCancel!(booking),
                        child: const Text(
                          'Cancel booking',
                          style: TextStyle(color: SpgTokens.error),
                        ),
                      ),
                    ),
                  ],
                  if (booking.status == 'completed') ...[
                    const SizedBox(height: SpgTokens.gapSmall),
                    Align(
                      alignment: Alignment.centerRight,
                      child: TextButton.icon(
                        onPressed: () => Navigator.of(context).pushNamed(
                          '/leave-review',
                          arguments: <String, String>{
                            'restaurantId': booking.restaurantId,
                            'restaurantName': booking.restaurantLabel,
                          },
                        ),
                        icon: const Icon(Icons.star_outline, size: 18),
                        label: const Text('Rate this visit'),
                      ),
                    ),
                  ],
                ],
              ),
            ),
          ),
        );
      },
    );
  }
}

class _HotelBookingList extends StatelessWidget {
  const _HotelBookingList({
    required this.bookings,
    required this.loading,
    required this.error,
    required this.onRetry,
    required this.onOpen,
    required this.onCancel,
  });

  final List<HotelBooking> bookings;
  final bool loading;
  final String? error;
  final VoidCallback onRetry;
  final ValueChanged<HotelBooking> onOpen;
  final ValueChanged<HotelBooking> onCancel;

  @override
  Widget build(BuildContext context) {
    if (loading) {
      return const LoadingSkeleton(rows: 4);
    }
    if (error != null) {
      return ErrorView(message: error!, onRetry: onRetry);
    }
    if (bookings.isEmpty) {
      return const EmptyView(
        title: 'No hotel bookings yet',
        message: 'No hotel bookings yet — find a hotel and book your '
            'first stay',
        icon: Icons.hotel_outlined,
      );
    }
    return ListView.builder(
      padding: const EdgeInsets.all(SpgTokens.margin),
      itemCount: bookings.length,
      itemBuilder: (context, index) {
        final booking = bookings[index];
        return Padding(
          padding: const EdgeInsets.only(bottom: SpgTokens.gapMedium),
          child: InkWell(
            onTap: () => onOpen(booking),
            borderRadius: BorderRadius.circular(SpgTokens.cardRadius),
            child: Container(
              decoration: SpgTokens.cardDecoration,
              padding: const EdgeInsets.all(SpgTokens.margin),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Row(
                    children: [
                      Expanded(
                        child: Text(
                          booking.hotelLabel,
                          style: SpgTokens.headingSmall,
                        ),
                      ),
                      const SizedBox(width: SpgTokens.gapSmall),
                      Container(
                        padding: const EdgeInsets.symmetric(
                          horizontal: 8,
                          vertical: 2,
                        ),
                        decoration: BoxDecoration(
                          color: SpgTokens.navy,
                          borderRadius: BorderRadius.circular(8),
                        ),
                        child: const Text(
                          'HOTEL',
                          style: TextStyle(
                            color: SpgTokens.surface,
                            fontSize: 12,
                            fontWeight: FontWeight.w700,
                          ),
                        ),
                      ),
                    ],
                  ),
                  const SizedBox(height: 4),
                  Text(booking.roomLabel, style: SpgTokens.body),
                  const SizedBox(height: 4),
                  Text(booking.stayLabel, style: SpgTokens.body),
                  const SizedBox(height: 4),
                  Row(
                    children: [
                      Text(booking.guestsLabel, style: SpgTokens.bodyMuted),
                      const SizedBox(width: SpgTokens.gapMedium),
                      Text(booking.totalLabel, style: SpgTokens.bodyMuted),
                      const SizedBox(width: SpgTokens.gapMedium),
                      Text(booking.statusLabel, style: SpgTokens.bodyMuted),
                    ],
                  ),
                  if (booking.isCancellable) ...[
                    const SizedBox(height: SpgTokens.gapSmall),
                    Align(
                      alignment: Alignment.centerRight,
                      child: TextButton(
                        onPressed: () => onCancel(booking),
                        child: const Text(
                          'Cancel booking',
                          style: TextStyle(color: SpgTokens.error),
                        ),
                      ),
                    ),
                  ],
                ],
              ),
            ),
          ),
        );
      },
    );
  }
}

class _TypeBadge extends StatelessWidget {
  const _TypeBadge({required this.type});

  final String type;

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 2),
      decoration: BoxDecoration(
        color: SpgTokens.navy,
        borderRadius: BorderRadius.circular(8),
      ),
      child: Text(
        type,
        style: const TextStyle(
          color: SpgTokens.surface,
          fontSize: 12,
          fontWeight: FontWeight.w700,
        ),
      ),
    );
  }
}
