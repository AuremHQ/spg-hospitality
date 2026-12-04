import 'package:flutter/material.dart';

/// Design tokens extracted from the official SPG peacock logo.
/// Use ONLY these values for colours, spacing and type — do not invent new
/// brand colours elsewhere in the app.
class SpgTokens {
  SpgTokens._();

  // --- Colours ---
  static const Color navy = Color(0xFF002E50); // primary
  static const Color navyDark = Color(0xFF001F38);
  static const Color gold = Color(0xFFB08D3E); // accent
  static const Color goldLight = Color(0xFFD4AF6A);
  static const Color cream = Color(0xFFFAF9F5); // app background
  static const Color surface = Color(0xFFFFFFFF);
  static const Color text = Color(0xFF1A2B3C);
  static const Color muted = Color(0xFF6B7A8A);
  static const Color error = Color(0xFFB42318);
  static const Color success = Color(0xFF1E7B4D);

  // --- Spacing ---
  static const double margin = 16.0;
  static const double cardRadius = 12.0;
  static const double buttonHeight = 48.0;
  static const double gapSmall = 8.0;
  static const double gapMedium = 16.0;
  static const double gapLarge = 24.0;

  // --- Text styles ---
  // Serif headings (Georgia on web; Playfair Display if the host page loads
  // it). Sans body uses the system font stack.
  static const String headingFontFamily = 'Georgia';
  static const String bodyFontFamily = 'system-ui';

  static const TextStyle headingLarge = TextStyle(
    fontFamily: headingFontFamily,
    fontSize: 28,
    fontWeight: FontWeight.w700,
    color: text,
    height: 1.2,
  );

  static const TextStyle headingMedium = TextStyle(
    fontFamily: headingFontFamily,
    fontSize: 20,
    fontWeight: FontWeight.w700,
    color: text,
    height: 1.25,
  );

  static const TextStyle headingSmall = TextStyle(
    fontFamily: headingFontFamily,
    fontSize: 17,
    fontWeight: FontWeight.w700,
    color: text,
    height: 1.3,
  );

  static const TextStyle body = TextStyle(
    fontSize: 15,
    fontWeight: FontWeight.w400,
    color: text,
    height: 1.45,
  );

  static const TextStyle bodyMuted = TextStyle(
    fontSize: 14,
    fontWeight: FontWeight.w400,
    color: muted,
    height: 1.45,
  );

  static const TextStyle buttonLabel = TextStyle(
    fontSize: 16,
    fontWeight: FontWeight.w600,
    color: surface,
  );

  static const TextStyle caption = TextStyle(
    fontSize: 12,
    fontWeight: FontWeight.w400,
    color: muted,
    height: 1.4,
  );

  // --- Shared decorations ---
  static BoxDecoration cardDecoration = BoxDecoration(
    color: surface,
    borderRadius: BorderRadius.circular(cardRadius),
    border: Border.all(color: const Color(0xFFE8E2D5)),
    boxShadow: const [
      BoxShadow(
        color: Color(0x14002E50),
        blurRadius: 8,
        offset: Offset(0, 2),
      ),
    ],
  );

  static ThemeData theme = ThemeData(
    useMaterial3: true,
    scaffoldBackgroundColor: cream,
    primaryColor: navy,
    colorScheme: const ColorScheme.light(
      primary: navy,
      secondary: gold,
      surface: surface,
      error: error,
    ),
    appBarTheme: const AppBarTheme(
      backgroundColor: navy,
      foregroundColor: surface,
      elevation: 0,
      centerTitle: false,
      titleTextStyle: TextStyle(
        fontFamily: headingFontFamily,
        fontSize: 20,
        fontWeight: FontWeight.w700,
        color: surface,
      ),
    ),
    elevatedButtonTheme: ElevatedButtonThemeData(
      style: ElevatedButton.styleFrom(
        backgroundColor: navy,
        foregroundColor: surface,
        minimumSize: const Size.fromHeight(buttonHeight),
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.circular(cardRadius),
        ),
        textStyle: buttonLabel,
      ),
    ),
    textButtonTheme: TextButtonThemeData(
      style: TextButton.styleFrom(foregroundColor: navy),
    ),
    inputDecorationTheme: InputDecorationTheme(
      filled: true,
      fillColor: surface,
      contentPadding: const EdgeInsets.symmetric(
        horizontal: margin,
        vertical: 14,
      ),
      border: OutlineInputBorder(
        borderRadius: BorderRadius.circular(cardRadius),
        borderSide: const BorderSide(color: Color(0xFFD8DEE4)),
      ),
      enabledBorder: OutlineInputBorder(
        borderRadius: BorderRadius.circular(cardRadius),
        borderSide: const BorderSide(color: Color(0xFFD8DEE4)),
      ),
      focusedBorder: OutlineInputBorder(
        borderRadius: BorderRadius.circular(cardRadius),
        borderSide: const BorderSide(color: navy, width: 2),
      ),
      errorBorder: OutlineInputBorder(
        borderRadius: BorderRadius.circular(cardRadius),
        borderSide: const BorderSide(color: error),
      ),
    ),
  );
}
