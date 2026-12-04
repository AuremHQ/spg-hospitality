import { Logger } from '@nestjs/common';

/** Injection token for the telephony provider. */
export const TELEPHONY_PROVIDER = 'TELEPHONY_PROVIDER';

export interface InitiateCallResult {
  /** True only when a real provider (Exotel/Twilio) is configured. */
  providerAvailable: boolean;
  providerCallId: string | null;
  /** Null from the stub — no recording exists until a real provider is live. */
  recordingUrl: string | null;
}

export interface TelephonyProvider {
  readonly name: string;
  readonly providerAvailable: boolean;
  initiateCall(pooledNumber: string, destinationNumber: string): Promise<InitiateCallResult>;
}

/**
 * Stub telephony provider — Phase 0 SMS-stub pattern (blueprint §5).
 * No real network calls, no signups: the Exotel account / KYC is Teji's
 * job and is not started. Until TELEPHONY_PROVIDER + TELEPHONY_PROVIDER_KEY
 * are configured, providerAvailable is false and callers use the fallback
 * direct number. A real Exotel/Twilio provider replaces this class.
 */
export class StubTelephonyProvider implements TelephonyProvider {
  readonly name = 'stub';
  readonly providerAvailable: boolean;
  private readonly logger = new Logger(StubTelephonyProvider.name);

  constructor(providerConfigured: boolean) {
    this.providerAvailable = providerConfigured;
  }

  async initiateCall(pooledNumber: string, destinationNumber: string): Promise<InitiateCallResult> {
    this.logger.log(
      `[STUB telephony] pooled=${pooledNumber} dest=****${destinationNumber.slice(-2)} — provider not configured, use fallback direct number`,
    );
    return { providerAvailable: false, providerCallId: null, recordingUrl: null };
  }
}
