import 'package:web/web.dart' as web;

/// Opens a URL in a new browser tab from this web-first PWA.
///
/// Used for links the app must NOT download or handle itself — call
/// recording playback (the .mp3 opens in the browser/player) and
/// `mailto:` support links. Same `package:web` pattern the dialler
/// already uses. Kept behind this one function so screens can inject
/// a fake opener in widget tests.
void openExternalLink(String url) {
  web.window.open(url, '_blank');
}
