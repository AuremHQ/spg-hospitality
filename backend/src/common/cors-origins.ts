// Origins allowed to call the API from a browser. The PWA is served
// from more than one host (custom domain + deploy domain); if an
// origin is missing here the browser blocks the response and the app
// shows a false "No connection" error even though the backend replied.
export const SPG_CORS_ORIGINS: readonly string[] = [
  'https://app.spghospitality.com',
  'https://spghospitality.com',
  'https://www.spghospitality.com',
  'https://admin.spghospitality.com',
  'https://www.admin.spghospitality.com',
  'https://spg.deploy.auremcto.com',
  'https://spg-admin.deploy.auremcto.com',
  'http://localhost:3000',
];

export function corsOrigins(appUrl?: string): string[] {
  return [...new Set([appUrl ?? '', ...SPG_CORS_ORIGINS].filter(Boolean))];
}