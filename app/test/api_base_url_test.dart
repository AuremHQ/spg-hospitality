import 'package:flutter_test/flutter_test.dart';
import 'package:spg_hospitality/services/api_service.dart';

void main() {
  group('ApiService.resolveBaseUrl', () {
    test('deployed site calls its own origin, not the dead api domain', () {
      final url = ApiService.resolveBaseUrl(
        pageUri: Uri.parse('https://spg.deploy.auremcto.com/'),
      );
      expect(url, 'https://spg.deploy.auremcto.com/api/v1');
      expect(url, isNot(contains('api.spghospitality.com')));
    });

    test('future custom domain also calls its own origin', () {
      expect(
        ApiService.resolveBaseUrl(
          pageUri: Uri.parse('https://app.spghospitality.com/join'),
        ),
        'https://app.spghospitality.com/api/v1',
      );
    });

    test('local dev page falls back to the local backend', () {
      expect(
        ApiService.resolveBaseUrl(
          pageUri: Uri.parse('http://localhost:7357/'),
        ),
        'http://localhost:3000/api/v1',
      );
    });

    test('explicit dart-define wins and trailing slash is trimmed', () {
      expect(
        ApiService.resolveBaseUrl(
          defined: 'https://example.com/api/v1/',
          pageUri: Uri.parse('https://spg.deploy.auremcto.com/'),
        ),
        'https://example.com/api/v1',
      );
    });

    test('no page uri (non-web) falls back to the local backend', () {
      expect(ApiService.resolveBaseUrl(), 'http://localhost:3000/api/v1');
    });
  });
}
