import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Headers,
  Param,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { IsNotEmpty, IsOptional, IsString } from 'class-validator';
import { NotificationsService } from './notifications.service';
import type { PaginatedResult } from '../../common/utils/pagination.util';
import type { Notification } from '../../database/entities/notification.entity';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import type { JwtPayload } from '../auth/jwt.strategy';

export class DeliveryReceiptDto {
  @IsString()
  @IsNotEmpty()
  notificationId!: string;

  @IsString()
  @IsNotEmpty()
  status!: string;

  @IsOptional()
  @IsString()
  eventId?: string;
}

export class TestNotificationDto {
  @IsOptional()
  @IsString()
  message?: string;
}

@Controller('notifications')
@UseGuards(JwtAuthGuard)
export class NotificationsController {
  /** Idempotency: provider event IDs already seen (webhook retries). */
  private readonly seenEvents = new Set<string>();

  constructor(private readonly notifications: NotificationsService) {}

  @Get()
  async list(
    @CurrentUser() user: JwtPayload,
    @Query() query: Record<string, unknown>,
  ): Promise<PaginatedResult<Notification>> {
    return this.notifications.listForUser(user.sub, query);
  }

  @Get('unread-count')
  async unreadCount(@CurrentUser() user: JwtPayload): Promise<{ unread: number }> {
    return this.notifications.unreadCount(user.sub);
  }

  @Post('read-all')
  async readAll(@CurrentUser() user: JwtPayload): Promise<{ read: number }> {
    return this.notifications.markAllRead(user.sub);
  }

  @Post(':id/read')
  async markRead(
    @CurrentUser() user: JwtPayload,
    @Param('id') id: string,
  ): Promise<{ read: boolean }> {
    return this.notifications.markRead(user.sub, id);
  }

  /** Phase 0 demo: super admin fires a test notification at themselves. */
  @Post('test')
  @UseGuards(RolesGuard)
  @Roles('super_admin')
  async test(
    @CurrentUser() user: JwtPayload,
    @Body() dto: TestNotificationDto,
  ): Promise<{ sent: boolean }> {
    await this.notifications.handleEvent({
      type: 'test_notification',
      userId: user.sub,
      channel: 'push',
      template: 'test_notification',
      vars: { message: dto.message ?? 'Hello from SPG Hospitality' },
    });
    return { sent: true };
  }

  /**
   * Delivery-receipt webhook (providers call this). Idempotent: the same
   * provider event ID is processed once. If NOTIFICATION_WEBHOOK_SECRET is
   * set, the header X-Webhook-Secret must match it.
   */
  @Post('webhooks/delivery')
  async deliveryReceipt(
    @Body() dto: DeliveryReceiptDto,
    @Headers('x-webhook-secret') webhookSecret: string | undefined,
  ): Promise<{ updated: boolean; duplicate: boolean }> {
    const expected = process.env.NOTIFICATION_WEBHOOK_SECRET;
    if (expected && webhookSecret !== expected) {
      throw new BadRequestException('Invalid webhook secret');
    }
    if (dto.eventId) {
      if (this.seenEvents.has(dto.eventId)) return { updated: false, duplicate: true };
      this.seenEvents.add(dto.eventId);
    }
    if (!['delivered', 'read', 'failed'].includes(dto.status)) {
      throw new BadRequestException('status must be delivered, read or failed');
    }
    const result = await this.notifications.recordDelivery(
      dto.notificationId,
      dto.status as 'delivered' | 'read' | 'failed',
    );
    return { updated: result.updated, duplicate: false };
  }
}
