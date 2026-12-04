import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Restaurant } from '../../database/entities/restaurant.entity';
import { Walkin } from '../../database/entities/walkin.entity';
import { AuthModule } from '../auth/auth.module';
import { WalkinsPublicController } from './walkins-public.controller';
import { WalkinsController } from './walkins.controller';
import { WalkinsService } from './walkins.service';

@Module({
  imports: [AuthModule, TypeOrmModule.forFeature([Walkin, Restaurant])],
  controllers: [WalkinsController, WalkinsPublicController],
  providers: [WalkinsService],
  exports: [WalkinsService],
})
export class WalkinsModule {}
