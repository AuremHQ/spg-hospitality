import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Menu } from '../../database/entities/menu.entity';
import { Offer } from '../../database/entities/offer.entity';
import { OperatingHours } from '../../database/entities/operating-hours.entity';
import { Restaurant } from '../../database/entities/restaurant.entity';
import { SetMenuDish } from '../../database/entities/set-menu-dish.entity';
import { RestaurantTable } from '../../database/entities/table.entity';
import { AuthModule } from '../auth/auth.module';
import { DiscoveryAdminController } from './discovery-admin.controller';
import { DiscoveryController } from './discovery.controller';
import { DiscoveryService } from './discovery.service';

@Module({
  imports: [
    // AuthModule provides the JWT strategy the admin JwtAuthGuard needs.
    AuthModule,
    TypeOrmModule.forFeature([
      Restaurant,
      OperatingHours,
      Menu,
      SetMenuDish,
      RestaurantTable,
      Offer,
    ]),
  ],
  controllers: [DiscoveryController, DiscoveryAdminController],
  providers: [DiscoveryService],
  exports: [DiscoveryService],
})
export class DiscoveryModule {}
