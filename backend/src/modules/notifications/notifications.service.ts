import { Injectable, Logger, NotFoundException, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import { Notification } from '../../database/entities/notification.entity';
import { NotificationsAdminService } from './notifications-admin.service';
import { NotificationsQueue, type QueuedJob } from './notifications.queue';
import { NotificationEventBus, type NotificationEvent } from './notifications.event-bus';
import { NotificationsGateway } from './notifications.gateway';
import { FcmProvider, StubProvider, type ChannelProvider } from './providers/channel.providers';
import {
  parsePagination,
  paginate,
  offsetOf,
  type PaginatedResult,
} from '../../common/utils/pagination.util';

export interface CreateNotificationInput {
  userId: string;
  eventType: string;
  channel: 'push' | 'whatsapp' | 'sms' | 'email';
  template: string;
  vars: Record<string, string | number>;
  relatedBookingId?: string;
  relatedPaymentId?: string;
  relatedTripId?: string;
}

@Injectable()
export class NotificationsService implements OnModuleInit {
  private readonly logger = new Logger(NotificationsService.name);
  private readonly providers: Record<string, ChannelProvider>;

  constructor(
    @InjectRepository(Notification) private readonly notifications: Repository<Notification>,
    private readonly bus: NotificationEventBus,
    private readonly queue: NotificationsQueue,
    private readonly gateway: NotificationsGateway,
    configService: ConfigService,
    private readonly admin: NotificationsAdminService,
  ) {
    this.providers = {
      push: new FcmProvider(configService.get<string>('app.fcmServerKey') ?? ''),
      whatsapp: new StubProvider('whatsapp'),
      sms: new StubProvider('sms'),
      email: new StubProvider('email'),
    };
  }

  onModuleInit(): void {
    this.queue.setProcessor((job: QueuedJob) => this.processJob(job));
    this.bus.on('notification', (event: NotificationEvent) => {
      void this.handleEvent(event);
    });
  }

  /** Entry point for all §9 events: save, emit live, queue the channel send. */
  async handleEvent(event: NotificationEvent): Promise<Notification> {
    // Renders through the admin overrides, so an edited template takes effect at once.
    const message = await this.admin.effectiveText(event.template, event.vars);
    const row = this.notifications.create({
      userId: event.userId,
      eventType: event.type,
      channel: event.channel,
      template: event.template,
      message,
      status: 'queued',
      relatedBookingId: event.relatedBookingId ?? undefined,
      relatedPaymentId: event.relatedPaymentId ?? undefined,
      relatedTripId: event.relatedTripId ?? undefined,
    });
    const saved = await this.notifications.save(row);
    // Live bell + beep: socket delivery in < 1 s, deep link included.
    this.gateway.emitToUser(event.userId, {
      id: saved.id,
      eventType: event.type,
      message,
      relatedBookingId: saved.relatedBookingId,
      relatedPaymentId: saved.relatedPaymentId,
      relatedTripId: saved.relatedTripId,
      createdAt: saved.createdAt,
    });
    await this.queue.enqueue(event);
    return saved;
  }

  /** Queue worker: send one notification; returns true when delivered. */
  async processJob(job: QueuedJob): Promise<boolean> {
    const { event } = job;
    const message = await this.admin.effectiveText(event.template, event.vars);
    const provider = this.providers[event.channel];
    try {
      const result = await provider.send(event.userId, message);
      if (result.delivered) {
        await this.notifications.update(
          { userId: event.userId, eventType: event.type, status: 'queued' },
          { status: 'sent', sentAt: new Date() },
        );
        return true;
      }
      this.logger.warn(`Notification not delivered via ${event.channel} (stub or provider error)`);
      return false;
    } catch (error) {
      this.logger.error(`Notification send failed: ${(error as Error).message}`);
      return false;
    }
  }

  async listForUser(
    userId: string,
    query: Record<string, unknown>,
  ): Promise<PaginatedResult<Notification>> {
    const params = parsePagination(query);
    const [rows, total] = await this.notifications.findAndCount({
      where: { userId },
      order: { createdAt: 'DESC' },
      skip: offsetOf(params),
      take: params.limit,
    });
    return paginate(rows, total, params);
  }

  async unreadCount(userId: string): Promise<{ unread: number }> {
    // Anything not yet read counts as unread (queued / sent / delivered).
    const unread = await this.notifications.count({
      where: { userId, status: In(['queued', 'sent', 'delivered']) },
    });
    return { unread };
  }

  async markRead(userId: string, id: string): Promise<{ read: boolean }> {
    const row = await this.notifications.findOne({ where: { id, userId } });
    if (!row) throw new NotFoundException('Notification not found');
    await this.notifications.update({ id }, { status: 'read' });
    return { read: true };
  }

  async markAllRead(userId: string): Promise<{ read: number }> {
    const result = await this.notifications
      .createQueryBuilder()
      .update(Notification)
      .set({ status: 'read' })
      .where('user_id = :userId AND status IN (:...statuses)', {
        userId,
        statuses: ['queued', 'sent', 'delivered'],
      })
      .execute();
    return { read: result.affected ?? 0 };
  }

  async recordDelivery(
    notificationId: string,
    status: 'delivered' | 'read' | 'failed',
  ): Promise<{ updated: boolean }> {
    const row = await this.notifications.findOne({ where: { id: notificationId } });
    if (!row) return { updated: false };
    await this.notifications.update(
      { id: notificationId },
      { status, deliveredAt: status === 'delivered' ? new Date() : row.deliveredAt },
    );
    return { updated: true };
  }
}
