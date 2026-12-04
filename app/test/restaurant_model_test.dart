import 'package:flutter_test/flutter_test.dart';
import 'package:spg_hospitality/models/menu_model.dart';
import 'package:spg_hospitality/models/restaurant_model.dart';

void main() {
  group('Restaurant.fromJson', () {
    test('parses the list shape from the API contract', () {
      final restaurant = Restaurant.fromJson(<String, dynamic>{
        'id': 'r-1',
        'name': 'Moets Since 1965',
        'address': 'Moets, Connaught Place, New Delhi',
        'cuisine': 'North Indian, Mughlai, Kebab, Seafood',
        'priceForTwo': 2000,
        'rating': '4.3',
        'photos': <String>[],
        'status': 'approved',
        'latitude': null,
        'longitude': null,
        'servesVeg': true,
        'servesAlcohol': true,
        'hasActiveOffer': true,
        'isOpenNow': true,
        'distanceKm': null,
      });

      expect(restaurant.id, 'r-1');
      expect(restaurant.name, 'Moets Since 1965');
      expect(
        restaurant.cuisines,
        <String>['North Indian', 'Mughlai', 'Kebab', 'Seafood'],
      );
      expect(restaurant.cuisineLabel, 'North Indian, Mughlai, Kebab, Seafood');
      expect(restaurant.priceForTwo, 2000);
      expect(restaurant.priceLabel, '₹2000 for two');
      expect(restaurant.rating, 4.3);
      expect(restaurant.ratingLabel, '4.3');
      // Seeded restaurants have no location yet.
      expect(restaurant.latitude, isNull);
      expect(restaurant.longitude, isNull);
      expect(restaurant.distanceKm, isNull);
      expect(restaurant.distanceLabel, isNull);
      expect(restaurant.servesVeg, isTrue);
      expect(restaurant.hasActiveOffer, isTrue);
      expect(restaurant.isOpenNow, isTrue);
    });

    test('accepts cuisine as a list too', () {
      final restaurant = Restaurant.fromJson(<String, dynamic>{
        'id': 'r-2',
        'name': 'Dramz Delhi',
        'address': 'Mehrauli, New Delhi',
        'cuisine': <String>['Continental', 'Italian'],
        'status': 'approved',
      });
      expect(restaurant.cuisines, <String>['Continental', 'Italian']);
    });

    test('null servesVeg stays null (unknown, not "no")', () {
      final restaurant = Restaurant.fromJson(<String, dynamic>{
        'id': 'r-3',
        'name': 'Dramz Delhi',
        'address': 'Mehrauli, New Delhi',
        'cuisine': 'Continental',
        'status': 'approved',
        'servesVeg': null,
        'servesAlcohol': true,
      });
      expect(restaurant.servesVeg, isNull);
      expect(restaurant.servesAlcohol, isTrue);
    });

    test('null price and rating render as "to be confirmed"', () {
      final restaurant = Restaurant.fromJson(<String, dynamic>{
        'id': 'r-4',
        'name': 'Unnamed',
        'address': '',
        'cuisine': '',
        'status': 'approved',
      });
      expect(restaurant.priceLabel, 'Price to be confirmed');
      expect(restaurant.ratingLabel, 'No rating yet');
      expect(restaurant.cuisineLabel, 'Cuisine to be confirmed');
    });

    test('distance label formats metres and kilometres', () {
      final near = Restaurant.fromJson(<String, dynamic>{
        'id': 'r-5',
        'name': 'Near',
        'address': '',
        'cuisine': '',
        'status': 'approved',
        'distanceKm': 0.4,
      });
      expect(near.distanceLabel, '400 m away');
      final far = Restaurant.fromJson(<String, dynamic>{
        'id': 'r-6',
        'name': 'Far',
        'address': '',
        'cuisine': '',
        'status': 'approved',
        'distanceKm': 1.25,
      });
      expect(far.distanceLabel, '1.3 km away');
    });

    test('toJson round-trips the cuisine list as one string', () {
      const restaurant = Restaurant(
        id: 'r-7',
        name: 'Moets Since 1965',
        address: 'Connaught Place, New Delhi',
        cuisines: <String>['North Indian', 'Mughlai'],
        priceForTwo: 2000,
        rating: 4.3,
        status: 'approved',
        servesVeg: true,
      );
      final json = restaurant.toJson();
      expect(json['cuisine'], 'North Indian, Mughlai');
      final parsed = Restaurant.fromJson(json);
      expect(parsed.cuisines, <String>['North Indian', 'Mughlai']);
      expect(parsed.rating, 4.3);
    });
  });

  group('OperatingHour', () {
    test('formats 24h times and marks closed days', () {
      const open = OperatingHour(
        dayOfWeek: 1,
        openTime: '13:00',
        closeTime: '01:00',
        isClosed: false,
      );
      expect(open.dayLabel, 'Monday');
      expect(open.hoursLabel, '1:00 PM – 1:00 AM');

      const closed = OperatingHour(
        dayOfWeek: 0,
        openTime: '',
        closeTime: '',
        isClosed: true,
      );
      expect(closed.dayLabel, 'Sunday');
      expect(closed.hoursLabel, 'Closed');
    });
  });

  group('Offer', () {
    test('flat_pct value renders as a percentage', () {
      const offer = Offer(
        id: 'o-1',
        type: 'flat_pct',
        value: 15,
        terms: 'Pre-book offer.',
        status: 'active',
      );
      expect(offer.valueLabel, '15% off');
    });
  });

  group('MenuItem', () {
    test('parses a fixed-price set menu with dishes in order', () {
      final menu = MenuItem.fromJson(<String, dynamic>{
        'id': 'm-set',
        'type': 'fixed_price',
        'category': 'food',
        'name': 'PLACEHOLDER — Set Menu',
        'price': null,
        'available': true,
        'timings': 'all day',
        'status': 'approved',
        'dishes': <Map<String, dynamic>>[
          <String, dynamic>{
            'dishName': 'PLACEHOLDER — Dal Makhani',
            'dishOrder': 3,
          },
          <String, dynamic>{
            'dishName': 'PLACEHOLDER — Butter Chicken',
            'dishOrder': 1,
          },
        ],
      });
      expect(menu.isFixedPrice, isTrue);
      expect(menu.isPlaceholder, isTrue);
      expect(menu.displayName, 'Set Menu');
      expect(menu.priceLabel, 'Price to be confirmed');
      expect(menu.sortedDishes.map((dish) => dish.dishName), <String>[
        'PLACEHOLDER — Butter Chicken',
        'PLACEHOLDER — Dal Makhani',
      ]);
    });

    test('parses an a-la-carte item with a veg flag', () {
      final menu = MenuItem.fromJson(<String, dynamic>{
        'id': 'm-a1',
        'type': 'a_la_carte',
        'category': 'food',
        'name': 'PLACEHOLDER — Paneer Tikka',
        'price': null,
        'veg': true,
        'available': true,
        'status': 'approved',
      });
      expect(menu.isFixedPrice, isFalse);
      expect(menu.veg, isTrue);
      expect(menu.priceLabel, 'Price to be confirmed');
    });
  });
}
