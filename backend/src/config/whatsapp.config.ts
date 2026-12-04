import { registerAs } from '@nestjs/config';

export default registerAs('whatsapp', () => ({
  // Real provider wired in Phase 4. Stub only in Phase 0.
  provider: process.env.WHATSAPP_PROVIDER ?? '',
  providerKey: process.env.WHATSAPP_PROVIDER_KEY ?? '',
  senderNumber: process.env.WHATSAPP_SENDER_NUMBER ?? '',
}));
