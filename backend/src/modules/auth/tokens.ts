/** DI tokens for the auth module's stores (kept in their own file to avoid a circular import). */
export const OTP_STORE = 'OTP_STORE';
export const TOKEN_STORE = 'TOKEN_STORE';
export const REDIS_CLIENT = 'REDIS_CLIENT';
/**
 * Dedicated Redis connection for BullMQ (Queue + Worker). BullMQ requires
 * maxRetriesPerRequest: null and must NOT share the OTP/token-store client,
 * which uses maxRetriesPerRequest: 2 so auth commands fail fast when Redis
 * is down instead of hanging. Sharing one client crashed boot with
 * "BullMQ: Your redis options maxRetriesPerRequest must be null"
 * (caught by the Item 3 live boot — the app had never booted with a worker).
 */
export const BULLMQ_REDIS = 'BULLMQ_REDIS';
