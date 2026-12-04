import 'package:flutter/material.dart';

import '../design_tokens.dart';
import '../models/driver_guide_model.dart';
import '../services/api_service.dart';
import '../services/driver_api.dart';
import '../widgets/state_views.dart';
import 'driver_guide_detail_screen.dart';

/// Drivers & guides list — Phase 6, blueprint Section 19 item 10.
///
/// Two tabs — Drivers and Guides. Each card shows photo, name, rating,
/// languages (guides) or vehicle (drivers), areas, and trips completed.
/// A phone number is NEVER shown (blueprint Section 7 — contact goes
/// through the SPG pooled numbers). Tap a card to open the profile.
class DriverGuideListScreen extends StatefulWidget {
  const DriverGuideListScreen({super.key, this.api});

  /// Injected for widget tests; defaults to the real [ApiService].
  final DriverApi? api;

  @override
  State<DriverGuideListScreen> createState() => _DriverGuideListScreenState();
}

class _DriverGuideListScreenState extends State<DriverGuideListScreen> {
  DriverApi get _api => widget.api ?? ApiService.instance;

  List<DriverGuide> _drivers = <DriverGuide>[];
  List<DriverGuide> _guides = <DriverGuide>[];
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
      final drivers = await _api.getDrivers();
      final guides = await _api.getGuides();
      if (!mounted) return;
      setState(() {
        _drivers = drivers;
        _guides = guides;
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

  void _openProfile(DriverGuide person) {
    Navigator.of(context).push(
      MaterialPageRoute<void>(
        builder: (context) => DriverGuideDetailScreen(
          person: person,
          api: widget.api,
        ),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    return DefaultTabController(
      length: 2,
      child: Scaffold(
        appBar: AppBar(
          title: const Text('Drivers & guides'),
          bottom: const TabBar(
            tabs: <Widget>[
              Tab(text: 'Drivers'),
              Tab(text: 'Guides'),
            ],
          ),
        ),
        body: _loading
            ? const LoadingSkeleton(rows: 4)
            : _error != null
                ? ErrorView(message: _error!, onRetry: _load)
                : TabBarView(
                    children: [
                      _PersonList(
                        people: _drivers,
                        emptyMessage:
                            'No drivers available at that time — try another time',
                        onOpen: _openProfile,
                      ),
                      _PersonList(
                        people: _guides,
                        emptyMessage:
                            'No guides available at that time — try another time',
                        onOpen: _openProfile,
                      ),
                    ],
                  ),
      ),
    );
  }
}

class _PersonList extends StatelessWidget {
  const _PersonList({
    required this.people,
    required this.emptyMessage,
    required this.onOpen,
  });

  final List<DriverGuide> people;
  final String emptyMessage;
  final ValueChanged<DriverGuide> onOpen;

  @override
  Widget build(BuildContext context) {
    if (people.isEmpty) {
      return EmptyView(
        title: 'Nothing here',
        message: emptyMessage,
        icon: Icons.directions_car_outlined,
      );
    }
    return ListView.builder(
      padding: const EdgeInsets.all(SpgTokens.margin),
      itemCount: people.length,
      itemBuilder: (context, index) {
        final person = people[index];
        return Padding(
          padding: const EdgeInsets.only(bottom: SpgTokens.gapMedium),
          child: InkWell(
            onTap: () => onOpen(person),
            borderRadius: BorderRadius.circular(SpgTokens.cardRadius),
            child: Container(
              decoration: SpgTokens.cardDecoration,
              padding: const EdgeInsets.all(SpgTokens.margin),
              child: Row(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  _PhotoBadge(person: person),
                  const SizedBox(width: SpgTokens.gapMedium),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Row(
                          children: [
                            Expanded(
                              child: Text(
                                person.name,
                                style: SpgTokens.headingSmall,
                              ),
                            ),
                            if (person.idVerified) ...[
                              const SizedBox(width: 4),
                              const Icon(
                                Icons.verified_outlined,
                                size: 18,
                                color: SpgTokens.success,
                              ),
                            ],
                          ],
                        ),
                        const SizedBox(height: 4),
                        Text(
                          '★ ${person.ratingLabel} · ${person.tripsLabel}',
                          style: SpgTokens.body,
                        ),
                        const SizedBox(height: 4),
                        if (person.isDriver && person.vehicleLabel.isNotEmpty)
                          Text(person.vehicleLabel, style: SpgTokens.bodyMuted),
                        if (person.isGuide &&
                            person.languages.isNotEmpty)
                          Text(
                            'Speaks: ${person.languages.join(', ')}',
                            style: SpgTokens.bodyMuted,
                          ),
                        if (person.areas.isNotEmpty)
                          Text(
                            'Areas: ${person.areas.join(', ')}',
                            style: SpgTokens.bodyMuted,
                          ),
                        const SizedBox(height: 4),
                        Text(person.rateLabel, style: SpgTokens.body),
                      ],
                    ),
                  ),
                  const Icon(Icons.chevron_right, color: SpgTokens.muted),
                ],
              ),
            ),
          ),
        );
      },
    );
  }
}

/// Photo circle, or initials when the profile has no photo.
class _PhotoBadge extends StatelessWidget {
  const _PhotoBadge({required this.person});

  final DriverGuide person;

  @override
  Widget build(BuildContext context) {
    final initials = person.name.isEmpty
        ? '?'
        : person.name
              .split(' ')
              .where((part) => part.isNotEmpty)
              .take(2)
              .map((part) => part[0])
              .join()
              .toUpperCase();
    if (person.photoUrl != null && person.photoUrl!.isNotEmpty) {
      return ClipRRect(
        borderRadius: BorderRadius.circular(28),
        child: Image.network(
          person.photoUrl!,
          width: 56,
          height: 56,
          fit: BoxFit.cover,
          errorBuilder: (context, error, stackTrace) => Container(
            width: 56,
            height: 56,
            color: SpgTokens.navy,
            alignment: Alignment.center,
            child: Text(
              initials,
              style: const TextStyle(
                color: SpgTokens.surface,
                fontWeight: FontWeight.w700,
              ),
            ),
          ),
        ),
      );
    }
    return Container(
      width: 56,
      height: 56,
      decoration: const BoxDecoration(
        color: SpgTokens.navy,
        shape: BoxShape.circle,
      ),
      alignment: Alignment.center,
      child: Text(
        initials,
        style: const TextStyle(
          color: SpgTokens.surface,
          fontWeight: FontWeight.w700,
        ),
      ),
    );
  }
}
