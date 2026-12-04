import 'package:web/web.dart' as web;

/// Dials a phone number from this web-first PWA.
///
/// The app has no dialler dependency (no url_launcher) — the same
/// `package:web` pattern the booking screen already uses for Google
/// Maps directions. `tel:` hands the number to the device's phone app.
/// Kept behind this one function (and injectable in widgets) so tests
/// can assert the exact number dialled without opening a dialler.
void dialTel(String number) {
  web.window.open('tel:$number', '_self');
}
