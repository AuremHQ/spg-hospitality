import 'package:flutter/material.dart';

import '../design_tokens.dart';
import '../models/hotel_model.dart';
import '../services/api_service.dart';
import '../services/hotel_api.dart';
import '../widgets/state_views.dart';
import 'hotel_booking_confirmed_screen.dart';

/// Hotel booking summary — Phase 5, blueprint Section 19.11.
///
/// Shows the stay (hotel, room, dates, nights, guests, rooms), the
/// price from the backend (nights × rate + taxes = total) and the
/// hotel's cancellation policy, clearly, before the customer confirms.
/// "Confirm booking" creates the booking and opens the confirmation
/// with the booking ID.
///
/// The price always comes from GET .../price — the app never applies
/// a tax rate of its own, because no tax rate is published in the
/// blueprint. If the quote cannot be loaded, the screen shows an
/// error with Retry instead of a guessed total.
class HotelBookingScreen extends StatefulWidget {
  const HotelBookingScreen({
    super.key,
    required this.hotel,
    required this.room,
    required this.checkIn,
    required this.checkOut,
    required this.guests,
    this.api,
  });

  final Hotel hotel;
  final Room room;

  /// "yyyy-MM-dd".
  final String checkIn;

  /// "yyyy-MM-dd".
  final String checkOut;
  final int guests;

  /// Injected for widget tests; defaults to the real [ApiService].
  final HotelApi? api;

  @override
  State<HotelBookingScreen> createState() => _HotelBookingScreenState();
}

class _HotelBookingScreenState extends State<HotelBookingScreen> {
  HotelApi get _api => widget.api ?? ApiService.instance;

  int _rooms = 1;
  HotelPriceQuote? _quote;
  bool _loadingQuote = true;
  String? _quoteError;
  bool _submitting = false;
  String? _error;

  int get _nights {
    final inDate = DateTime.tryParse(widget.checkIn);
    final outDate = DateTime.tryParse(widget.checkOut);
    if (inDate == null || outDate == null) return 0;
    final nights = outDate.difference(inDate).inDays;
    return nights < 1 ? 1 : nights;
  }

  @override
  void initState() {
    super.initState();
    _loadQuote();
  }

  Future<void> _loadQuote() async {
    setState(() {
      _loadingQuote = true;
      _quoteError = null;
    });
    try {
      final quote = await _api.getRoomPrice(
        hotelId: widget.hotel.id,
        roomId: widget.room.id,
        checkIn: widget.checkIn,
        checkOut: widget.checkOut,
        rooms: _rooms,
      );
      if (!mounted) return;
      setState(() {
        _quote = quote;
        _loadingQuote = false;
      });
    } on ApiException catch (e) {
      if (!mounted) return;
      setState(() {
        _loadingQuote = false;
        _quoteError = e.message;
      });
    } on Object {
      if (!mounted) return;
      setState(() {
        _loadingQuote = false;
        _quoteError = 'No connection. Check your internet and try again.';
      });
    }
  }

  Future<void> _confirmBooking() async {
    setState(() {
      _submitting = true;
      _error = null;
    });
    try {
      final booking = await _api.createHotelBooking(
        CreateHotelBookingRequest(
          hotelId: widget.hotel.id,
          roomId: widget.room.id,
          checkIn: widget.checkIn,
          checkOut: widget.checkOut,
          guests: widget.guests,
          rooms: _rooms,
        ),
      );
      if (!mounted) return;
      await Navigator.of(context).pushReplacement(
        MaterialPageRoute<void>(
          builder: (context) => HotelBookingConfirmedScreen(
            booking: booking,
            hotel: widget.hotel,
            room: widget.room,
            api: widget.api,
          ),
        ),
      );
    } on ApiException catch (e) {
      if (!mounted) return;
      setState(() {
        _submitting = false;
        _error = e.message;
      });
    } on Object {
      if (!mounted) return;
      setState(() {
        _submitting = false;
        _error = 'No connection. Check your internet and try again.';
      });
    }
  }

  String get _cancellationPolicy =>
      widget.hotel.cancellationPolicy ??
      'The hotel confirms its cancellation policy on your booking — '
          'ask the hotel before you cancel.';

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('Booking summary')),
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
                  _SummaryRow(label: 'Hotel', value: widget.hotel.name),
                  _SummaryRow(label: 'Room', value: widget.room.roomType),
                  _SummaryRow(
                    label: 'Check-in',
                    value: HotelBooking.dateLabel(widget.checkIn),
                  ),
                  _SummaryRow(
                    label: 'Check-out',
                    value: HotelBooking.dateLabel(widget.checkOut),
                  ),
                  _SummaryRow(
                    label: 'Stay',
                    value: '$_nights ${_nights == 1 ? 'night' : 'nights'}',
                  ),
                  _SummaryRow(
                    label: 'Guests',
                    value:
                        '${widget.guests} ${widget.guests == 1 ? 'guest' : 'guests'}',
                  ),
                ],
              ),
            ),
            const SizedBox(height: SpgTokens.gapMedium),
            Row(
              children: [
                const Expanded(child: Text('Rooms', style: SpgTokens.body)),
                IconButton(
                  key: const Key('rooms-decrease'),
                  onPressed: _rooms > 1
                      ? () {
                          setState(() => _rooms -= 1);
                          _loadQuote();
                        }
                      : null,
                  icon: const Icon(Icons.remove_circle_outline),
                  tooltip: 'Fewer rooms',
                ),
                Text('$_rooms', style: SpgTokens.headingSmall),
                IconButton(
                  key: const Key('rooms-increase'),
                  onPressed: () {
                    setState(() => _rooms += 1);
                    _loadQuote();
                  },
                  icon: const Icon(Icons.add_circle_outline),
                  tooltip: 'More rooms',
                ),
              ],
            ),
            const SizedBox(height: SpgTokens.gapMedium),
            if (_loadingQuote)
              const LoadingSkeleton(rows: 2)
            else if (_quoteError != null)
              ErrorView(message: _quoteError!, onRetry: _loadQuote)
            else if (_quote != null)
              Container(
                decoration: SpgTokens.cardDecoration,
                padding: const EdgeInsets.all(SpgTokens.margin),
                child: Column(
                  children: [
                    _SummaryRow(
                      label: 'Room rate',
                      value: _quote!.rateLabel,
                    ),
                    _SummaryRow(
                      label: 'Room total',
                      value: '₹${_quote!.roomTotal}',
                    ),
                    _SummaryRow(
                      label: 'Taxes',
                      value: '₹${_quote!.taxes}',
                    ),
                    const Divider(),
                    _SummaryRow(
                      label: 'Total',
                      value: '₹${_quote!.totalPrice}',
                    ),
                  ],
                ),
              ),
            const SizedBox(height: SpgTokens.gapMedium),
            Container(
              decoration: SpgTokens.cardDecoration,
              padding: const EdgeInsets.all(SpgTokens.margin),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  const Text(
                    'Cancellation policy',
                    style: SpgTokens.headingSmall,
                  ),
                  const SizedBox(height: 4),
                  Text(_cancellationPolicy, style: SpgTokens.body),
                ],
              ),
            ),
            const SizedBox(height: SpgTokens.gapMedium),
            const Text(
              'You pay the hotel directly — scan the hotel\'s QR at '
              'check-in or check-out. The app never holds your money.',
              style: SpgTokens.bodyMuted,
            ),
            if (_error != null) ...[
              const SizedBox(height: SpgTokens.gapMedium),
              Text(
                _error!,
                style: const TextStyle(color: SpgTokens.error, fontSize: 14),
              ),
            ],
            const SizedBox(height: SpgTokens.gapLarge),
            // No quote, no confirm button: when the price cannot be
            // loaded there is nothing to confirm, and a disabled
            // "Confirm booking — ₹" with no amount would be wrong.
            if (_quote != null)
              ElevatedButton(
                onPressed: (_loadingQuote || _submitting)
                    ? null
                    : _confirmBooking,
                child: Text(
                  _submitting
                      ? 'Booking…'
                      : 'Confirm booking — ₹${_quote!.totalPrice}',
                ),
              ),
          ],
        ),
      ),
    );
  }
}

class _SummaryRow extends StatelessWidget {
  const _SummaryRow({required this.label, required this.value});

  final String label;
  final String value;

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.symmetric(vertical: 6),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          SizedBox(
            width: 140,
            child: Text(label, style: SpgTokens.bodyMuted),
          ),
          Expanded(
            child: Text(
              value,
              style: SpgTokens.body.copyWith(fontWeight: FontWeight.w600),
            ),
          ),
        ],
      ),
    );
  }
}
