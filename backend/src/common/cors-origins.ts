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

export function corsOrigins(
  ...configured: (string | undefined)[]
): string[] {
  // Config values are string | undefined; filtering here (with a type
  // guard) keeps undefined out of the CORS origin list. Building the
  // list inline in main.ts with a ternary around a second config.get()
  // call does not narrow the type and fails the TypeScript build, which
  // left the deploy health gate waiting on a backend that never starts.
  const extra = configured.filter(
    (origin): origin is string => Boolean(origin),
  );
  return [...new Set([...extra, ...SPG_CORS_ORIGINS])];
}
