import { Injectable, Logger } from '@nestjs/common';
import { EventEmitter } from 'events';

export interface NotificationEvent {
  type: string;
  userId: string;
  channel: 'push' | 'whatsapp' | 'sms' | 'email';
  template: string;
  vars: Record<string, string | number>;
  relatedBookingId?: string;
  relatedPaymentId?: string;
  relatedTripId?: string;
}

/**
 * In-process event bus (blueprint §9): a database change fires an event,
 * the notification service listens. The DB change and the notification are
 * separate — a failed notification never loses the booking.
 */
@Injectable()
export class NotificationEventBus extends EventEmitter {
  private readonly logger = new Logger(NotificationEventBus.name);

  emitEvent(event: NotificationEvent): void {
    this.logger.log(`event ${event.type} for user ${event.userId} via ${event.channel}`);
    this.emit('notification', event);
  }
}
