/**
 * Shared design tokens — extracted from the OFFICIAL logo file
 * (spg-hospitality-logo-official.jpg, peacock, navy + gold).
 * Navy sampled from the darkest cluster (#002E50 family), gold from the
 * peacock-feather gold cluster (#B08D3E family), cream from the background.
 * One tokens file is the single source of truth; the Flutter app
 * (spg-app/lib/design_tokens.dart) mirrors these exact values.
 */
export const DesignTokens = {
  colors: {
    navy: '#002E50',
    navyDark: '#001F38',
    navyLight: '#0A4A73',
    gold: '#B08D3E',
    goldLight: '#D4AF6A',
    goldDark: '#8A6D2B',
    cream: '#FAF9F5',
    surface: '#FFFFFF',
    surfaceMuted: '#F2EFE9',
    text: '#1A2B3C',
    muted: '#6B7A8A',
    border: '#E3DDD2',
    error: '#B42318',
    success: '#1E7B4D',
  },
  spacing: { xs: 4, sm: 8, md: 16, lg: 24, xl: 32 },
  radius: { card: 12, button: 8, badge: 999 },
  button: { height: 48, minTapTarget: 48 },
  typography: {
    headingFamily: 'Georgia, "Playfair Display", serif',
    bodyFamily: 'system-ui, -apple-system, "Segoe UI", sans-serif',
  },
} as const;

export type DesignTokensType = typeof DesignTokens;
