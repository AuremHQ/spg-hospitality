import 'dart:async';

import 'package:flutter/foundation.dart';
import 'package:socket_io_client/socket_io_client.dart' as io;

import '../models/notification_model.dart';
import 'api_service.dart';
import 'beep_service.dart';

/// Live notifications over socket.io.
///
/// Connects to the backend socket gateway with the JWT, subscribes to the
/// per-user channel `user:{id}:notifications`, and on every new
/// notification: updates the unread badge, beeps (foreground + enabled),
/// and hands the payload to the app for deep-link handling.
///
/// If the socket drops, a 30-second poll of
/// GET /notifications/unread-count keeps the badge roughly correct until
/// the socket reconnects (socket_io_client reconnects automatically).
class NotificationSocket {
  NotificationSocket._();

  static final NotificationSocket instance = NotificationSocket._();

  io.Socket? _socket;
  Timer? _pollTimer;
  bool _polling = false;

  /// Unread badge count. Widgets listen with ValueListenableBuilder.
  final ValueNotifier<int> unreadCount = ValueNotifier<int>(0);

  /// Fires for each live notification, so the app can deep-link or refresh
  /// the list when the notifications screen is open.
  final ValueNotifier<AppNotification?> latestNotification =
      ValueNotifier<AppNotification?>(null);

  bool get isConnected => _socket?.connected ?? false;

  void connect() {
    final api = ApiService.instance;
    final userId = api.userId;
    if (userId == null || userId.isEmpty) return;
    disconnect();

    final socketUrl = ApiService.baseUrl.replaceAll(
      RegExp(r'/api/v1$'),
      '',
    );
    _socket = io.io(
      socketUrl,
      io.OptionBuilder()
          .setTransports(['websocket'])
          .enableAutoConnect()
          .setAuth(<String, dynamic>{'token': api.accessToken})
          .build(),
    );

    _socket!
      ..onConnect((_) {
        _stopPolling();
        unawaited(_refreshUnreadCount());
      })
      ..onDisconnect((_) => _startPolling())
      ..onConnectError((_) => _startPolling())
      ..on('user:$userId:notifications', (dynamic data) {
        if (data is Map<String, dynamic>) {
          _handleIncoming(AppNotification.fromJson(data));
        } else if (data is Map) {
          _handleIncoming(
            AppNotification.fromJson(
              data.map((k, v) => MapEntry(k.toString(), v)),
            ),
          );
        }
      });
    _socket!.connect();
  }

  void _handleIncoming(AppNotification notification) {
    unreadCount.value += 1;
    latestNotification.value = notification;
    unawaited(BeepService.instance.playChime());
  }

  Future<void> _refreshUnreadCount() async {
    try {
      unreadCount.value = await ApiService.instance.getUnreadCount();
    } catch (_) {
      // Badge refresh is best-effort.
    }
  }

  void _startPolling() {
    if (_polling) return;
    _polling = true;
    _pollTimer = Timer.periodic(const Duration(seconds: 30), (_) {
      if (!isConnected) {
        unawaited(_refreshUnreadCount());
      }
    });
  }

  void _stopPolling() {
    _polling = false;
    _pollTimer?.cancel();
    _pollTimer = null;
  }

  void disconnect() {
    _stopPolling();
    _socket?.disconnect();
    _socket?.dispose();
    _socket = null;
  }

  void dispose() {
    disconnect();
    unreadCount.dispose();
    latestNotification.dispose();
  }
}
