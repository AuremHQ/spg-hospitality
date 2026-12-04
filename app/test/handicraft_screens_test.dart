import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:spg_hospitality/design_tokens.dart';
import 'package:spg_hospitality/screens/handicraft_item_detail_screen.dart';
import 'package:spg_hospitality/screens/handicraft_store_detail_screen.dart';
import 'package:spg_hospitality/screens/handicraft_store_list_screen.dart';

import 'fake_handicraft_api.dart';

void main() {
  group('HandicraftStoreListScreen', () {
    Future<void> pumpStores(WidgetTester tester, FakeHandicraftApi api) async {
      await tester.pumpWidget(
        MaterialApp(
          theme: SpgTokens.theme,
          home: HandicraftStoreListScreen(api: api),
        ),
      );
      await tester.pumpAndSettle();
    }

    testWidgets('store list shows name, area and rating', (tester) async {
      final api = FakeHandicraftApi();
      await pumpStores(tester, api);

      expect(find.text('Dilli Haat Crafts'), findsOneWidget);
      expect(find.text('INA Market, New Delhi'), findsOneWidget);
      expect(find.text('★ 4.7'), findsOneWidget);
      expect(find.text('Kashmir Shawl House'), findsOneWidget);
      expect(find.text('★ 4.5'), findsOneWidget);
    });

    testWidgets('tap a store opens its item catalog', (tester) async {
      final api = FakeHandicraftApi();
      await pumpStores(tester, api);

      await tester.tap(find.text('Dilli Haat Crafts'));
      await tester.pumpAndSettle();
      expect(find.text('Blue Pottery Vase'), findsOneWidget);
      expect(find.text('Brass Diya Set'), findsOneWidget);
    });

    testWidgets('empty state', (tester) async {
      final api = FakeHandicraftApi(stores: []);
      await pumpStores(tester, api);

      expect(find.text('No stores yet'), findsOneWidget);
      expect(
        find.text('No artisan stores listed yet — check back soon'),
        findsOneWidget,
      );
    });

    testWidgets('error state with retry', (tester) async {
      final api = FakeHandicraftApi()
        ..throwOnStores = 'Could not load handicraft stores.';
      await pumpStores(tester, api);

      expect(find.text('Something went wrong'), findsOneWidget);
      expect(find.text('Could not load handicraft stores.'), findsOneWidget);

      api.throwOnStores = null;
      await tester.tap(find.text('Retry'));
      await tester.pumpAndSettle();
      expect(find.text('Dilli Haat Crafts'), findsOneWidget);
    });
  });

  group('HandicraftStoreDetailScreen', () {
    testWidgets('items show struck-through price plus discounted price',
        (tester) async {
      final api = FakeHandicraftApi();
      final store = api.stores.first;
      await tester.pumpWidget(
        MaterialApp(
          theme: SpgTokens.theme,
          home: HandicraftStoreDetailScreen(store: store, api: api),
        ),
      );
      await tester.pumpAndSettle();

      expect(find.text('Blue Pottery Vase'), findsOneWidget);
      expect(find.text('₹1200'), findsOneWidget);
      expect(find.text('₹1080'), findsOneWidget);
      expect(find.text('10% off'), findsOneWidget);
      expect(find.text('5 in stock'), findsOneWidget);
      expect(find.text('Brass Diya Set'), findsOneWidget);
      expect(find.text('₹450'), findsOneWidget);
    });
  });

  group('HandicraftItemDetailScreen', () {
    Future<void> pumpItem(WidgetTester tester, FakeHandicraftApi api) async {
      final item = (await api.getStoreItems('s-1')).first;
      await tester.pumpWidget(
        MaterialApp(
          theme: SpgTokens.theme,
          home: HandicraftItemDetailScreen(item: item, api: api),
        ),
      );
      await tester.pumpAndSettle();
    }

    testWidgets('discount shown, apply records one redemption',
        (tester) async {
      final api = FakeHandicraftApi();
      await pumpItem(tester, api);

      expect(find.text('Blue Pottery Vase'), findsWidgets);
      expect(find.text('Hand-painted Jaipur blue pottery.'), findsOneWidget);
      expect(find.text('₹1080'), findsOneWidget);
      expect(find.text('Apply discount — pay ₹1080 at the store'), findsOneWidget);

      await tester.tap(find.text('Apply discount — pay ₹1080 at the store'));
      await tester.pumpAndSettle();
      expect(api.lastRedeemedDiscountId, 'pd-1');
      expect(
        find.text(
          'Discount applied — show this screen at the store and pay ₹1080. '
          'Redemptions so far: 4.',
        ),
        findsOneWidget,
      );
    });

    testWidgets('item without a discount has no apply button', (tester) async {
      final api = FakeHandicraftApi();
      final item = (await api.getStoreItems('s-1'))[1];
      await tester.pumpWidget(
        MaterialApp(
          theme: SpgTokens.theme,
          home: HandicraftItemDetailScreen(item: item, api: api),
        ),
      );
      await tester.pumpAndSettle();

      expect(find.text('Brass Diya Set'), findsWidgets);
      expect(find.text('₹450'), findsOneWidget);
      expect(find.textContaining('Apply discount'), findsNothing);
    });
  });
}
