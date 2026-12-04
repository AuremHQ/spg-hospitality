/// A single notification as returned by GET /notifications.
/// Field names follow the backend Notifications table (Section 11 of the
/// blueprint). `linkType` is one of booking / payment / trip / review (or
/// null for plain announcements); deep-links open in a later phase.
class AppNotification {
  const AppNotification({
    required this.id,
    required this.title,
    required this.body,
    required this.isRead,
    required this.createdAt,
    this.linkType,
    this.linkId,
  });

  factory AppNotification.fromJson(Map<String, dynamic> json) {
    return AppNotification(
      id: json['id']?.toString() ?? '',
      title: json['title'] as String? ?? '',
      body: json['body'] as String? ?? json['message'] as String? ?? '',
      isRead: json['isRead'] as bool? ?? json['read'] as bool? ?? false,
      createdAt: DateTime.tryParse(json['createdAt'] as String? ?? '') ??
          DateTime.now(),
      linkType: json['linkType'] as String?,
      linkId: json['linkId']?.toString(),
    );
  }

  final String id;
  final String title;
  final String body;
  final bool isRead;
  final DateTime createdAt;
  final String? linkType;
  final String? linkId;

  AppNotification copyWith({bool? isRead}) {
    return AppNotification(
      id: id,
      title: title,
      body: body,
      isRead: isRead ?? this.isRead,
      createdAt: createdAt,
      linkType: linkType,
      linkId: linkId,
    );
  }
}
