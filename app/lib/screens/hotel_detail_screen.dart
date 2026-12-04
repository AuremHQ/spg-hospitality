import 'package:flutter/material.dart';

import '../design_tokens.dart';
import '../models/hotel_model.dart';
import '../services/api_service.dart';
import '../services/hotel_api.dart';
import '../widgets/state_views.dart';
import 'hotel_booking_screen.dart';

/// Hotel page — Phase 5, blueprint Section 19.11.
///
/// Loads GET /hotels/:id (hotel, rooms, availability). Each room shows
/// its type, size, bed, max guests, price per night and how many rooms
/// of that type are free on the searched dates. Tapping a room shows
/// its availability calendar for the stay; "Book this room" opens the
/// booking summary.
///
/// A room that cannot fit the guests, or has no rooms free on any
/// stay date, cannot be picked — the button is disabled and says why.
class HotelDetailScreen extends StatefulWidget {
  const HotelDetailScreen({
    super.key,
    required this.hotelId,
    required this.checkIn,
    required this.checkOut,
    required this.guests,
    this.api,
    this.initial,
  });

  final String hotelId;

  /// "yyyy-MM-dd".
  final String checkIn;

  /// "yyyy-MM-dd".
  final String checkOut;
  final int guests;

  /// Injected for widget tests; defaults to the real [ApiService].
  final HotelApi? api;

  /// List item from the hotel list, used for the title while loading.
  final Hotel? initial;

  @override
  State<HotelDetailScreen> createState() => _HotelDetailScreenState();
}

class _HotelDetailScreenState extends State<HotelDetailScreen> {
  HotelApi get _api => widget.api ?? ApiService.instance;

  HotelDetail? _detail;
  bool _loading = true;
  String? _error;
  String? _selectedRoomId;

  DateTime get _checkInDate =>
      DateTime.tryParse(widget.checkIn) ?? DateTime.now();

  DateTime get _checkOutDate =>
      DateTime.tryParse(widget.checkOut) ??
      DateTime.now().add(const Duration(days: 1));

  int get _nights {
    final nights = _checkOutDate.difference(_checkInDate).inDays;
    return nights < 1 ? 1 : nights;
  }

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
      final detail = await _api.getHotel(
        widget.hotelId,
        checkIn: widget.checkIn,
        checkOut: widget.checkOut,
      );
      if (!mounted) return;
      setState(() {
        _detail = detail;
        _loading = false;
        _error = null;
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

  /// Stay dates: check-in inclusive, check-out exclusive.
  List<DateTime> get _stayDates {
    final dates = <DateTime>[];
    var day = DateTime(
      _checkInDate.year,
      _checkInDate.month,
      _checkInDate.day,
    );
    final last = DateTime(
      _checkOutDate.year,
      _checkOutDate.month,
      _checkOutDate.day,
    );
    while (day.isBefore(last)) {
      dates.add(day);
      day = day.add(const Duration(days: 1));
    }
    return dates;
  }

  void _bookRoom(Room room) {
    Navigator.of(context).push(
      MaterialPageRoute<void>(
        builder: (context) => HotelBookingScreen(
          hotel: _detail!.hotel,
          room: room,
          checkIn: widget.checkIn,
          checkOut: widget.checkOut,
          guests: widget.guests,
          api: widget.api,
        ),
      ),
    );
  }

  /// Final-local lookup (kept `final` so the null check promotes
  /// inside the Builder / button closures below).
  static Room? _findRoom(List<Room> rooms, String? id) {
    if (id == null) return null;
    for (final room in rooms) {
      if (room.id == id) return room;
    }
    return null;
  }

  @override
  Widget build(BuildContext context) {
    final title = _detail?.hotel.name ?? widget.initial?.name ?? '';
    return Scaffold(
      appBar: AppBar(title: Text(title)),
      body: _buildBody(),
    );
  }

  Widget _buildBody() {
    if (_loading) {
      return const LoadingSkeleton(rows: 3);
    }
    if (_error != null) {
      return ErrorView(message: _error!, onRetry: _load);
    }
    final detail = _detail;
    if (detail == null) {
      return const EmptyView(
        title: 'Hotel not found',
        message: 'This hotel may have been removed.',
        icon: Icons.hotel_outlined,
      );
    }
    final hotel = detail.hotel;
    final Room? selectedRoom = _findRoom(detail.rooms, _selectedRoomId);
    return SingleChildScrollView(
      padding: const EdgeInsets.all(SpgTokens.margin),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          _InfoCard(hotel: hotel),
          const SizedBox(height: SpgTokens.gapMedium),
          Container(
            decoration: SpgTokens.cardDecoration,
            padding: const EdgeInsets.all(SpgTokens.margin),
            child: Text(
              '${HotelBooking.dateLabel(widget.checkIn)} → '
              '${HotelBooking.dateLabel(widget.checkOut)} · '
              '$_nights ${_nights == 1 ? 'night' : 'nights'} · '
              '${widget.guests} '
              '${widget.guests == 1 ? 'guest' : 'guests'}',
              style: SpgTokens.body,
            ),
          ),
          const SizedBox(height: SpgTokens.gapMedium),
          const Text('Rooms', style: SpgTokens.headingMedium),
          const SizedBox(height: SpgTokens.gapSmall),
          if (detail.rooms.isEmpty)
            const EmptyView(
              title: 'No rooms available on those dates',
              message: 'This hotel has no rooms listed for your stay.',
              icon: Icons.bed_outlined,
            )
          else
            for (final room in detail.rooms)
              _RoomCard(
                room: room,
                detail: detail,
                checkIn: _checkInDate,
                checkOut: _checkOutDate,
                guests: widget.guests,
                selected: _selectedRoomId == room.id,
                onTap: () => setState(() {
                  _selectedRoomId =
                      _selectedRoomId == room.id ? null : room.id;
                }),
              ),
          if (selectedRoom != null) ...[
            const SizedBox(height: SpgTokens.gapMedium),
            _AvailabilityCalendar(
              room: selectedRoom,
              detail: detail,
              stayDates: _stayDates,
            ),
            const SizedBox(height: SpgTokens.gapMedium),
            Builder(
              builder: (context) {
                final minFree = detail.minRoomsFree(
                  selectedRoom.id,
                  _checkInDate,
                  _checkOutDate,
                );
                final tooSmall = selectedRoom.maxGuests < widget.guests;
                final soldOut = minFree != null && minFree <= 0;
                if (tooSmall) {
                  return const Text(
                    'This room fits fewer guests than your party — '
                    'pick a bigger room.',
                    style: TextStyle(color: SpgTokens.error, fontSize: 14),
                  );
                }
                if (soldOut) {
                  return const Text(
                    'No rooms of this type are free on those dates — '
                    'pick another room or other dates.',
                    style: TextStyle(color: SpgTokens.error, fontSize: 14),
                  );
                }
                return ElevatedButton(
                  onPressed: () => _bookRoom(selectedRoom),
                  child:
                      Text('Book this room — ${selectedRoom.priceLabel}'),
                );
              },
            ),
          ],
          const SizedBox(height: SpgTokens.gapLarge),
        ],
      ),
    );
  }
}

class _InfoCard extends StatelessWidget {
  const _InfoCard({required this.hotel});

  final Hotel hotel;

  @override
  Widget build(BuildContext context) {
    return Container(
      decoration: SpgTokens.cardDecoration,
      padding: const EdgeInsets.all(SpgTokens.margin),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          if (hotel.photos.isNotEmpty)
            Padding(
              padding: const EdgeInsets.only(bottom: SpgTokens.gapSmall),
              child: SizedBox(
                height: 160,
                child: ListView.builder(
                  scrollDirection: Axis.horizontal,
                  itemCount: hotel.photos.length,
                  itemBuilder: (context, index) {
                    return Padding(
                      padding: const EdgeInsets.only(
                        right: SpgTokens.gapSmall,
                      ),
                      child: ClipRRect(
                        borderRadius:
                            BorderRadius.circular(SpgTokens.cardRadius),
                        child: Image.network(
                          hotel.photos[index],
                          width: 220,
                          height: 160,
                          fit: BoxFit.cover,
                          errorBuilder: (context, error, stackTrace) {
                            return Container(
                              width: 220,
                              height: 160,
                              color: const Color(0xFFF0EDE4),
                              child: const Icon(
                                Icons.broken_image_outlined,
                                color: SpgTokens.muted,
                              ),
                            );
                          },
                        ),
                      ),
                    );
                  },
                ),
              ),
            ),
          Row(
            children: [
              Expanded(
                child: Text(hotel.name, style: SpgTokens.headingMedium),
              ),
              const SizedBox(width: SpgTokens.gapSmall),
              const Icon(Icons.star, size: 16, color: SpgTokens.gold),
              const SizedBox(width: 4),
              Text(hotel.starLabel, style: SpgTokens.body),
            ],
          ),
          const SizedBox(height: 4),
          Text(hotel.address, style: SpgTokens.bodyMuted),
          const SizedBox(height: SpgTokens.gapSmall),
          Text('${hotel.checkInLabel} · ${hotel.checkOutLabel}',
              style: SpgTokens.body),
          if (hotel.amenities.isNotEmpty) ...[
            const SizedBox(height: SpgTokens.gapSmall),
            Text(hotel.amenitiesLabel, style: SpgTokens.bodyMuted),
          ],
          if (hotel.policies.isNotEmpty) ...[
            const SizedBox(height: SpgTokens.gapSmall),
            for (final policy in hotel.policies)
              Text('• $policy', style: SpgTokens.bodyMuted),
          ],
        ],
      ),
    );
  }
}

class _RoomCard extends StatelessWidget {
  const _RoomCard({
    required this.room,
    required this.detail,
    required this.checkIn,
    required this.checkOut,
    required this.guests,
    required this.selected,
    required this.onTap,
  });

  final Room room;
  final HotelDetail detail;
  final DateTime checkIn;
  final DateTime checkOut;
  final int guests;
  final bool selected;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final minFree = detail.minRoomsFree(room.id, checkIn, checkOut);
    final tooSmall = room.maxGuests < guests;
    final soldOut = minFree != null && minFree <= 0;
    final availabilityLabel = minFree == null
        ? 'Availability to be confirmed'
        : soldOut
            ? 'No rooms free on those dates'
            : '$minFree ${minFree == 1 ? 'room' : 'rooms'} free on your dates';
    return Padding(
      padding: const EdgeInsets.only(bottom: SpgTokens.gapSmall),
      child: InkWell(
        onTap: onTap,
        borderRadius: BorderRadius.circular(SpgTokens.cardRadius),
        child: Container(
          decoration: SpgTokens.cardDecoration.copyWith(
            border: Border.all(
              color: selected ? SpgTokens.navy : const Color(0xFFE8E2D5),
              width: selected ? 2 : 1,
            ),
          ),
          padding: const EdgeInsets.all(SpgTokens.margin),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Row(
                children: [
                  Expanded(
                    child: Text(room.roomType, style: SpgTokens.headingSmall),
                  ),
                  Text(room.priceLabel, style: SpgTokens.body),
                ],
              ),
              const SizedBox(height: 4),
              Text(room.detailLabel, style: SpgTokens.bodyMuted),
              const SizedBox(height: 4),
              Text(
                availabilityLabel,
                style: TextStyle(
                  color: soldOut ? SpgTokens.error : SpgTokens.body.color,
                  fontSize: 14,
                ),
              ),
              if (tooSmall) ...[
                const SizedBox(height: 4),
                Text(
                  'Fits up to ${room.maxGuests} '
                  '${room.maxGuests == 1 ? 'guest' : 'guests'} — too '
                  'small for your party of $guests.',
                  style: const TextStyle(
                    color: SpgTokens.error,
                    fontSize: 14,
                  ),
                ),
              ],
              if (selected)
                const Padding(
                  padding: EdgeInsets.only(top: SpgTokens.gapSmall),
                  child: Row(
                    children: [
                      Icon(Icons.check_circle, color: SpgTokens.navy),
                      SizedBox(width: SpgTokens.gapSmall),
                      Text('Selected', style: SpgTokens.body),
                    ],
                  ),
                ),
            ],
          ),
        ),
      ),
    );
  }
}

/// Availability calendar for one room over the stay dates: each date
/// shows how many rooms of that type are free. A date with no row from
/// the backend is shown as unknown, never guessed.
class _AvailabilityCalendar extends StatelessWidget {
  const _AvailabilityCalendar({
    required this.room,
    required this.detail,
    required this.stayDates,
  });

  final Room room;
  final HotelDetail detail;
  final List<DateTime> stayDates;

  static String _dateKey(DateTime date) {
    final month = date.month.toString().padLeft(2, '0');
    final day = date.day.toString().padLeft(2, '0');
    return '${date.year}-$month-$day';
  }

  @override
  Widget build(BuildContext context) {
    const months = <String>[
      'Jan',
      'Feb',
      'Mar',
      'Apr',
      'May',
      'Jun',
      'Jul',
      'Aug',
      'Sep',
      'Oct',
      'Nov',
      'Dec',
    ];
    return Container(
      decoration: SpgTokens.cardDecoration,
      padding: const EdgeInsets.all(SpgTokens.margin),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(
            'Availability — ${room.roomType}',
            style: SpgTokens.headingSmall,
          ),
          const SizedBox(height: SpgTokens.gapSmall),
          Wrap(
            spacing: SpgTokens.gapSmall,
            runSpacing: SpgTokens.gapSmall,
            children: [
              for (final date in stayDates)
                Builder(
                  builder: (context) {
                    final free = detail.roomsFreeOn(
                      room.id,
                      _dateKey(date),
                    );
                    final price = detail.priceOn(room.id, _dateKey(date));
                    final label = free == null
                        ? '—'
                        : free == 0
                            ? 'Full'
                            : '$free free';
                    return Container(
                      padding: const EdgeInsets.symmetric(
                        horizontal: 10,
                        vertical: 6,
                      ),
                      decoration: BoxDecoration(
                        color: free == null
                            ? const Color(0xFFF0EDE4)
                            : free == 0
                                ? const Color(0xFFFBEAEA)
                                : const Color(0xFFE6F4EC),
                        borderRadius: BorderRadius.circular(8),
                      ),
                      child: Column(
                        children: [
                          Text(
                            '${date.day} ${months[date.month - 1]}',
                            style: const TextStyle(
                              fontWeight: FontWeight.w600,
                              fontSize: 13,
                            ),
                          ),
                          Text(label, style: const TextStyle(fontSize: 12)),
                          if (price != null)
                            Text(
                              '₹$price',
                              style: const TextStyle(fontSize: 12),
                            ),
                        ],
                      ),
                    );
                  },
                ),
            ],
          ),
        ],
      ),
    );
  }
}
