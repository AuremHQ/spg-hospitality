import { Logger } from '@nestjs/common';
import { fetchWithRetry } from '../../../common/utils/http.util';

export interface SendResult {
  delivered: boolean;
  providerMessageId: string | null;
  stub: boolean;
}

export interface ChannelProvider {
  readonly channel: string;
  send(to: string, message: string): Promise<SendResult>;
}

/**
 * FCM push provider. Sends via the FCM HTTP endpoint when FCM_SERVER_KEY is
 * configured; otherwise logs and reports undelivered (stub) so Phase 0
 * works without provider keys.
 */
export class FcmProvider implements ChannelProvider {
  readonly channel = 'push';
  private readonly logger = new Logger(FcmProvider.name);

  constructor(private readonly serverKey: string) {}

  async send(to: string, message: string): Promise<SendResult> {
    if (!this.serverKey) {
      this.logger.log('FCM not configured — push queued as stub (no real push sent)');
      return { delivered: false, providerMessageId: null, stub: true };
    }
    const response = await fetchWithRetry('https://fcm.googleapis.com/fcm/send', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `key=${this.serverKey}` },
      body: JSON.stringify({ to, notification: { title: 'SPG Hospitality', body: message } }),
    });
    if (!response.ok) {
      return { delivered: false, providerMessageId: null, stub: false };
    }
    const body = (await response.json()) as { message_id?: string };
    return { delivered: true, providerMessageId: body.message_id ?? null, stub: false };
  }
}

/** Stub providers — real SMS / email / WhatsApp wiring lands in Phase 4. */
export class StubProvider implements ChannelProvider {
  private readonly logger = new Logger(StubProvider.name);
  constructor(public readonly channel: string) {}

  async send(to: string, message: string): Promise<SendResult> {
    this.logger.log(
      `[STUB ${this.channel}] to=${to.slice(0, 4)}**** len=${message.length} — provider not configured (Phase 4)`,
    );
    return { delivered: false, providerMessageId: null, stub: true };
  }
}
