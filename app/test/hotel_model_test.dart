import 'package:flutter_test/flutter_test.dart';
import 'package:spg_hospitality/models/hotel_model.dart';

void main() {
  group('Hotel.fromJson', () {
    test('parses the entity fields, incl. decimal lat/lng as strings',
        () {
      final hotel = Hotel.fromJson(<String, dynamic>{
        'id': 'h-1',
        'name': 'The Grand CP',
        'address': 'Connaught Place, New Delhi',
        'latitude': '28.6315000',
        'longitude': 77.2167,
        'starRating': 4,
        'checkInTime': '14:00',
        'checkOutTime': '11:00',
        'amenities': <String>['Wi-Fi', 'Pool'],
        'policies': <String>['ID required at check-in'],
        'photos': <String>['https://example.com/a.jpg'],
        'status': 'approved',
        'priceFrom': 3500,
      });
      expect(hotel.id, 'h-1');
      expect(hotel.latitude, 28.6315);
      expect(hotel.longitude, 77.2167);
      expect(hotel.starRating, 4.0);
      expect(hotel.starLabel, '4.0 ★');
      expect(hotel.priceLabel, '₹3500 / night');
      expect(hotel.amenitiesLabel, 'Wi-Fi · Pool');
      expect(hotel.checkInLabel, 'Check-in 2:00 PM');
      expect(hotel.checkOutLabel, 'Check-out 11:00 AM');
    });

    test('accepts amenities as objects with a name key', () {
      final hotel = Hotel.fromJson(<String, dynamic>{
        'id': 'h-1',
        'name': 'X',
        'address': 'Y',
        'amenities': <Map<String, dynamic>>[
          <String, dynamic>{'name': 'Gym'},
          <String, dynamic>{'name': 'Parking'},
        ],
        'status': 'approved',
      });
      expect(hotel.amenities, <String>['Gym', 'Parking']);
    });

    test('accepts photos as objects with a url key', () {
      final hotel = Hotel.fromJson(<String, dynamic>{
        'id': 'h-1',
        'name': 'X',
        'address': 'Y',
        'photos': <Map<String, dynamic>>[
          <String, dynamic>{'url': 'https://example.com/a.jpg'},
        ],
        'status': 'approved',
      });
      expect(hotel.photos, <String>['https://example.com/a.jpg']);
    });

    test('pulls the cancellation policy out of a policies object', () {
      final hotel = Hotel.fromJson(<String, dynamic>{
        'id': 'h-1',
        'name': 'X',
        'address': 'Y',
        'policies': <String, dynamic>{
          'cancellationPolicy': 'Free until 2 days before check-in.',
          'pets': 'Not allowed',
          'smoking': 'Not allowed',
        },
        'status': 'approved',
      });
      expect(
        hotel.cancellationPolicy,
        'Free until 2 days before check-in.',
      );
      expect(hotel.policies, contains('pets: Not allowed'));
      expect(hotel.policies, isNot(contains('cancellationPolicy: Free')));
    });

    test('never invents a price or a cancellation policy', () {
      final hotel = Hotel.fromJson(<String, dynamic>{
        'id': 'h-1',
        'name': 'X',
        'address': 'Y',
        'status': 'approved',
      });
      expect(hotel.priceFrom, isNull);
      expect(hotel.priceLabel, 'Price to be confirmed');
      expect(hotel.cancellationPolicy, isNull);
      expect(hotel.starLabel, 'Not rated yet');
    });
  });

  group('Room', () {
    test('detail label joins size, bed and max guests', () {
      const room = Room(
        id: 'r-1',
        hotelId: 'h-1',
        roomType: 'Deluxe Room',
        sizeSqft: 320,
        bedType: 'King',
        maxGuests: 2,
        pricePerNight: 3500,
      );
      expect(room.detailLabel, '320 sq ft · King · 2 guests max');
      expect(room.priceLabel, '₹3500 / night');
      expect(room.guestsLabel, '2 guests max');
    });
  });

  group('HotelDetail', () {
    test('minRoomsFree is the fewest free across the stay', () {
      final detail = HotelDetail(
        hotel: const Hotel(id: 'h-1', name: 'X', address: 'Y', status: 'approved'),
        rooms: const <Room>[
          Room(
            id: 'r-1',
            hotelId: 'h-1',
            roomType: 'Deluxe',
            maxGuests: 2,
            pricePerNight: 1000,
          ),
        ],
        availability: const <RoomAvailability>[
          RoomAvailability(
            id: 'a1',
            roomId: 'r-1',
            date: '2026-12-10',
            roomsFree: 3,
          ),
          RoomAvailability(
            id: 'a2',
            roomId: 'r-1',
            date: '2026-12-11',
            roomsFree: 1,
            priceForDate: 1200,
          ),
        ],
      );
      expect(
        detail.minRoomsFree(
          'r-1',
          DateTime(2026, 12, 10),
          DateTime(2026, 12, 12),
        ),
        1,
      );
      expect(detail.priceOn('r-1', '2026-12-11'), 1200);
      expect(detail.priceOn('r-1', '2026-12-10'), 1000);
      // No row for this date: unknown, not zero.
      expect(detail.roomsFreeOn('r-1', '2026-12-12'), isNull);
      expect(
        detail.minRoomsFree(
          'r-1',
          DateTime(2026, 12, 10),
          DateTime(2026, 12, 13),
        ),
        isNull,
      );
    });
  });

  group('HotelPriceQuote', () {
    test('parses the quote fields', () {
      final quote = HotelPriceQuote.fromJson(<String, dynamic>{
        'nights': 2,
        'ratePerNight': 3500,
        'rooms': 1,
        'roomTotal': 7000,
        'taxes': 840,
        'totalPrice': 7840,
      });
      expect(quote.nights, 2);
      expect(quote.rateLabel, '₹3500 × 2 nights');
      expect(quote.totalPrice, 7840);
    });
  });

  group('HotelBooking', () {
    test('labels, nights and upcoming split', () {
      final now = DateTime.now();
      String key(DateTime date) {
        final month = date.month.toString().padLeft(2, '0');
        final day = date.day.toString().padLeft(2, '0');
        return '${date.year}-$month-$day';
      }

      final upcoming = HotelBooking(
        id: 'hb-1',
        hotelId: 'h-1',
        hotelName: 'The Grand CP',
        roomId: 'r-1',
        roomTypeLabel: 'Deluxe Room',
        checkIn: key(now.add(const Duration(days: 3))),
        checkOut: key(now.add(const Duration(days: 5))),
        guests: 2,
        rooms: 1,
        totalPrice: 7840,
        status: 'confirmed',
      );
      expect(upcoming.nights, 2);
      expect(upcoming.isUpcoming, isTrue);
      expect(upcoming.isCancellable, isTrue);
      expect(upcoming.guestsLabel, '2 guests · 1 room');
      expect(upcoming.totalLabel, '₹7840');
      expect(upcoming.statusLabel, 'Confirmed');

      final cancelled = HotelBooking(
        id: 'hb-2',
        hotelId: 'h-1',
        roomId: 'r-1',
        checkIn: key(now.add(const Duration(days: 3))),
        checkOut: key(now.add(const Duration(days: 5))),
        guests: 2,
        rooms: 1,
        totalPrice: 7840,
        status: 'cancelled',
      );
      expect(cancelled.isUpcoming, isFalse);
      expect(cancelled.isCancellable, isFalse);
      expect(cancelled.hotelLabel, 'Hotel');
      expect(cancelled.roomLabel, 'Room');
    });
  });
}
