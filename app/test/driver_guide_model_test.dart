import 'package:flutter_test/flutter_test.dart';
import 'package:spg_hospitality/models/driver_guide_model.dart';

void main() {
  group('parseCalendarDate', () {
    test('date-only string parses as UTC midnight, never shifts a day', () {
      final parsed = parseCalendarDate('2026-12-05')!;
      expect(parsed.isUtc, isTrue);
      expect(parsed.year, 2026);
      expect(parsed.month, 12);
      expect(parsed.day, 5);
    });

    test('calendarDateLabel formats a date-only string', () {
      expect(calendarDateLabel('2026-12-05'), 'Sat, 5 Dec 2026');
      expect(calendarDateLabel('not-a-date'), 'not-a-date');
    });
  });

  group('DriverGuide.fromJson', () {
    test('parses driver fields and ignores any phone in the payload', () {
      final driver = DriverGuide.fromJson(<String, dynamic>{
        'id': 'd-1',
        'type': 'driver',
        'name': 'Ravi Kumar',
        'phone': '9811000000',
        'rating': '4.8',
        'tripsCompleted': 42,
        'vehicleMake': 'Maruti',
        'vehicleModel': 'Swift Dzire',
        'vehicleNumber': 'DL1A 1234',
        'areas': <String>['Connaught Place'],
        'rate': 800,
        'idVerified': true,
        'backgroundCheck': 'yes',
        'upiId': 'ravi@okhdfc',
      });
      expect(driver.name, 'Ravi Kumar');
      expect(driver.rating, 4.8);
      expect(driver.tripsCompleted, 42);
      expect(driver.vehicleLabel, 'Maruti Swift Dzire (DL1A 1234)');
      expect(driver.ratingLabel, '4.8');
      expect(driver.tripsLabel, '42 trips completed');
      expect(driver.rateLabel, '₹800');
      expect(driver.upiId, 'ravi@okhdfc');
      // The model has no phone field at all: a payload phone is
      // dropped, never shown. Compile-time: there is no `phone`
      // getter to read.
      expect(driver.toJson().containsKey('phone'), isFalse);
    });

    test('parses guide fields: languages, areas, themes', () {
      final guide = DriverGuide.fromJson(<String, dynamic>{
        'id': 'g-1',
        'type': 'guide',
        'name': 'Meera Sharma',
        'rating': 4.9,
        'tripsCompleted': 87,
        'languages': <String>['English', 'Hindi'],
        'areas': <String>['Old Delhi'],
        'themes': <String>['Heritage walk'],
        'rate': 1500,
      });
      expect(guide.isGuide, isTrue);
      expect(guide.languages, <String>['English', 'Hindi']);
      expect(guide.themes, <String>['Heritage walk']);
      expect(guide.vehicleLabel, isEmpty);
    });

    test('insuranceExpired blocks only on a lapsed expiry date', () {
      const expired = DriverGuide(
        id: 'd-x',
        type: 'driver',
        name: 'Expired',
        insuranceExpiry: '2020-01-01',
      );
      expect(expired.insuranceExpired, isTrue);
      const valid = DriverGuide(
        id: 'd-y',
        type: 'driver',
        name: 'Valid',
        insuranceExpiry: '2030-01-01',
      );
      expect(valid.insuranceExpired, isFalse);
      const unknown = DriverGuide(
        id: 'd-z',
        type: 'driver',
        name: 'Unknown',
      );
      expect(unknown.insuranceExpired, isFalse);
    });
  });

  group('DriverGuideBooking', () {
    test('labels: date, time, route, price, status, payment note', () {
      const booking = DriverGuideBooking(
        id: 't-1',
        type: 'driver',
        date: '2026-12-05',
        timeSlot: '19:00',
        pickupPoint: 'Hotel lobby',
        dropPoint: 'Connaught Place',
        price: 800,
        status: 'en_route',
        driverName: 'Ravi Kumar',
      );
      expect(booking.dateLabel, 'Sat, 5 Dec 2026');
      expect(booking.timeLabel, '7:00 PM');
      expect(booking.routeLabel, 'Hotel lobby → Connaught Place');
      expect(booking.priceLabel, '₹800');
      expect(booking.statusLabel, 'En route');
      expect(booking.isLive, isTrue);
      expect(booking.isCancellable, isFalse);
      expect(booking.paymentNote, contains('directly to your driver'));
      expect(booking.paymentNote, contains('not on the restaurant bill'));
    });

    test('isUpcoming uses the calendar date, not local midnight', () {
      final future = DriverGuideBooking(
        id: 't-2',
        type: 'driver',
        date: '2030-01-01',
        status: 'pending',
      );
      expect(future.isUpcoming, isTrue);
      const past = DriverGuideBooking(
        id: 't-3',
        type: 'driver',
        date: '2020-01-01',
        status: 'completed',
      );
      expect(past.isUpcoming, isFalse);
      expect(past.isRateable, isTrue);
    });
  });

  group('LiveLocationPoint', () {
    test('parses lat/lng aliases and the consent flag', () {
      final point = LiveLocationPoint.fromJson(<String, dynamic>{
        'lat': 28.6129,
        'lng': 77.2295,
        'consent': true,
      });
      expect(point.hasPoint, isTrue);
      expect(point.sharingConsent, isTrue);
      expect(
        point.mapsUrl,
        'https://www.google.com/maps?q=28.6129,77.2295',
      );
    });
  });

  group('CommissionRow and RemittanceRow', () {
    test('status labels', () {
      const due = CommissionRow(id: 'c-1', status: 'due');
      expect(due.statusLabel, 'Due');
      const received = RemittanceRow(id: 'r-1', status: 'received');
      expect(received.statusLabel, 'Received by SPG');
      final remittance = RemittanceRow.fromJson(<String, dynamic>{
        'id': 'r-2',
        'bank_ref': 'UPI/123',
        'status': 'due',
      });
      expect(remittance.bankRef, 'UPI/123');
    });
  });
}
