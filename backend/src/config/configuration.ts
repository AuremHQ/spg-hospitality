import { registerAs } from '@nestjs/config';

/**
 * Fail-fast configuration. Every required key is checked at boot and the
 * server refuses to start naming the missing key (blueprint §18).
 * Domain spghospitality.com is bought (Teji, Dec 4 12:40): the support /
 * receipts emails and app/api URLs below are real defaults, overridable
 * via env vars.
 */
function required(name: string): string {
  const value = process.env[name];
  if (!value) {
    throw new Error(`Missing required environment variable: ${name}`);
  }
  return value;
}

function optional(name: string, fallback: string): string {
  return process.env[name] ?? fallback;
}

export default registerAs('app', () => {
  const missing: string[] = [];
  for (const key of ['DATABASE_URL', 'REDIS_URL', 'JWT_SECRET', 'JWT_REFRESH_SECRET']) {
    if (!process.env[key]) missing.push(key);
  }
  if (missing.length > 0) {
    throw new Error(
      `Missing required environment variables: ${missing.join(', ')}. ` +
        'Copy spg-backend/.env.example to .env and fill them in.',
    );
  }
  return {
    env: optional('NODE_ENV', 'development'),
    port: parseInt(optional('PORT', '3000'), 10),
    databaseUrl: required('DATABASE_URL'),
    redisUrl: required('REDIS_URL'),
    jwtSecret: required('JWT_SECRET'),
    jwtRefreshSecret: required('JWT_REFRESH_SECRET'),
    jwtExpiresIn: optional('JWT_EXPIRES_IN', '15m'),
    jwtRefreshExpiresIn: optional('JWT_REFRESH_EXPIRES_IN', '7d'),
    otpPepper: optional('OTP_PEPPER', 'change-me-in-production'),
    // Domain spghospitality.com is BOUGHT (Teji, Dec 4 12:40) — real defaults,
    // still overridable via env vars. Blueprint §20: app + api subdomains.
    appUrl: optional('APP_URL', 'https://app.spghospitality.com'),
    apiUrl: optional('API_URL', 'https://api.spghospitality.com'),
    supportEmail: optional('SUPPORT_EMAIL', 'Sales@spghospitality.com'),
    receiptsEmail: optional('RECEIPTS_EMAIL', 'receipts@spghospitality.com'),
    supportPhone: optional('SUPPORT_PHONE', ''),
    sentryDsn: optional('SENTRY_DSN', ''),
    fcmServerKey: optional('FCM_SERVER_KEY', ''),
    smsProviderKey: optional('SMS_PROVIDER_KEY', ''),
    whatsappProviderKey: optional('WHATSAPP_PROVIDER_KEY', ''),
    emailProviderKey: optional('EMAIL_PROVIDER_KEY', ''),
    s3Bucket: optional('S3_BUCKET', ''),
    s3Region: optional('S3_REGION', 'ap-south-1'),
    telephonyProviderKey: optional('TELEPHONY_PROVIDER_KEY', ''),
    superAdminEmail: optional('SUPER_ADMIN_EMAIL', ''),
    superAdminPassword: optional('SUPER_ADMIN_PASSWORD', ''),
    // Phase 4 worker defaults — blueprint §16 Q4 (retention) and Q5
    // (table-ready countdown) are still OPEN, so these are env-overridable
    // defaults only; Teji has not decided the final numbers.
    tableReadyCountdownMinutes: parseInt(
      optional('TABLE_READY_COUNTDOWN_MINUTES', '10'),
      10,
    ),
    callRecordingRetentionDays: parseInt(
      optional('CALL_RECORDING_RETENTION_DAYS', '90'),
      10,
    ),
    bookingCreatePerUserPerHour: parseInt(
      optional('BOOKING_CREATE_PER_USER_PER_HOUR', '10'),
      10,
    ),
  };
});

export type AppConfig = ReturnType<ReturnType<typeof registerAs>>;
