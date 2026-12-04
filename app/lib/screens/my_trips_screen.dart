import 'package:flutter/material.dart';

import '../design_tokens.dart';
import '../models/driver_guide_model.dart';
import '../services/api_service.dart';
import '../services/driver_api.dart';
import '../widgets/state_views.dart';
import 'trip_detail_screen.dart';

/// My trips — Phase 6, blueprint Section 19 item 10.
///
/// The signed-in customer's driver/guide trips, split into Upcoming
/// and Past. Each card shows who, when, where, the price and the
/// trip status. Tap a trip to open it (live location, SOS, cancel,
/// rate after completion).
class MyTripsScreen extends StatefulWidget {
  const MyTripsScreen({super.key, this.api});

  /// Injected for widget tests; defaults to the real [ApiService].
  final DriverApi? api;

  @override
  State<MyTripsScreen> createState() => _MyTripsScreenState();
}

class _MyTripsScreenState extends State<MyTripsScreen> {
  DriverApi get _api => widget.api ?? ApiService.instance;

  List<DriverGuideBooking> _trips = <DriverGuideBooking>[];
  bool _loading = true;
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
      final trips = await _api.getMyTrips();
      if (!mounted) return;
      setState(() {
        _trips = trips;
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

  void _openTrip(DriverGuideBooking trip) {
    Navigator.of(context).push(
      MaterialPageRoute<void>(
        builder: (context) => TripDetailScreen(
          booking: trip,
          api: widget.api,
        ),
      ),
    ).then((_) => _load());
  }

  @override
  Widget build(BuildContext context) {
    final upcoming = _trips.where((trip) => trip.isUpcoming).toList();
    final past = _trips.where((trip) => !trip.isUpcoming).toList();
    return DefaultTabController(
      length: 2,
      child: Scaffold(
        appBar: AppBar(
          title: const Text('My trips'),
          bottom: const TabBar(
            tabs: <Widget>[
              Tab(text: 'Upcoming'),
              Tab(text: 'Past'),
            ],
          ),
        ),
        body: _loading
            ? const LoadingSkeleton(rows: 4)
            : _error != null
                ? ErrorView(message: _error!, onRetry: _load)
                : _trips.isEmpty
                    ? const EmptyView(
                        title: 'No trips yet',
                        message: 'No trips yet — book a driver or guide '
                            'for your guest',
                        icon: Icons.directions_car_outlined,
                      )
                    : TabBarView(
                        children: [
                          _TripList(
                            trips: upcoming,
                            emptyMessage: 'No upcoming trips.',
                            onOpen: _openTrip,
                          ),
                          _TripList(
                            trips: past,
                            emptyMessage: 'No past trips.',
                            onOpen: _openTrip,
                          ),
                        ],
                      ),
      ),
    );
  }
}

class _TripList extends StatelessWidget {
  const _TripList({
    required this.trips,
    required this.emptyMessage,
    required this.onOpen,
  });

  final List<DriverGuideBooking> trips;
  final String emptyMessage;
  final ValueChanged<DriverGuideBooking> onOpen;

  @override
  Widget build(BuildContext context) {
    if (trips.isEmpty) {
      return EmptyView(
        title: 'Nothing here',
        message: emptyMessage,
        icon: Icons.directions_car_outlined,
      );
    }
    return ListView.builder(
      padding: const EdgeInsets.all(SpgTokens.margin),
      itemCount: trips.length,
      itemBuilder: (context, index) {
        final trip = trips[index];
        return Padding(
          padding: const EdgeInsets.only(bottom: SpgTokens.gapMedium),
          child: InkWell(
            onTap: () => onOpen(trip),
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
                          trip.personName,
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
                        child: Text(
                          trip.type.toUpperCase(),
                          style: const TextStyle(
                            color: SpgTokens.surface,
                            fontSize: 12,
                            fontWeight: FontWeight.w700,
                          ),
                        ),
                      ),
                    ],
                  ),
                  const SizedBox(height: 4),
                  Text(
                    '${trip.dateLabel}${trip.timeLabel.isEmpty ? '' : ' · ${trip.timeLabel}'}',
                    style: SpgTokens.body,
                  ),
                  if (trip.routeLabel.isNotEmpty) ...[
                    const SizedBox(height: 4),
                    Text(trip.routeLabel, style: SpgTokens.bodyMuted),
                  ],
                  const SizedBox(height: 4),
                  Row(
                    children: [
                      Text(trip.priceLabel, style: SpgTokens.bodyMuted),
                      const SizedBox(width: SpgTokens.gapMedium),
                      Text(trip.statusLabel, style: SpgTokens.bodyMuted),
                    ],
                  ),
                ],
              ),
            ),
          ),
        );
      },
    );
  }
}
