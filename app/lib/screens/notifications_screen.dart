import 'package:flutter/material.dart';

import '../design_tokens.dart';
import '../models/notification_model.dart';
import '../services/api_service.dart';
import '../services/beep_service.dart';
import '../services/notification_socket.dart';
import '../widgets/state_views.dart';

/// Notifications list, loaded from GET /notifications.
/// Tapping a notification marks it read and — for booking / payment /
/// trip / review links — shows a placeholder: those detail screens open
/// in a later phase. The beep on/off switch lives in the settings row
/// at the top of this screen.
class NotificationsScreen extends StatefulWidget {
  const NotificationsScreen({super.key});

  @override
  State<NotificationsScreen> createState() => _NotificationsScreenState();
}

class _NotificationsScreenState extends State<NotificationsScreen> {
  List<AppNotification> _items = [];
  bool _loading = true;
  String? _error;
  bool _markingAll = false;
  bool _beepEnabled = true;

  @override
  void initState() {
    super.initState();
    _load();
    _beepEnabled = BeepService.instance.enabled;
    NotificationSocket.instance.latestNotification.addListener(_onLive);
  }

  @override
  void dispose() {
    NotificationSocket.instance.latestNotification.removeListener(_onLive);
    super.dispose();
  }

  void _onLive() {
    // A new notification arrived while this screen is open — refresh.
    if (mounted) _load(silent: true);
  }

  Future<void> _load({bool silent = false}) async {
    if (!silent) {
      setState(() {
        _loading = true;
        _error = null;
      });
    }
    try {
      final items = await ApiService.instance.getNotifications();
      if (!mounted) return;
      setState(() {
        _items = items;
        _loading = false;
        _error = null;
      });
    } on ApiException catch (e) {
      if (!mounted) return;
      if (e.message.contains('session expired')) {
        Navigator.of(context).pushReplacementNamed('/signin');
        return;
      }
      setState(() {
        _loading = false;
        _error = e.message;
      });
    } on Object {
      if (!mounted) return;
      setState(() {
        _loading = false;
        _error = 'No connection. Check your internet and try again.';
      });
    }
  }

  Future<void> _markRead(AppNotification item) async {
    if (item.isRead) {
      _showDeepLinkPlaceholder(item);
      return;
    }
    try {
      await ApiService.instance.markNotificationRead(item.id);
      if (!mounted) return;
      setState(() {
        _items = _items
            .map((n) => n.id == item.id ? n.copyWith(isRead: true) : n)
            .toList();
      });
      final socket = NotificationSocket.instance;
      if (socket.unreadCount.value > 0) socket.unreadCount.value -= 1;
    } catch (_) {
      // Mark-read failure is non-fatal; the item stays unread.
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(content: Text('Could not mark as read.')),
        );
      }
    }
    _showDeepLinkPlaceholder(item);
  }

  void _showDeepLinkPlaceholder(AppNotification item) {
    final type = item.linkType;
    if (type == null || type.isEmpty) return;
    const known = {'booking', 'payment', 'trip', 'review'};
    if (!known.contains(type)) return;
    final label = type[0].toUpperCase() + type.substring(1);
    showDialog<void>(
      context: context,
      builder: (context) => AlertDialog(
        content: EmptyView(
          title: '$label details — coming in a later phase',
          message:
              'This notification links to a $type, which opens in its own '
              'screen once that feature is built.',
          icon: Icons.hourglass_empty,
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.of(context).pop(),
            child: const Text('OK'),
          ),
        ],
      ),
    );
  }

  Future<void> _markAllRead() async {
    setState(() => _markingAll = true);
    try {
      final ok = await ApiService.instance.markAllRead();
      if (!ok) {
        // Backend has no read-all endpoint — mark one by one.
        for (final item in _items.where((n) => !n.isRead)) {
          try {
            await ApiService.instance.markNotificationRead(item.id);
          } catch (_) {
            // Continue with the rest.
          }
        }
      }
      if (!mounted) return;
      setState(() {
        _items = _items.map((n) => n.copyWith(isRead: true)).toList();
      });
      NotificationSocket.instance.unreadCount.value = 0;
    } finally {
      if (mounted) setState(() => _markingAll = false);
    }
  }

  Future<void> _toggleBeep(bool value) async {
    await BeepService.instance.setEnabled(value);
    setState(() => _beepEnabled = value);
    if (value) {
      // Confirm the switch works — user gesture, so audio is unlocked.
      BeepService.instance.unlock();
      await BeepService.instance.playChime();
    }
  }

  String _timeAgo(DateTime when) {
    final diff = DateTime.now().difference(when);
    if (diff.inMinutes < 1) return 'Just now';
    if (diff.inMinutes < 60) return '${diff.inMinutes}m ago';
    if (diff.inHours < 24) return '${diff.inHours}h ago';
    if (diff.inDays < 7) return '${diff.inDays}d ago';
    const months = [
      'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
      'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
    ];
    return '${when.day} ${months[when.month - 1]} ${when.year}';
  }

  @override
  Widget build(BuildContext context) {
    final unread = _items.where((n) => !n.isRead).length;
    return Scaffold(
      appBar: AppBar(
        title: const Text('Notifications'),
        actions: [
          if (unread > 0)
            TextButton(
              onPressed: _markingAll ? null : _markAllRead,
              child: Text(
                _markingAll ? 'Marking…' : 'Mark all read',
                style: const TextStyle(color: SpgTokens.surface),
              ),
            ),
        ],
      ),
      body: Column(
        children: [
          Container(
            padding: const EdgeInsets.symmetric(
              horizontal: SpgTokens.margin,
              vertical: 4,
            ),
            decoration: const BoxDecoration(
              color: SpgTokens.surface,
              border: Border(
                bottom: BorderSide(color: Color(0xFFE8E2D5)),
              ),
            ),
            child: Row(
              children: [
                const Icon(
                  Icons.notifications_active_outlined,
                  color: SpgTokens.navy,
                ),
                const SizedBox(width: SpgTokens.gapSmall),
                const Expanded(
                  child: Text('Notification sound', style: SpgTokens.body),
                ),
                Switch(
                  value: _beepEnabled,
                  activeColor: SpgTokens.navy,
                  onChanged: _toggleBeep,
                ),
              ],
            ),
          ),
          Expanded(child: _buildBody()),
        ],
      ),
    );
  }

  Widget _buildBody() {
    if (_loading) return const LoadingSkeleton();
    if (_error != null) {
      return ErrorView(message: _error!, onRetry: () => _load());
    }
    if (_items.isEmpty) {
      return const EmptyView(
        title: 'No notifications yet',
        message:
            'When something happens with your bookings or payments, '
            'it will show up here.',
        icon: Icons.notifications_none_outlined,
      );
    }
    return RefreshIndicator(
      onRefresh: () => _load(),
      color: SpgTokens.navy,
      child: ListView.builder(
        padding: const EdgeInsets.all(SpgTokens.margin),
        itemCount: _items.length,
        itemBuilder: (context, index) {
          final item = _items[index];
          return Container(
            margin: const EdgeInsets.only(bottom: SpgTokens.gapSmall),
            decoration: SpgTokens.cardDecoration,
            child: ListTile(
              contentPadding: const EdgeInsets.symmetric(
                horizontal: SpgTokens.margin,
                vertical: 4,
              ),
              leading: CircleAvatar(
                backgroundColor:
                    item.isRead ? const Color(0xFFF0EDE4) : SpgTokens.navy,
                child: Icon(
                  Icons.notifications_outlined,
                  color: item.isRead ? SpgTokens.muted : SpgTokens.goldLight,
                ),
              ),
              title: Text(
                item.title,
                style: SpgTokens.body.copyWith(
                  fontWeight:
                      item.isRead ? FontWeight.w400 : FontWeight.w700,
                ),
              ),
              subtitle: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(item.body, style: SpgTokens.bodyMuted),
                  const SizedBox(height: 4),
                  Text(_timeAgo(item.createdAt), style: SpgTokens.caption),
                ],
              ),
              trailing: item.isRead
                  ? null
                  : Container(
                      width: 10,
                      height: 10,
                      decoration: const BoxDecoration(
                        color: SpgTokens.gold,
                        shape: BoxShape.circle,
                      ),
                    ),
              onTap: () => _markRead(item),
            ),
          );
        },
      ),
    );
  }
}
