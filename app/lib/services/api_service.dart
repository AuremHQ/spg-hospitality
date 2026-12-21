import 'dart:async';
import 'dart:convert';

import 'package:flutter/foundation.dart';
import 'package:http/http.dart' as http;
import 'package:shared_preferences/shared_preferences.dart';

import '../models/booking_model.dart';
import '../models/call_model.dart';
import '../models/driver_guide_model.dart';
import '../models/handicraft_model.dart';
import '../models/hotel_model.dart';
import '../models/menu_model.dart';
import '../models/notification_model.dart';
import '../models/offer_loyalty_model.dart';
import '../models/payment_model.dart';
import '../models/restaurant_model.dart' hide Offer;
import '../models/review_model.dart';
import '../models/user_profile_model.dart';
import '../models/walkin_model.dart';
import 'booking_api.dart';
import 'call_api.dart';
import 'driver_api.dart';
import 'handicraft_api.dart';
import 'hotel_api.dart';
import 'offers_api.dart';
import 'onboarding_service.dart';
import 'payment_api.dart';
import 'profile_api.dart';
import 'restaurant_api.dart';
import 'review_api.dart';
import 'walkin_api.dart';

/// REST client for the SPG NestJS backend.
///
/// Base URL comes from `--dart-define API_BASE_URL` when given.
/// Otherwise the deployed PWA calls its OWN origin (`<origin>/api/v1`):
/// Aurem Deploy serves the frontend and the NestJS backend from the
/// same host, so register/login work on whatever domain the app is
/// opened from. The old default (`api.spghospitality.com`) has no DNS
/// record, so every register/login call died before it reached the
/// backend — the PIN form never completed and Continue stayed off.
/// Local dev pages fall back to the local backend on port 3000.
///
/// Storage decision: tokens are kept in `shared_preferences` (not
/// `flutter_secure_storage`) — this is a web-first PWA and secure storage
/// needs extra web configuration; the backend issues short-lived JWTs and
/// the refresh token is rotated on use. Revisit if a native build ships.
class ApiService
    implements
        RestaurantApi,
        BookingApi,
        PaymentApi,
        CallApi,
        ReviewApi,
        WalkinApi,
        HotelApi,
        DriverApi,
        OffersApi,
        HandicraftApi,
        ProfileApi {
  ApiService._();

  static final ApiService instance = ApiService._();

  static const String _localDevBaseUrl = 'http://localhost:3000/api/v1';

  /// Pure resolver so the rule is unit-testable without a browser.
  /// [defined] is the `--dart-define API_BASE_URL` value (may be
  /// empty); [pageUri] is the page the PWA was opened from.
  static String resolveBaseUrl({String defined = '', Uri? pageUri}) {
    final trimmed = defined.trim();
    if (trimmed.isNotEmpty) {
      return trimmed.endsWith('/')
          ? trimmed.substring(0, trimmed.length - 1)
          : trimmed;
    }
    if (pageUri != null &&
        (pageUri.scheme == 'http' || pageUri.scheme == 'https') &&
        pageUri.host.isNotEmpty &&
        pageUri.host != 'localhost' &&
        pageUri.host != '127.0.0.1') {
      return '${pageUri.origin}/api/v1';
    }
    return _localDevBaseUrl;
  }

  static String get baseUrl => resolveBaseUrl(
        defined: const String.fromEnvironment('API_BASE_URL'),
        pageUri: kIsWeb ? Uri.base : null,
      );

  static const Duration _timeout = Duration(seconds: 5);
  static const int _maxAttempts = 3; // 1 try + 2 retries
  static const String _keyAccessToken = 'spg_access_token';
  static const String _keyRefreshToken = 'spg_refresh_token';
  static const String _keyUserId = 'spg_user_id';
  static const String _keyPhone = 'spg_phone';

  final http.Client _client = http.Client();

  String? _accessToken;
  String? _refreshToken;
  String? _userId;

  String? get userId => _userId;

  /// Read-only, for the socket.io auth payload. Never logged or persisted
  /// anywhere else.
  String? get accessToken => _accessToken;

  Future<void> init() async {
    final prefs = await SharedPreferences.getInstance();
    _accessToken = prefs.getString(_keyAccessToken);
    _refreshToken = prefs.getString(_keyRefreshToken);
    _userId = prefs.getString(_keyUserId);
  }

  bool get isSignedIn => _accessToken != null && _accessToken!.isNotEmpty;

  Future<void> _saveSession({
    required String accessToken,
    required String refreshToken,
    required String userId,
    required String phone,
  }) async {
    _accessToken = accessToken;
    _refreshToken = refreshToken;
    _userId = userId;
    final prefs = await SharedPreferences.getInstance();
    await prefs.setString(_keyAccessToken, accessToken);
    await prefs.setString(_keyRefreshToken, refreshToken);
    await prefs.setString(_keyUserId, userId);
    await prefs.setString(_keyPhone, phone);
  }

  Future<void> signOut() async {
    _accessToken = null;
    _refreshToken = null;
    _userId = null;
    final prefs = await SharedPreferences.getInstance();
    await prefs.remove(_keyAccessToken);
    await prefs.remove(_keyRefreshToken);
    await prefs.remove(_keyUserId);
    await prefs.remove(_keyPhone);
  }

  Map<String, String> _headers({bool authed = true}) {
    final headers = <String, String>{
      'Content-Type': 'application/json',
      'Accept': 'application/json',
    };
    if (authed && _accessToken != null) {
      headers['Authorization'] = 'Bearer $_accessToken';
    }
    return headers;
  }

  /// Sends one request with up to 2 retries (exponential backoff ~300ms,
  /// ~600ms) on network errors only. HTTP 4xx/5xx responses are returned
  /// to the caller, never retried here.
  /// NOTE: no dart:io here — this is a web PWA, so network failures
  /// surface as http.ClientException, not SocketException.
  Future<http.Response> _sendWithRetry(
    Future<http.Response> Function() send,
  ) async {
    Object? lastError;
    for (var attempt = 0; attempt < _maxAttempts; attempt++) {
      try {
        return await send().timeout(_timeout);
      } on TimeoutException catch (e) {
        lastError = e;
      } on http.ClientException catch (e) {
        lastError = e;
      }
      if (attempt < _maxAttempts - 1) {
        await Future<void>.delayed(
          Duration(milliseconds: 300 * (attempt + 1)),
        );
      }
    }
    throw lastError ?? const ApiException('Network request failed');
  }

  Map<String, dynamic> _decodeBody(http.Response response) {
    if (response.body.isEmpty) return <String, dynamic>{};
    final decoded = jsonDecode(response.body);
    if (decoded is Map<String, dynamic>) return decoded;
    return <String, dynamic>{'data': decoded};
  }

  String _errorMessage(http.Response response, String fallback) {
    final body = _decodeBody(response);
    final message = body['message'];
    if (message is String && message.isNotEmpty) return message;
    if (message is List && message.isNotEmpty) {
      return message.first.toString();
    }
    return fallback;
  }

  /// POST /auth/register { phone, name, role, pin, ...profile fields }.
  /// Guests get tokens back at once (the session is saved here);
  /// partners register as pending_approval and get NO tokens until
  /// super admin approves them — [RegisterResult.status] tells the
  /// caller which one happened.
  Future<RegisterResult> registerWithPin({
    required String phone,
    required String name,
    required String role,
    required String pin,
    required String deviceId,
    Map<String, dynamic>? profile,
  }) async {
    final requestBody = <String, dynamic>{
      'phone': phone,
      'name': name,
      'role': role,
      'pin': pin,
      'deviceId': deviceId,
      ...?profile,
    };
    final response = await _sendWithRetry(
      () => _client.post(
        Uri.parse('$baseUrl/auth/register'),
        headers: _headers(authed: false),
        body: jsonEncode(requestBody),
      ),
    );
    if (response.statusCode < 200 || response.statusCode >= 300) {
      throw ApiException(
        _errorMessage(response, 'Could not create your account. Try again.'),
      );
    }
    final body = _decodeBody(response);
    final data = body['data'] is Map<String, dynamic>
        ? body['data'] as Map<String, dynamic>
        : body;
    final status = data['status']?.toString() ?? 'active';
    final accessToken =
        data['accessToken'] as String? ?? data['token'] as String?;
    final refreshToken = data['refreshToken'] as String?;
    final user = data['user'];
    final userId = user is Map<String, dynamic>
        ? user['id']?.toString()
        : data['userId']?.toString();
    if (accessToken != null && accessToken.isNotEmpty) {
      await _saveSession(
        accessToken: accessToken,
        refreshToken: refreshToken ?? '',
        userId: userId ?? '',
        phone: phone,
      );
    }
    return RegisterResult(
      userId: userId ?? '',
      role: data['role']?.toString() ?? role,
      status: status,
      signedIn: accessToken != null && accessToken.isNotEmpty,
    );
  }

  /// POST /auth/login { phone, pin, deviceId }.
  /// On success stores the JWT + refresh token and the user id.
  Future<void> loginWithPin({
    required String phone,
    required String pin,
    required String deviceId,
  }) async {
    final requestBody = <String, String>{
      'phone': phone,
      'pin': pin,
      'deviceId': deviceId,
    };
    final response = await _sendWithRetry(
      () => _client.post(
        Uri.parse('$baseUrl/auth/login'),
        headers: _headers(authed: false),
        body: jsonEncode(requestBody),
      ),
    );
    if (response.statusCode < 200 || response.statusCode >= 300) {
      throw ApiException(
        _errorMessage(response, 'That PIN did not work. Please try again.'),
      );
    }
    final body = _decodeBody(response);
    final data = body['data'] is Map<String, dynamic>
        ? body['data'] as Map<String, dynamic>
        : body;
    final accessToken =
        data['accessToken'] as String? ?? data['token'] as String?;
    final refreshToken = data['refreshToken'] as String?;
    final user = data['user'];
    final userId = user is Map<String, dynamic>
        ? user['id']?.toString()
        : data['userId']?.toString();
    if (accessToken == null || accessToken.isEmpty) {
      throw const ApiException('Sign-in succeeded but no token was returned.');
    }
    await _saveSession(
      accessToken: accessToken,
      refreshToken: refreshToken ?? '',
      userId: userId ?? '',
      phone: phone,
    );
  }

  /// GET /restaurants — public, no auth. Query params follow the Phase 1
  /// API contract (schema-mapping.md). Only `approved` restaurants are
  /// listed; `sort=distance` needs lat+lng.
  @override
  Future<RestaurantPage> getRestaurants({
    String? q,
    String? cuisine,
    bool? veg,
    bool? alcohol,
    bool? openNow,
    double? lat,
    double? lng,
    String sort = 'rating',
    int page = 1,
    int limit = 20,
  }) async {
    final query = <String, String>{
      'sort': sort,
      'page': page.toString(),
      'limit': limit.toString(),
    };
    if (q != null && q.isNotEmpty) query['q'] = q;
    if (cuisine != null && cuisine.isNotEmpty) query['cuisine'] = cuisine;
    if (veg != null) query['veg'] = veg.toString();
    if (alcohol != null) query['alcohol'] = alcohol.toString();
    if (openNow != null) query['openNow'] = openNow.toString();
    if (lat != null) query['lat'] = lat.toString();
    if (lng != null) query['lng'] = lng.toString();
    final uri = Uri.parse(
      '$baseUrl/restaurants',
    ).replace(queryParameters: query);
    final response = await _sendWithRetry(
      () => _client.get(uri, headers: _headers(authed: false)),
    );
    if (response.statusCode < 200 || response.statusCode >= 300) {
      throw ApiException(
        _errorMessage(response, 'Could not load restaurants.'),
      );
    }
    final body = _decodeBody(response);
    final raw = body['data'];
    // Wire shape (Phase 0 TransformInterceptor wraps every success as
    // {success, data}): data is {items, meta}. A bare list is also
    // accepted, so an older mapping draft still parses.
    final List<Map<String, dynamic>> itemMaps;
    Map<String, dynamic>? meta;
    if (raw is Map<String, dynamic>) {
      final itemsRaw = raw['items'];
      itemMaps = itemsRaw is List
          ? itemsRaw.whereType<Map<String, dynamic>>().toList()
          : <Map<String, dynamic>>[];
      final metaRaw = raw['meta'];
      meta = metaRaw is Map<String, dynamic> ? metaRaw : null;
    } else if (raw is List) {
      itemMaps = raw.whereType<Map<String, dynamic>>().toList();
    } else {
      itemMaps = <Map<String, dynamic>>[];
    }
    final items = itemMaps.map(Restaurant.fromJson).toList();
    var metaPage = page;
    var metaLimit = limit;
    var total = items.length;
    if (meta != null) {
      if (meta['page'] is num) metaPage = (meta['page'] as num).toInt();
      if (meta['limit'] is num) metaLimit = (meta['limit'] as num).toInt();
      if (meta['total'] is num) total = (meta['total'] as num).toInt();
    }
    return RestaurantPage(
      items: items,
      page: metaPage,
      limit: metaLimit,
      total: total,
    );
  }

  /// GET /restaurants/:id — public, no auth.
  @override
  Future<RestaurantDetail> getRestaurant(String id) async {
    final response = await _sendWithRetry(
      () => _client.get(
        Uri.parse('$baseUrl/restaurants/$id'),
        headers: _headers(authed: false),
      ),
    );
    if (response.statusCode == 404) {
      throw const ApiException('That restaurant could not be found.');
    }
    if (response.statusCode < 200 || response.statusCode >= 300) {
      throw ApiException(
        _errorMessage(response, 'Could not load the restaurant.'),
      );
    }
    final body = _decodeBody(response);
    final data = body['data'];
    if (data is! Map<String, dynamic>) {
      throw const ApiException('That restaurant could not be found.');
    }
    return RestaurantDetail.fromJson(data);
  }

  /// GET /restaurants/:id/menu — public, no auth.
  @override
  Future<List<MenuItem>> getRestaurantMenu(String id) async {
    final response = await _sendWithRetry(
      () => _client.get(
        Uri.parse('$baseUrl/restaurants/$id/menu'),
        headers: _headers(authed: false),
      ),
    );
    if (response.statusCode < 200 || response.statusCode >= 300) {
      throw ApiException(
        _errorMessage(response, 'Could not load the menu.'),
      );
    }
    final body = _decodeBody(response);
    final raw = body['data'];
    if (raw is! List) return <MenuItem>[];
    return raw
        .whereType<Map<String, dynamic>>()
        .map(MenuItem.fromJson)
        .toList();
  }

  /// POST /bookings — creates a GROUP or FIT booking. A 409 means the
  /// slot was just taken (double-booking guard, blueprint Section 4):
  /// "That time just got booked. Pick another time."
  @override
  Future<Booking> createBooking(CreateBookingRequest request) async {
    final response = await _sendWithRetry(
      () => _client.post(
        Uri.parse('$baseUrl/bookings'),
        headers: _headers(),
        body: jsonEncode(request.toJson()),
      ),
    );
    if (response.statusCode == 409) {
      throw const ApiException('That time just got booked. Pick another time.');
    }
    if (response.statusCode == 401) {
      await signOut();
      throw const ApiException('Your session expired. Please sign in again.');
    }
    if (response.statusCode < 200 || response.statusCode >= 300) {
      throw ApiException(
        _errorMessage(response, 'Could not create the booking.'),
      );
    }
    final body = _decodeBody(response);
    final data = body['data'];
    if (data is! Map<String, dynamic>) {
      throw const ApiException('Could not create the booking.');
    }
    return Booking.fromJson(data);
  }

  /// GET /bookings/availability?restaurantId=&date= — slots for one
  /// restaurant on one date. Public, no auth (same as the restaurant
  /// list); a booked slot comes back with `available: false`.
  @override
  Future<List<TimeSlotAvailability>> getAvailability({
    required String restaurantId,
    required String date,
  }) async {
    final uri = Uri.parse('$baseUrl/bookings/availability').replace(
      queryParameters: <String, String>{
        'restaurantId': restaurantId,
        'date': date,
      },
    );
    final response = await _sendWithRetry(
      () => _client.get(uri, headers: _headers(authed: false)),
    );
    if (response.statusCode < 200 || response.statusCode >= 300) {
      throw ApiException(
        _errorMessage(response, 'Could not check availability.'),
      );
    }
    final body = _decodeBody(response);
    final raw = body['data'];
    if (raw is! List) return <TimeSlotAvailability>[];
    return raw
        .whereType<Map<String, dynamic>>()
        .map(TimeSlotAvailability.fromJson)
        .toList();
  }

  /// GET /bookings/me — the signed-in customer's bookings, newest first.
  @override
  Future<List<Booking>> getMyBookings() async {
    final response = await _sendWithRetry(
      () => _client.get(
        Uri.parse('$baseUrl/bookings/me'),
        headers: _headers(),
      ),
    );
    if (response.statusCode == 401) {
      await signOut();
      throw const ApiException('Your session expired. Please sign in again.');
    }
    if (response.statusCode < 200 || response.statusCode >= 300) {
      throw ApiException(
        _errorMessage(response, 'Could not load your bookings.'),
      );
    }
    final body = _decodeBody(response);
    final raw = body['data'];
    if (raw is! List) return <Booking>[];
    return raw
        .whereType<Map<String, dynamic>>()
        .map(Booking.fromJson)
        .toList();
  }

  /// POST /bookings/:id/cancel — cancels an upcoming booking. Returns
  /// the updated booking (status "cancelled").
  @override
  Future<Booking> cancelBooking(String id) async {
    final response = await _sendWithRetry(
      () => _client.post(
        Uri.parse('$baseUrl/bookings/$id/cancel'),
        headers: _headers(),
      ),
    );
    if (response.statusCode == 401) {
      await signOut();
      throw const ApiException('Your session expired. Please sign in again.');
    }
    if (response.statusCode < 200 || response.statusCode >= 300) {
      throw ApiException(
        _errorMessage(response, 'Could not cancel the booking.'),
      );
    }
    final body = _decodeBody(response);
    final data = body['data'];
    if (data is! Map<String, dynamic>) {
      throw const ApiException('Could not cancel the booking.');
    }
    return Booking.fromJson(data);
  }

  /// GET /hotels — public, no auth. Query params follow the Phase 5
  /// API contract (hotel_api.dart). Only `approved` hotels with rooms
  /// free on the searched dates are listed.
  @override
  Future<HotelPage> getHotels({
    String? city,
    String? checkIn,
    String? checkOut,
    int? guests,
    int page = 1,
    int limit = 20,
  }) async {
    final query = <String, String>{
      'page': page.toString(),
      'limit': limit.toString(),
    };
    if (city != null && city.isNotEmpty) query['city'] = city;
    if (checkIn != null && checkIn.isNotEmpty) query['checkIn'] = checkIn;
    if (checkOut != null && checkOut.isNotEmpty) {
      query['checkOut'] = checkOut;
    }
    if (guests != null) query['guests'] = guests.toString();
    final uri = Uri.parse(
      '$baseUrl/hotels',
    ).replace(queryParameters: query);
    final response = await _sendWithRetry(
      () => _client.get(uri, headers: _headers(authed: false)),
    );
    if (response.statusCode < 200 || response.statusCode >= 300) {
      throw ApiException(
        _errorMessage(response, 'Could not load hotels.'),
      );
    }
    final body = _decodeBody(response);
    final raw = body['data'];
    // Wire shape (Phase 0 TransformInterceptor wraps every success as
    // {success, data}): data is {items, meta}. A bare list is also
    // accepted, so an older mapping draft still parses — the same
    // fallback the Phase 1 restaurant list uses.
    final List<Map<String, dynamic>> itemMaps;
    Map<String, dynamic>? meta;
    if (raw is Map<String, dynamic>) {
      final itemsRaw = raw['items'];
      itemMaps = itemsRaw is List
          ? itemsRaw.whereType<Map<String, dynamic>>().toList()
          : <Map<String, dynamic>>[];
      final metaRaw = raw['meta'];
      meta = metaRaw is Map<String, dynamic> ? metaRaw : null;
    } else if (raw is List) {
      itemMaps = raw.whereType<Map<String, dynamic>>().toList();
    } else {
      itemMaps = <Map<String, dynamic>>[];
    }
    final items = itemMaps.map(Hotel.fromJson).toList();
    var metaPage = page;
    var metaLimit = limit;
    var total = items.length;
    if (meta != null) {
      if (meta['page'] is num) metaPage = (meta['page'] as num).toInt();
      if (meta['limit'] is num) metaLimit = (meta['limit'] as num).toInt();
      if (meta['total'] is num) total = (meta['total'] as num).toInt();
    }
    return HotelPage(
      items: items,
      page: metaPage,
      limit: metaLimit,
      total: total,
    );
  }

  /// GET /hotels/:id — public, no auth. Hotel + rooms + availability.
  /// Dates are forwarded so the backend includes per-date availability
  /// rows (merge fix, Phase 5 — without them the detail screen has no
  /// calendar data at all).
  @override
  Future<HotelDetail> getHotel(
    String id, {
    String? checkIn,
    String? checkOut,
  }) async {
    final query = <String, String>{};
    if (checkIn != null && checkIn.isNotEmpty) query['checkIn'] = checkIn;
    if (checkOut != null && checkOut.isNotEmpty) {
      query['checkOut'] = checkOut;
    }
    final uri = Uri.parse('$baseUrl/hotels/$id').replace(
      queryParameters: query,
    );
    final response = await _sendWithRetry(
      () => _client.get(uri, headers: _headers(authed: false)),
    );
    if (response.statusCode == 404) {
      throw const ApiException('That hotel could not be found.');
    }
    if (response.statusCode < 200 || response.statusCode >= 300) {
      throw ApiException(
        _errorMessage(response, 'Could not load the hotel.'),
      );
    }
    final body = _decodeBody(response);
    final data = body['data'];
    if (data is! Map<String, dynamic>) {
      throw const ApiException('That hotel could not be found.');
    }
    return HotelDetail.fromJson(data);
  }

  /// GET /hotels/:hotelId/rooms/:roomId/price — the exact price for a
  /// stay, computed by the backend (nights × rate + taxes = total).
  /// Public, no auth (same as the availability check).
  @override
  Future<HotelPriceQuote> getRoomPrice({
    required String hotelId,
    required String roomId,
    required String checkIn,
    required String checkOut,
    int rooms = 1,
  }) async {
    final uri = Uri.parse(
      '$baseUrl/hotels/$hotelId/rooms/$roomId/price',
    ).replace(
      queryParameters: <String, String>{
        'checkIn': checkIn,
        'checkOut': checkOut,
        'rooms': rooms.toString(),
      },
    );
    final response = await _sendWithRetry(
      () => _client.get(uri, headers: _headers(authed: false)),
    );
    if (response.statusCode == 404) {
      throw const ApiException(
        'That room is not available on those dates.',
      );
    }
    if (response.statusCode < 200 || response.statusCode >= 300) {
      throw ApiException(
        _errorMessage(response, 'Could not work out the price.'),
      );
    }
    final body = _decodeBody(response);
    final data = body['data'];
    if (data is! Map<String, dynamic>) {
      throw const ApiException('Could not work out the price.');
    }
    return HotelPriceQuote.fromJson(data);
  }

  /// POST /hotel-bookings — creates a hotel booking. A 409 means the
  /// rooms were just taken (double-booking guard, blueprint
  /// Section 8): "Those rooms just got booked. Pick other dates or
  /// another room."
  @override
  Future<HotelBooking> createHotelBooking(
    CreateHotelBookingRequest request,
  ) async {
    final response = await _sendWithRetry(
      () => _client.post(
        Uri.parse('$baseUrl/hotel-bookings'),
        headers: _headers(),
        body: jsonEncode(request.toJson()),
      ),
    );
    if (response.statusCode == 409) {
      throw const ApiException(
        'Those rooms just got booked. Pick other dates or another room.',
      );
    }
    if (response.statusCode == 401) {
      await signOut();
      throw const ApiException('Your session expired. Please sign in again.');
    }
    if (response.statusCode < 200 || response.statusCode >= 300) {
      throw ApiException(
        _errorMessage(response, 'Could not create the hotel booking.'),
      );
    }
    final body = _decodeBody(response);
    final data = body['data'];
    if (data is! Map<String, dynamic>) {
      throw const ApiException('Could not create the hotel booking.');
    }
    // Merge fix (Phase 5): the backend returns {booking, price} — the
    // booking lives under `booking`, not at the top level. Parsing the
    // wrapper as a booking yields an empty id and a broken confirmed
    // screen.
    final bookingJson = data['booking'] is Map<String, dynamic>
        ? data['booking'] as Map<String, dynamic>
        : data;
    return HotelBooking.fromJson(bookingJson);
  }

  /// GET /hotel-bookings/me — the signed-in customer's hotel
  /// bookings, newest first.
  @override
  Future<List<HotelBooking>> getMyHotelBookings() async {
    final response = await _sendWithRetry(
      () => _client.get(
        Uri.parse('$baseUrl/hotel-bookings/me'),
        headers: _headers(),
      ),
    );
    if (response.statusCode == 401) {
      await signOut();
      throw const ApiException('Your session expired. Please sign in again.');
    }
    if (response.statusCode < 200 || response.statusCode >= 300) {
      throw ApiException(
        _errorMessage(response, 'Could not load your hotel bookings.'),
      );
    }
    final body = _decodeBody(response);
    final raw = body['data'];
    final List<Map<String, dynamic>> itemMaps;
    if (raw is Map<String, dynamic>) {
      final itemsRaw = raw['items'];
      itemMaps = itemsRaw is List
          ? itemsRaw.whereType<Map<String, dynamic>>().toList()
          : <Map<String, dynamic>>[];
    } else if (raw is List) {
      itemMaps = raw.whereType<Map<String, dynamic>>().toList();
    } else {
      itemMaps = <Map<String, dynamic>>[];
    }
    return itemMaps.map(HotelBooking.fromJson).toList();
  }

  /// POST /hotel-bookings/:id/cancel — cancels an upcoming hotel
  /// booking per the hotel's policy. Returns the updated booking
  /// (status "cancelled").
  @override
  Future<HotelBooking> cancelHotelBooking(String id) async {
    final response = await _sendWithRetry(
      () => _client.post(
        Uri.parse('$baseUrl/hotel-bookings/$id/cancel'),
        headers: _headers(),
        // Merge fix (Phase 5): the backend's cancel DTO requires a
        // reason — posting with no body 400s. The app has no reason
        // prompt, so it sends the plain customer-cancelled reason.
        body: jsonEncode(<String, dynamic>{
          'reason': 'Cancelled by customer',
        }),
      ),
    );
    if (response.statusCode == 401) {
      await signOut();
      throw const ApiException('Your session expired. Please sign in again.');
    }
    if (response.statusCode < 200 || response.statusCode >= 300) {
      throw ApiException(
        _errorMessage(response, 'Could not cancel the hotel booking.'),
      );
    }
    final body = _decodeBody(response);
    final data = body['data'];
    if (data is! Map<String, dynamic>) {
      throw const ApiException('Could not cancel the hotel booking.');
    }
    // Merge fix (Phase 5): the backend returns {booking, cancellation}
    // — unwrap the booking like create does.
    final bookingJson = data['booking'] is Map<String, dynamic>
        ? data['booking'] as Map<String, dynamic>
        : data;
    return HotelBooking.fromJson(bookingJson);
  }

  /// POST /hotel-bookings/:id/payments { amount, utr, screenshotUrl? }
  /// — records one QR-direct payment share on a hotel booking
  /// (Option A, blueprint Section 8). Same body and response as the
  /// restaurant I-paid flow.
  @override
  Future<Payment> recordHotelPayment(
    String hotelBookingId,
    CreatePaymentRequest request,
  ) async {
    final response = await _sendWithRetry(
      () => _client.post(
        Uri.parse('$baseUrl/hotel-bookings/$hotelBookingId/payments'),
        headers: _headers(),
        body: jsonEncode(request.toJson()),
      ),
    );
    if (response.statusCode == 401) {
      await signOut();
      throw const ApiException('Your session expired. Please sign in again.');
    }
    if (response.statusCode < 200 || response.statusCode >= 300) {
      throw ApiException(
        _errorMessage(response, 'Could not record the payment.'),
      );
    }
    final body = _decodeBody(response);
    final data = body['data'];
    if (data is! Map<String, dynamic>) {
      throw const ApiException('Could not record the payment.');
    }
    return Payment.fromJson(data);
  }

  /// POST /bookings/:id/payments { amount, utr, screenshotUrl? } —
  /// records one payment share on a booking. A bill split is N
  /// separate calls, one per share. Returns the created payment
  /// (status "pending" until the restaurant confirms receipt).
  @override
  Future<Payment> createPayment(
    String bookingId,
    CreatePaymentRequest request,
  ) async {
    final response = await _sendWithRetry(
      () => _client.post(
        Uri.parse('$baseUrl/bookings/$bookingId/payments'),
        headers: _headers(),
        body: jsonEncode(request.toJson()),
      ),
    );
    if (response.statusCode == 401) {
      await signOut();
      throw const ApiException('Your session expired. Please sign in again.');
    }
    if (response.statusCode < 200 || response.statusCode >= 300) {
      throw ApiException(
        _errorMessage(response, 'Could not record the payment.'),
      );
    }
    final body = _decodeBody(response);
    final data = body['data'];
    if (data is! Map<String, dynamic>) {
      throw const ApiException('Could not record the payment.');
    }
    return Payment.fromJson(data);
  }

  /// GET /bookings/:id/payments — the booking's payments plus the
  /// totals. Wire shape (same `{success, data}` envelope): data is
  /// `{items, summary}`; a bare list is also accepted and the totals
  /// are computed from the rows.
  @override
  Future<BookingPayments> getBookingPayments(String bookingId) async {
    final response = await _sendWithRetry(
      () => _client.get(
        Uri.parse('$baseUrl/bookings/$bookingId/payments'),
        headers: _headers(),
      ),
    );
    if (response.statusCode == 401) {
      await signOut();
      throw const ApiException('Your session expired. Please sign in again.');
    }
    if (response.statusCode < 200 || response.statusCode >= 300) {
      throw ApiException(
        _errorMessage(response, 'Could not load the payments.'),
      );
    }
    final body = _decodeBody(response);
    final raw = body['data'];
    final List<Map<String, dynamic>> itemMaps;
    Map<String, dynamic>? summaryRaw;
    if (raw is Map<String, dynamic>) {
      // Merge fix: also accept the `payments` key for the rows.
      final itemsRaw = raw['items'] ?? raw['payments'];
      itemMaps = itemsRaw is List
          ? itemsRaw.whereType<Map<String, dynamic>>().toList()
          : <Map<String, dynamic>>[];
      final summary = raw['summary'];
      summaryRaw = summary is Map<String, dynamic> ? summary : null;
    } else if (raw is List) {
      itemMaps = raw.whereType<Map<String, dynamic>>().toList();
    } else {
      itemMaps = <Map<String, dynamic>>[];
    }
    final payments = itemMaps.map(Payment.fromJson).toList();
    final summary = summaryRaw != null
        ? PaymentSummary.fromJson(summaryRaw)
        : PaymentSummary.fromItems(payments);
    return BookingPayments(payments: payments, summary: summary);
  }

  /// GET /payments/:id — one payment, the receipt data. Detail
  /// endpoint: `data` is the payment directly.
  @override
  Future<Payment> getPayment(String id) async {
    final response = await _sendWithRetry(
      () => _client.get(
        Uri.parse('$baseUrl/payments/$id'),
        headers: _headers(),
      ),
    );
    if (response.statusCode == 404) {
      throw const ApiException('That payment could not be found.');
    }
    if (response.statusCode == 401) {
      await signOut();
      throw const ApiException('Your session expired. Please sign in again.');
    }
    if (response.statusCode < 200 || response.statusCode >= 300) {
      throw ApiException(
        _errorMessage(response, 'Could not load the payment.'),
      );
    }
    final body = _decodeBody(response);
    final data = body['data'];
    if (data is! Map<String, dynamic>) {
      throw const ApiException('That payment could not be found.');
    }
    return Payment.fromJson(data);
  }

  /// POST /restaurants/:id/call { bookingId? } — asks the backend for
  /// the number to dial. Returns the pooled number plus whether the
  /// provider is available and, when it is not, the direct fallback
  /// number. The app shows the consent notice and only dials after
  /// the customer accepts.
  @override
  Future<CallNumber> requestCallNumber(
    String restaurantId, {
    String? bookingId,
  }) async {
    final response = await _sendWithRetry(
      () => _client.post(
        Uri.parse('$baseUrl/restaurants/$restaurantId/call'),
        headers: _headers(),
        body: jsonEncode(<String, dynamic>{'bookingId': bookingId}),
      ),
    );
    if (response.statusCode == 401) {
      await signOut();
      throw const ApiException('Your session expired. Please sign in again.');
    }
    if (response.statusCode < 200 || response.statusCode >= 300) {
      throw ApiException(
        _errorMessage(response, 'Could not get the restaurant number.'),
      );
    }
    final body = _decodeBody(response);
    final data = body['data'];
    if (data is! Map<String, dynamic>) {
      throw const ApiException('Could not get the restaurant number.');
    }
    return CallNumber.fromJson(data);
  }

  /// GET /restaurants/:id/calls — the signed-in customer's calls to
  /// this restaurant, newest first. Wire shape: `data.{items, meta}`
  /// (a bare list is also accepted).
  @override
  Future<List<RestaurantCall>> getRestaurantCalls(
    String restaurantId,
  ) async {
    final response = await _sendWithRetry(
      () => _client.get(
        Uri.parse('$baseUrl/restaurants/$restaurantId/calls'),
        headers: _headers(),
      ),
    );
    if (response.statusCode == 401) {
      await signOut();
      throw const ApiException('Your session expired. Please sign in again.');
    }
    if (response.statusCode < 200 || response.statusCode >= 300) {
      throw ApiException(
        _errorMessage(response, 'Could not load the call history.'),
      );
    }
    final body = _decodeBody(response);
    final raw = body['data'];
    final List<Map<String, dynamic>> itemMaps;
    if (raw is Map<String, dynamic>) {
      final itemsRaw = raw['items'];
      itemMaps = itemsRaw is List
          ? itemsRaw.whereType<Map<String, dynamic>>().toList()
          : <Map<String, dynamic>>[];
    } else if (raw is List) {
      itemMaps = raw.whereType<Map<String, dynamic>>().toList();
    } else {
      itemMaps = <Map<String, dynamic>>[];
    }
    return itemMaps.map(RestaurantCall.fromJson).toList();
  }

  /// GET /calls/:id — one call log row. Detail endpoint: `data` is
  /// the call directly.
  @override
  Future<RestaurantCall> getCall(String id) async {
    final response = await _sendWithRetry(
      () => _client.get(
        Uri.parse('$baseUrl/calls/$id'),
        headers: _headers(),
      ),
    );
    if (response.statusCode == 404) {
      throw const ApiException('That call could not be found.');
    }
    if (response.statusCode == 401) {
      await signOut();
      throw const ApiException('Your session expired. Please sign in again.');
    }
    if (response.statusCode < 200 || response.statusCode >= 300) {
      throw ApiException(
        _errorMessage(response, 'Could not load the call.'),
      );
    }
    final body = _decodeBody(response);
    final data = body['data'];
    if (data is! Map<String, dynamic>) {
      throw const ApiException('That call could not be found.');
    }
    return RestaurantCall.fromJson(data);
  }

  /// GET /restaurants/:id/reviews?page=&limit= — newest first.
  /// Wire shape (assumption — Lane 1 builds this endpoint in
  /// parallel): `data` is `{items, meta, averageRating,
  /// totalReviews}`; a bare list is also accepted (see
  /// [ReviewPage.fromJson]).
  @override
  Future<ReviewPage> getRestaurantReviews(
    String restaurantId, {
    int page = 1,
    int limit = 20,
  }) async {
    final uri = Uri.parse(
      '$baseUrl/restaurants/$restaurantId/reviews',
    ).replace(
      queryParameters: <String, String>{
        'page': page.toString(),
        'limit': limit.toString(),
      },
    );
    final response = await _sendWithRetry(
      () => _client.get(uri, headers: _headers(authed: false)),
    );
    if (response.statusCode < 200 || response.statusCode >= 300) {
      throw ApiException(
        _errorMessage(response, 'Could not load the reviews.'),
      );
    }
    final body = _decodeBody(response);
    return ReviewPage.fromJson(
      body['data'],
      page: page,
      limit: limit,
    );
  }

  /// POST /restaurants/:id/reviews { rating, text, photos? }.
  /// The booking rule is enforced server-side from the signed-in
  /// customer (a confirmed/completed booking must exist) — no
  /// booking id is sent. A 409 branch is kept defensively; the
  /// backend does not 409 on duplicate reviews today.
  @override
  Future<Review> createReview(
    String restaurantId,
    CreateReviewRequest request,
  ) async {
    final response = await _sendWithRetry(
      () => _client.post(
        Uri.parse('$baseUrl/restaurants/$restaurantId/reviews'),
        headers: _headers(),
        body: jsonEncode(request.toJson()),
      ),
    );
    if (response.statusCode == 409) {
      throw const ApiException('You already reviewed this visit.');
    }
    if (response.statusCode == 401) {
      await signOut();
      throw const ApiException('Your session expired. Please sign in again.');
    }
    if (response.statusCode < 200 || response.statusCode >= 300) {
      throw ApiException(
        _errorMessage(response, 'Could not submit your review.'),
      );
    }
    final body = _decodeBody(response);
    final data = body['data'];
    if (data is! Map<String, dynamic>) {
      throw const ApiException('Could not submit your review.');
    }
    return Review.fromJson(data);
  }

  /// POST /restaurants/:id/waitlist { partySize, guestName,
  /// guestPhone } — join the waitlist. Returns the new entry with
  /// its waitlist number and estimated wait.
  @override
  Future<Walkin> joinWalkin(
    String restaurantId,
    JoinWalkinRequest request,
  ) async {
    final response = await _sendWithRetry(
      () => _client.post(
        Uri.parse('$baseUrl/restaurants/$restaurantId/waitlist'),
        headers: _headers(),
        body: jsonEncode(request.toJson()),
      ),
    );
    if (response.statusCode == 401) {
      await signOut();
      throw const ApiException('Your session expired. Please sign in again.');
    }
    if (response.statusCode < 200 || response.statusCode >= 300) {
      throw ApiException(
        _errorMessage(response, 'Could not join the waitlist.'),
      );
    }
    final body = _decodeBody(response);
    final data = body['data'];
    if (data is! Map<String, dynamic>) {
      throw const ApiException('Could not join the waitlist.');
    }
    return Walkin.fromJson(data);
  }

  /// GET /walkins/:id/status — public status for one entry.
  /// A 404 means the entry does not exist (wrong/expired id).
  @override
  Future<Walkin> getWalkinStatus(String id) async {
    final response = await _sendWithRetry(
      () => _client.get(
        Uri.parse('$baseUrl/walkins/$id/status'),
        headers: _headers(),
      ),
    );
    if (response.statusCode == 404) {
      throw const ApiException('That waitlist entry could not be found.');
    }
    if (response.statusCode == 401) {
      await signOut();
      throw const ApiException('Your session expired. Please sign in again.');
    }
    if (response.statusCode < 200 || response.statusCode >= 300) {
      throw ApiException(
        _errorMessage(response, 'Could not load your waitlist status.'),
      );
    }
    final body = _decodeBody(response);
    final data = body['data'];
    if (data is! Map<String, dynamic>) {
      throw const ApiException('That waitlist entry could not be found.');
    }
    return Walkin.fromJson(data);
  }

  /// POST /walkins/:id/leave — leave the waitlist. Returns the
  /// updated entry (status "left").
  @override
  Future<Walkin> leaveWalkin(String id) async {
    final response = await _sendWithRetry(
      () => _client.post(
        Uri.parse('$baseUrl/walkins/$id/leave'),
        headers: _headers(),
      ),
    );
    if (response.statusCode == 401) {
      await signOut();
      throw const ApiException('Your session expired. Please sign in again.');
    }
    if (response.statusCode < 200 || response.statusCode >= 300) {
      throw ApiException(
        _errorMessage(response, 'Could not leave the waitlist.'),
      );
    }
    final body = _decodeBody(response);
    final data = body['data'];
    if (data is! Map<String, dynamic>) {
      throw const ApiException('Could not leave the waitlist.');
    }
    return Walkin.fromJson(data);
  }

  /// GET /notifications — newest first.
  Future<List<AppNotification>> getNotifications() async {
    final response = await _sendWithRetry(
      () => _client.get(
        Uri.parse('$baseUrl/notifications'),
        headers: _headers(),
      ),
    );
    if (response.statusCode == 401) {
      await signOut();
      throw const ApiException('Your session expired. Please sign in again.');
    }
    if (response.statusCode < 200 || response.statusCode >= 300) {
      throw ApiException(
        _errorMessage(response, 'Could not load notifications.'),
      );
    }
    final body = _decodeBody(response);
    final raw = body['data'] ?? body['notifications'] ?? body;
    if (raw is! List) return <AppNotification>[];
    return raw
        .whereType<Map<String, dynamic>>()
        .map(AppNotification.fromJson)
        .toList();
  }

  /// GET /notifications/unread-count
  Future<int> getUnreadCount() async {
    final response = await _sendWithRetry(
      () => _client.get(
        Uri.parse('$baseUrl/notifications/unread-count'),
        headers: _headers(),
      ),
    );
    if (response.statusCode < 200 || response.statusCode >= 300) {
      return 0;
    }
    final body = _decodeBody(response);
    final count = body['unreadCount'] ?? body['count'] ?? body['data'];
    if (count is int) return count;
    if (count is num) return count.toInt();
    return 0;
  }

  /// POST /notifications/:id/read
  Future<void> markNotificationRead(String id) async {
    final response = await _sendWithRetry(
      () => _client.post(
        Uri.parse('$baseUrl/notifications/$id/read'),
        headers: _headers(),
      ),
    );
    if (response.statusCode < 200 || response.statusCode >= 300) {
      throw ApiException(
        _errorMessage(response, 'Could not mark the notification as read.'),
      );
    }
  }

  /// POST /notifications/read-all — best effort; some backends expose this
  /// as POST /notifications/mark-all-read. The screen falls back to marking
  /// items one by one if this returns 404.
  Future<bool> markAllRead() async {
    final response = await _sendWithRetry(
      () => _client.post(
        Uri.parse('$baseUrl/notifications/read-all'),
        headers: _headers(),
      ),
    );
    return response.statusCode >= 200 && response.statusCode < 300;
  }

  // ------------------------------------------------------------------
  // Phase 6 — drivers/guides, offers/loyalty, handicrafts.
  // Paths follow the existing REST conventions; Lane 1 / Lane 2
  // verify them against their controllers at merge (see
  // driver_api.dart / offers_api.dart / handicraft_api.dart).
  // ------------------------------------------------------------------

  /// Authed GET that returns the decoded `{success, data}` body.
  /// 401 signs the user out; any other non-2xx throws [ApiException]
  /// with the backend message or [fallback].
  Future<Map<String, dynamic>> _getAuthed(
    String path, {
    Map<String, String>? query,
    String fallback = 'Could not load.',
  }) async {
    final uri = Uri.parse('$baseUrl$path').replace(
      queryParameters: query,
    );
    final response = await _sendWithRetry(
      () => _client.get(uri, headers: _headers()),
    );
    if (response.statusCode == 401) {
      await signOut();
      throw const ApiException('Your session expired. Please sign in again.');
    }
    if (response.statusCode < 200 || response.statusCode >= 300) {
      throw ApiException(_errorMessage(response, fallback));
    }
    return _decodeBody(response);
  }

  /// Authed POST with an optional JSON body; same error rules as
  /// [_getAuthed].
  Future<Map<String, dynamic>> _postAuthed(
    String path, {
    Map<String, dynamic>? body,
    String fallback = 'Something went wrong.',
  }) async {
    final response = await _sendWithRetry(
      () => _client.post(
        Uri.parse('$baseUrl$path'),
        headers: _headers(),
        body: body == null ? null : jsonEncode(body),
      ),
    );
    if (response.statusCode == 401) {
      await signOut();
      throw const ApiException('Your session expired. Please sign in again.');
    }
    if (response.statusCode < 200 || response.statusCode >= 300) {
      throw ApiException(_errorMessage(response, fallback));
    }
    return _decodeBody(response);
  }

  /// Authed PATCH with a JSON body; same error rules as [_getAuthed].
  Future<Map<String, dynamic>> _patchAuthed(
    String path, {
    Map<String, dynamic>? body,
    String fallback = 'Something went wrong.',
  }) async {
    final response = await _sendWithRetry(
      () => _client.patch(
        Uri.parse('$baseUrl$path'),
        headers: _headers(),
        body: body == null ? null : jsonEncode(body),
      ),
    );
    if (response.statusCode == 401) {
      await signOut();
      throw const ApiException('Your session expired. Please sign in again.');
    }
    if (response.statusCode < 200 || response.statusCode >= 300) {
      throw ApiException(_errorMessage(response, fallback));
    }
    return _decodeBody(response);
  }

  /// GET /users/me — the signed-in user's profile (blueprint §4,
  /// §11; Item 2). The backend returns the profile under `data`.
  @override
  Future<UserProfile> getMyProfile() async {
    final body = await _getAuthed(
      '/users/me',
      fallback: 'Could not load your profile.',
    );
    return UserProfile.fromJson(
      _dataMap(body, 'Could not load your profile.'),
    );
  }

  /// PATCH /users/me — saves the onboarding profile on the backend
  /// for every role (Guest, Guide, Driver, Company). The backend
  /// returns the saved profile under `data`.
  @override
  Future<UserProfile> updateMyProfile(OnboardingProfile profile) async {
    final body = await _patchAuthed(
      '/users/me',
      body: profile.toProfileBody(),
      fallback: 'Could not save your profile.',
    );
    return UserProfile.fromJson(
      _dataMap(body, 'Could not save your profile.'),
    );
  }

  /// List payloads: accepts `data: {items, meta}` (customer-facing
  /// endpoints) AND a bare array (admin endpoints / older drafts).
  /// A bare-list read against the real backend returned an empty list
  /// in Phase 1 — that is why both shapes are handled here.
  static List<Map<String, dynamic>> _itemsList(Object? raw) {
    if (raw is Map<String, dynamic>) {
      final items = raw['items'];
      if (items is List) {
        return items.whereType<Map<String, dynamic>>().toList();
      }
      return <Map<String, dynamic>>[];
    }
    if (raw is List) return raw.whereType<Map<String, dynamic>>().toList();
    return <Map<String, dynamic>>[];
  }

  static Map<String, dynamic> _dataMap(
    Map<String, dynamic> body,
    String fallback,
  ) {
    final data = body['data'];
    if (data is Map<String, dynamic>) return data;
    if (data is Map) {
      return data.map((key, value) => MapEntry(key.toString(), value));
    }
    throw ApiException(fallback);
  }

  /// GET /drivers — public list. Query params are always sent (the
  /// backend defaults them when absent); a 404 means the module is
  /// not deployed yet, surfaced as the plain load error.
  @override
  Future<List<DriverGuide>> getDrivers({int page = 1, int limit = 20}) async {
    final body = await _getAuthed(
      '/drivers',
      query: <String, String>{
        'page': page.toString(),
        'limit': limit.toString(),
      },
      fallback: 'Could not load drivers.',
    );
    return _itemsList(
      body['data'],
    ).map((item) => DriverGuide.fromJson(<String, dynamic>{
      ...item,
      'type': 'driver',
    })).toList();
  }

  /// GET /guides — public list.
  @override
  Future<List<DriverGuide>> getGuides({int page = 1, int limit = 20}) async {
    final body = await _getAuthed(
      '/guides',
      query: <String, String>{
        'page': page.toString(),
        'limit': limit.toString(),
      },
      fallback: 'Could not load guides.',
    );
    return _itemsList(
      body['data'],
    ).map((item) => DriverGuide.fromJson(<String, dynamic>{
      ...item,
      'type': 'guide',
    })).toList();
  }

  /// GET /drivers/:id or /guides/:id.
  @override
  Future<DriverGuide> getDriverGuide(String type, String id) async {
    final segment = type == 'guide' ? 'guides' : 'drivers';
    final body = await _getAuthed(
      '/$segment/$id',
      fallback: 'Could not load this profile.',
    );
    final data = _dataMap(body, 'Could not load this profile.');
    return DriverGuide.fromJson(<String, dynamic>{...data, 'type': type});
  }

  /// POST /drivers — creates the signed-in driver's profile
  /// (CreateDriverDto: name required; vehicle fields, rate, UPI id
  /// optional). Returns the created profile id.
  ///
  /// Self-registration (Item 2, Dec 5 2026): any signed-in user may
  /// create their own driver profile — PIN sign-in always creates a
  /// `customer` user, so the old `@Roles('driver')` gate 403d every
  /// brand-new driver. Verification stays admin-gated.
  Future<String?> createDriverProfile(
    Map<String, dynamic> body,
  ) async {
    final responseBody = await _postAuthed(
      '/drivers',
      body: body,
      fallback: 'Could not save the driver profile.',
    );
    final data = responseBody['data'];
    if (data is Map<String, dynamic>) {
      return data['id']?.toString();
    }
    return null;
  }

  /// POST /guides — creates the signed-in guide's profile
  /// (CreateGuideDto: name required; languages, areas, themes,
  /// rate, UPI id optional). Same self-registration rule as
  /// [createDriverProfile]: a fresh PIN user is `customer` and may
  /// still create their own guide profile.
  Future<String?> createGuideProfile(
    Map<String, dynamic> body,
  ) async {
    final responseBody = await _postAuthed(
      '/guides',
      body: body,
      fallback: 'Could not save the guide profile.',
    );
    final data = responseBody['data'];
    if (data is Map<String, dynamic>) {
      return data['id']?.toString();
    }
    return null;
  }

  /// POST /trips.
  @override
  Future<DriverGuideBooking> createDriverGuideBooking(
    CreateDriverGuideBookingRequest request,
  ) async {
    final body = await _postAuthed(
      '/trips',
      body: request.toJson(),
      fallback: 'Could not book this trip.',
    );
    return DriverGuideBooking.fromJson(
      _dataMap(body, 'Could not book this trip.'),
    );
  }

  /// GET /trips — role-scoped: the caller sees only their own trips.
  @override
  Future<List<DriverGuideBooking>> getMyTrips() async {
    final body = await _getAuthed(
      '/trips',
      fallback: 'Could not load your trips.',
    );
    return _itemsList(
      body['data'],
    ).map(DriverGuideBooking.fromJson).toList();
  }

  /// GET /trips/:id.
  @override
  Future<DriverGuideBooking> getTrip(String id) async {
    final body = await _getAuthed(
      '/trips/$id',
      fallback: 'Could not load this trip.',
    );
    return DriverGuideBooking.fromJson(
      _dataMap(body, 'Could not load this trip.'),
    );
  }

  /// POST /trips/:id/cancel.
  @override
  Future<DriverGuideBooking> cancelTrip(String id) async {
    final body = await _postAuthed(
      '/trips/$id/cancel',
      fallback: 'Could not cancel this trip.',
    );
    return DriverGuideBooking.fromJson(
      _dataMap(body, 'Could not cancel this trip.'),
    );
  }

  /// GET /trips/:id/location — the latest shared
  /// point, or null when the driver has not shared one yet.
  @override
  Future<LiveLocationPoint?> getTripLocation(String id) async {
    final body = await _getAuthed(
      '/trips/$id/location',
      fallback: 'Could not load the live location.',
    );
    final data = body['data'];
    if (data is! Map<String, dynamic>) return null;
    final point = LiveLocationPoint.fromJson(data);
    return point.hasPoint ? point : null;
  }

  /// POST /trips/:id/sos.
  @override
  Future<SosAlert> sendSos(String id) async {
    final body = await _postAuthed(
      '/trips/$id/sos',
      fallback: 'Could not send the SOS alert.',
    );
    return SosAlert.fromJson(_dataMap(body, 'Could not send the SOS alert.'));
  }

  /// POST /trips/:id/rate.
  @override
  Future<void> rateTrip(
    String id, {
    required int rating,
    String? text,
  }) async {
    await _postAuthed(
      '/trips/$id/rate',
      body: <String, dynamic>{'rating': rating, 'text': text},
      fallback: 'Could not save your rating.',
    );
  }

  /// GET /commissions — role-scoped: the signed-in driver/guide
  /// sees only their own rows; super admin sees all.
  @override
  Future<List<CommissionRow>> getMyCommissions() async {
    final body = await _getAuthed(
      '/commissions',
      fallback: 'Could not load your earnings.',
    );
    return _itemsList(body['data']).map(CommissionRow.fromJson).toList();
  }

  /// GET /commissions/remittances — role-scoped bare array.
  @override
  Future<List<RemittanceRow>> getMyRemittances() async {
    final body = await _getAuthed(
      '/commissions/remittances',
      fallback: 'Could not load your remittances.',
    );
    return _itemsList(body['data']).map(RemittanceRow.fromJson).toList();
  }

  /// POST /commissions/remittances.
  @override
  Future<RemittanceRow> submitRemittance({
    required String commissionId,
    required int amount,
    required String bankRef,
  }) async {
    final body = await _postAuthed(
      '/commissions/remittances',
      body: <String, dynamic>{
        'commissionId': commissionId,
        'amount': amount,
        'bankRef': bankRef,
      },
      fallback: 'Could not record the remittance.',
    );
    return RemittanceRow.fromJson(
      _dataMap(body, 'Could not record the remittance.'),
    );
  }

  /// GET /offers — public list. `repeatCustomer=true` narrows to
  /// repeat-customer offers.
  @override
  Future<List<Offer>> getOffers({bool? repeatCustomer}) async {
    final query = <String, String>{};
    if (repeatCustomer != null) {
      query['repeatCustomer'] = repeatCustomer.toString();
    }
    final body = await _getAuthed(
      '/offers',
      query: query.isEmpty ? null : query,
      fallback: 'Could not load offers.',
    );
    return _itemsList(body['data']).map(Offer.fromJson).toList();
  }

  /// Referrals: POST /loyalty/referral-code for the caller's code
  /// (created on first request, stable after) + GET /loyalty/referrals
  /// for their referral rows. There is no single /referrals/me.
  @override
  Future<ReferralInfo> getMyReferrals() async {
    final codeBody = await _postAuthed(
      '/loyalty/referral-code',
      fallback: 'Could not load your referrals.',
    );
    final codeData = _dataMap(codeBody, 'Could not load your referrals.');
    final listBody = await _getAuthed(
      '/loyalty/referrals',
      fallback: 'Could not load your referrals.',
    );
    final referrals = _itemsList(listBody['data']).map(ReferralRow.fromJson).toList();
    return ReferralInfo(
      code: codeData['code'] as String? ?? '',
      referrals: referrals,
    );
  }

  /// GET /handicrafts/stores — public list of approved stores.
  @override
  Future<List<HandicraftStore>> getStores({
    int page = 1,
    int limit = 20,
  }) async {
    final body = await _getAuthed(
      '/handicrafts/stores',
      query: <String, String>{
        'page': page.toString(),
        'limit': limit.toString(),
      },
      fallback: 'Could not load handicraft stores.',
    );
    return _itemsList(body['data']).map(HandicraftStore.fromJson).toList();
  }

  /// GET /handicrafts/stores/:id.
  @override
  Future<HandicraftStore> getStore(String id) async {
    final body = await _getAuthed(
      '/handicrafts/stores/$id',
      fallback: 'Could not load this store.',
    );
    return HandicraftStore.fromJson(
      _dataMap(body, 'Could not load this store.'),
    );
  }

  /// GET /handicrafts/stores/:id/items.
  @override
  Future<List<HandicraftItem>> getStoreItems(String storeId) async {
    final body = await _getAuthed(
      '/handicrafts/stores/$storeId/items',
      fallback: 'Could not load the items.',
    );
    return _itemsList(body['data']).map(HandicraftItem.fromJson).toList();
  }

  /// GET /handicrafts/items/:id.
  @override
  Future<HandicraftItem> getItem(String id) async {
    final body = await _getAuthed(
      '/handicrafts/items/$id',
      fallback: 'Could not load this item.',
    );
    return HandicraftItem.fromJson(
      _dataMap(body, 'Could not load this item.'),
    );
  }

  /// POST /handicrafts/discounts/:id/apply — the server needs the
  /// item price to work out the discount, and returns an apply result
  /// ({discountId, finalPrice, redemptions, ...}), not a discount row.
  /// The result is mapped back onto a PartnerDiscount (the screen only
  /// reads `redemptions` from it) so the caller's type is unchanged.
  @override
  Future<PartnerDiscount> redeemDiscount(
    String discountId, {
    required int price,
  }) async {
    final body = await _postAuthed(
      '/handicrafts/discounts/$discountId/apply',
      body: <String, dynamic>{'price': price},
      fallback: 'Could not apply the discount.',
    );
    final data = _dataMap(body, 'Could not apply the discount.');
    return PartnerDiscount.fromJson(<String, dynamic>{
      ...data,
      'id': data['discountId'],
    });
  }
}

class ApiException implements Exception {
  const ApiException(this.message);

  final String message;

  @override
  String toString() => message;
}

/// What POST /auth/register returned. Guests sign in at once
/// ([signedIn] is true); partners wait for admin approval
/// ([status] is `pending_approval`, [signedIn] is false) and cannot
/// sign in until they are approved.
class RegisterResult {
  const RegisterResult({
    required this.userId,
    required this.role,
    required this.status,
    required this.signedIn,
  });

  final String userId;
  final String role;
  final String status;
  final bool signedIn;

  bool get pendingApproval => status == 'pending_approval';
}
