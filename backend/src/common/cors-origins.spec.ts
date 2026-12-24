import { corsOrigins } from './cors-origins';

describe('corsOrigins', () => {
  it('allows the live PWA origins (regression: false "No connection")', () => {
    const origins = corsOrigins(undefined);
    expect(origins).toContain('https://app.spghospitality.com');
    expect(origins).toContain('https://spg.deploy.auremcto.com');
  });

  it('keeps a configured APP_URL and de-duplicates', () => {
    const origins = corsOrigins('https://app.spghospitality.com');
    expect(origins.filter((o) => o === 'https://app.spghospitality.com')).toHaveLength(1);
    expect(corsOrigins('https://example.com')).toContain('https://example.com');
  });
});
