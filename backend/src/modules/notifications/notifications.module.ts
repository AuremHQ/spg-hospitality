import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import Redis from 'ioredis';
import { Notification } from '../../database/entities/notification.entity';
import { NotificationBudget } from '../../database/entities/notification-budget.entity';
import { NotificationTemplateOverride } from '../../database/entities/notification-template-override.entity';
import { AuthModule } from '../auth/auth.module';
import { NotificationsAdminController } from './notifications-admin.controller';
import { NotificationsAdminService } from './notifications-admin.service';
import { NotificationsController } from './notifications.controller';
import { NotificationsService } from './notifications.service';
import { NotificationsGateway } from './notifications.gateway';
import { NotificationEventBus } from './notifications.event-bus';
import { NotificationsQueue } from './notifications.queue';
import { REDIS_CLIENT } from '../auth/tokens';

@Module({
  imports: [
    TypeOrmModule.forFeature([Notification, NotificationTemplateOverride, NotificationBudget]),
    AuthModule,
  ],
  controllers: [NotificationsController, NotificationsAdminController],
  providers: [
    NotificationEventBus,
    NotificationsGateway,
    {
      provide: NotificationsQueue,
      inject: [REDIS_CLIENT],
      useFactory: (redis: Redis | null): NotificationsQueue => new NotificationsQueue(redis),
    },
    NotificationsService,
    NotificationsAdminService,
  ],
  exports: [
    NotificationsService,
    NotificationsAdminService,
    NotificationEventBus,
    NotificationsGateway,
    NotificationsQueue,
  ],
})
export class NotificationsModule {}
