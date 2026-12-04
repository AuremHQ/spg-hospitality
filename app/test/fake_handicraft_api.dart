import 'package:spg_hospitality/models/handicraft_model.dart';
import 'package:spg_hospitality/services/api_service.dart';
import 'package:spg_hospitality/services/handicraft_api.dart';

/// In-memory fake of [HandicraftApi] for widget tests — no HTTP.
class FakeHandicraftApi implements HandicraftApi {
  FakeHandicraftApi({
    List<HandicraftStore>? stores,
    Map<String, List<HandicraftItem>>? itemsByStore,
  })  : stores = stores ?? _seedStores(),
        itemsByStore = itemsByStore ?? _seedItems();

  static List<HandicraftStore> _seedStores() {
    return const <HandicraftStore>[
      HandicraftStore(
        id: 's-1',
        name: 'Dilli Haat Crafts',
        address: 'INA Market, New Delhi',
        rating: 4.7,
      ),
      HandicraftStore(
        id: 's-2',
        name: 'Kashmir Shawl House',
        address: 'Connaught Place, New Delhi',
        rating: 4.5,
      ),
    ];
  }

  static Map<String, List<HandicraftItem>> _seedItems() {
    return <String, List<HandicraftItem>>{
      's-1': const <HandicraftItem>[
        HandicraftItem(
          id: 'i-1',
          storeId: 's-1',
          storeName: 'Dilli Haat Crafts',
          name: 'Blue Pottery Vase',
          description: 'Hand-painted Jaipur blue pottery.',
          price: 1200,
          stock: 5,
          discounts: <PartnerDiscount>[
            PartnerDiscount(
              id: 'pd-1',
              storeId: 's-1',
              type: 'flat_pct',
              value: 10,
              terms: 'Partner discount, this week only.',
              redemptions: 3,
            ),
          ],
        ),
        HandicraftItem(
          id: 'i-2',
          storeId: 's-1',
          storeName: 'Dilli Haat Crafts',
          name: 'Brass Diya Set',
          description: 'Set of two brass diyas.',
          price: 450,
          stock: 12,
        ),
      ],
      's-2': const <HandicraftItem>[
        HandicraftItem(
          id: 'i-3',
          storeId: 's-2',
          storeName: 'Kashmir Shawl House',
          name: 'Pashmina Shawl',
          description: 'Hand-woven pashmina.',
          price: 4500,
          stock: 2,
          discounts: <PartnerDiscount>[
            PartnerDiscount(
              id: 'pd-2',
              storeId: 's-2',
              type: 'flat_amt',
              value: 500,
              redemptions: 1,
            ),
          ],
        ),
      ],
    };
  }

  List<HandicraftStore> stores;
  Map<String, List<HandicraftItem>> itemsByStore;

  /// Last discount redeemed, for assertions.
  String? lastRedeemedDiscountId;

  /// Item price passed to the last redeem, for assertions.
  int? lastRedeemedPrice;

  /// When set, the next call of that kind throws this message.
  String? throwOnStores;
  String? throwOnItems;
  String? throwOnRedeem;

  @override
  Future<List<HandicraftStore>> getStores({
    int page = 1,
    int limit = 20,
  }) async {
    if (throwOnStores != null) throw ApiException(throwOnStores!);
    return List<HandicraftStore>.from(stores);
  }

  @override
  Future<HandicraftStore> getStore(String id) async {
    return stores.firstWhere(
      (store) => store.id == id,
      orElse: () => throw const ApiException('Could not load this store.'),
    );
  }

  @override
  Future<List<HandicraftItem>> getStoreItems(String storeId) async {
    if (throwOnItems != null) throw ApiException(throwOnItems!);
    return List<HandicraftItem>.from(itemsByStore[storeId] ?? <HandicraftItem>[]);
  }

  @override
  Future<HandicraftItem> getItem(String id) async {
    for (final items in itemsByStore.values) {
      for (final item in items) {
        if (item.id == id) return item;
      }
    }
    throw const ApiException('Could not load this item.');
  }

  @override
  Future<PartnerDiscount> redeemDiscount(String discountId, {required int price}) async {
    lastRedeemedDiscountId = discountId;
    lastRedeemedPrice = price;
    if (throwOnRedeem != null) throw ApiException(throwOnRedeem!);
    for (final items in itemsByStore.values) {
      for (final item in items) {
        for (final discount in item.discounts) {
          if (discount.id == discountId) {
            return PartnerDiscount(
              id: discount.id,
              storeId: discount.storeId,
              type: discount.type,
              value: discount.value,
              terms: discount.terms,
              redemptions: discount.redemptions + 1,
            );
          }
        }
      }
    }
    throw const ApiException('Could not apply the discount.');
  }
}
