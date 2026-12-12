import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:spg_hospitality/design_tokens.dart';
import 'package:spg_hospitality/widgets/restaurant_photo.dart';

Widget _wrap(Widget child) {
  return MaterialApp(theme: SpgTokens.theme, home: Scaffold(body: child));
}

void main() {
  group('bundledPhotoAssetFor', () {
    test('maps each seeded restaurant to its verified photo', () {
      expect(
        bundledPhotoAssetFor('Moets Since 1965'),
        'assets/restaurants/moets-cp.webp',
      );
      expect(
        bundledPhotoAssetFor('Dramz Delhi'),
        'assets/restaurants/dramz-delhi.webp',
      );
      expect(
        bundledPhotoAssetFor('Brewtally Honest Brewery'),
        'assets/restaurants/brewtally-cp.webp',
      );
    });

    test('returns null for any other restaurant — never a wrong photo', () {
      expect(bundledPhotoAssetFor('Moti Mahal'), isNull);
      expect(bundledPhotoAssetFor(''), isNull);
      expect(bundledPhotoAssetFor('Some Other Place'), isNull);
    });
  });

  group('RestaurantPhoto', () {
    testWidgets('shows the bundled verified photo for a known restaurant',
        (tester) async {
      await tester.pumpWidget(
        _wrap(const RestaurantPhoto(restaurantName: 'Dramz Delhi')),
      );
      await tester.pump();
      final image = tester.widget<Image>(find.byType(Image));
      expect(image.image, isA<AssetImage>());
      expect(
        (image.image as AssetImage).assetName,
        'assets/restaurants/dramz-delhi.webp',
      );
      expect(find.text('Photo coming soon'), findsNothing);
    });

    testWidgets('shows "Photo coming soon" for an unknown restaurant',
        (tester) async {
      await tester.pumpWidget(
        _wrap(const RestaurantPhoto(restaurantName: 'Moti Mahal')),
      );
      await tester.pump();
      expect(find.text('Photo coming soon'), findsOneWidget);
      expect(find.byType(Image), findsNothing);
    });

    testWidgets('shows "Photo coming soon" when the network photo fails',
        (tester) async {
      // A corrupt data-URI image fails to decode with no network
      // involved. runAsync lets the real decode error arrive;
      // pumpAndSettle then applies the error-builder rebuild.
      await tester.runAsync(() async {
        await tester.pumpWidget(
          _wrap(const RestaurantPhoto(
            restaurantName: 'Moti Mahal',
            photos: <String>['data:image/png;base64,AAAA'],
          )),
        );
        await Future<void>.delayed(const Duration(seconds: 2));
      });
      await tester.pumpAndSettle();
      expect(find.text('Photo coming soon'), findsOneWidget);
    });
  });
}
