import { registerAs } from '@nestjs/config';

export default registerAs('telephony', () => ({
  // Provider picked in Phase 3 (Exotel or Twilio). No calls in Phase 0.
  provider: process.env.TELEPHONY_PROVIDER ?? '',
  providerKey: process.env.TELEPHONY_PROVIDER_KEY ?? '',
  supportNumber: process.env.SUPPORT_PHONE ?? '',
}));
