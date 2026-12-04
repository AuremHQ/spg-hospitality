import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { HandicraftItem } from '../../database/entities/handicraft-item.entity';
import { HandicraftStore } from '../../database/entities/handicraft-store.entity';
import { PartnerDiscount } from '../../database/entities/partner-discount.entity';
import { AuthModule } from '../auth/auth.module';
import { HandicraftsController } from './handicrafts.controller';
import { HandicraftsService } from './handicrafts.service';

@Module({
  imports: [
    AuthModule,
    TypeOrmModule.forFeature([HandicraftStore, HandicraftItem, PartnerDiscount]),
  ],
  controllers: [HandicraftsController],
  providers: [HandicraftsService],
  exports: [HandicraftsService],
})
export class HandicraftsModule {}
