import 'package:flutter_test/flutter_test.dart';
import 'package:spg_hospitality/models/handicraft_model.dart';

void main() {
  group('PartnerDiscount', () {
    test('flat % discount on an item price', () {
      const discount = PartnerDiscount(
        id: 'pd-1',
        type: 'flat_pct',
        value: 10,
      );
      expect(discount.label, '10% off');
      expect(discount.discountedPrice(1200), 1080);
    });

    test('flat amount discount, never below zero', () {
      const discount = PartnerDiscount(
        id: 'pd-2',
        type: 'flat_amt',
        value: 500,
      );
      expect(discount.label, '₹500 off');
      expect(discount.discountedPrice(4500), 4000);
      expect(discount.discountedPrice(300), 0);
    });

    test('inactive discount does not change the price', () {
      const discount = PartnerDiscount(
        id: 'pd-3',
        type: 'flat_pct',
        value: 50,
        status: 'inactive',
      );
      expect(discount.discountedPrice(1000), 1000);
    });
  });

  group('HandicraftItem', () {
    test('best discount is the one with the lowest final price', () {
      const item = HandicraftItem(
        id: 'i-1',
        storeId: 's-1',
        name: 'Vase',
        price: 1000,
        discounts: <PartnerDiscount>[
          PartnerDiscount(id: 'pd-1', type: 'flat_pct', value: 10),
          PartnerDiscount(id: 'pd-2', type: 'flat_amt', value: 200),
        ],
      );
      expect(item.hasDiscount, isTrue);
      expect(item.bestDiscount!.id, 'pd-2');
      expect(item.discountedPrice, 800);
      expect(item.discountedPriceLabel, '₹800');
      expect(item.priceLabel, '₹1000');
    });

    test('no discount means the full price', () {
      const item = HandicraftItem(
        id: 'i-2',
        storeId: 's-1',
        name: 'Diya',
        price: 450,
      );
      expect(item.hasDiscount, isFalse);
      expect(item.discountedPrice, 450);
    });

    test('stock labels: out of stock, count, unavailable', () {
      expect(
        const HandicraftItem(
          id: 'i-1',
          storeId: 's-1',
          name: 'A',
          price: 100,
          stock: 0,
        ).stockLabel,
        'Out of stock',
      );
      expect(
        const HandicraftItem(
          id: 'i-2',
          storeId: 's-1',
          name: 'B',
          price: 100,
          stock: 5,
        ).stockLabel,
        '5 in stock',
      );
      expect(
        const HandicraftItem(
          id: 'i-3',
          storeId: 's-1',
          name: 'C',
          price: 100,
          available: false,
        ).stockLabel,
        'Not available',
      );
      expect(
        const HandicraftItem(
          id: 'i-4',
          storeId: 's-1',
          name: 'D',
          price: 100,
          stock: 0,
        ).isBuyable,
        isFalse,
      );
    });

    test('fromJson accepts a single discount object as well as a list', () {
      final item = HandicraftItem.fromJson(<String, dynamic>{
        'id': 'i-9',
        'storeId': 's-1',
        'name': 'Shawl',
        'price': 4500,
        'discount': <String, dynamic>{
          'id': 'pd-9',
          'type': 'flat_amt',
          'value': 500,
        },
      });
      expect(item.discountedPrice, 4000);
    });
  });

  group('HandicraftStore', () {
    test('rating label and first photo', () {
      const store = HandicraftStore(
        id: 's-1',
        name: 'Dilli Haat Crafts',
        rating: 4.7,
        photos: <String>['https://example.com/a.jpg'],
      );
      expect(store.ratingLabel, '4.7');
      expect(store.photoUrl, 'https://example.com/a.jpg');
      const unrated = HandicraftStore(id: 's-2', name: 'New Store');
      expect(unrated.ratingLabel, 'New');
      expect(unrated.photoUrl, isNull);
    });
  });
}
