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

  it('accepts app + admin URLs and drops undefined config values', () => {
    // Regression (deploy 60c77f2): main.ts built the origin list inline
    // with config.get() inside a ternary, so the array was typed
    // (string | undefined)[] and `nest build` failed with TS2322. The
    // backend never started and the deploy health gate hung.
    const origins = corsOrigins(undefined, undefined);
    expect(origins).not.toContain(undefined);
    expect(origins).toContain('https://admin.spghospitality.com');
    expect(
      corsOrigins('https://app.example.com', 'https://admin.example.com'),
    ).toEqual(
      expect.arrayContaining([
        'https://app.example.com',
        'https://admin.example.com',
      ]),
    );
  });
});
