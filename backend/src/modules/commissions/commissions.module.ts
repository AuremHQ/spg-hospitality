import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Commission } from '../../database/entities/commission.entity';
import { Remittance } from '../../database/entities/remittance.entity';
import { AuthModule } from '../auth/auth.module';
import { CommissionsController } from './commissions.controller';
import { CommissionsService } from './commissions.service';
import { RemittancesController } from './remittances.controller';

@Module({
  imports: [
    // AuthModule provides the JWT strategy the JwtAuthGuard needs.
    AuthModule,
    TypeOrmModule.forFeature([Commission, Remittance]),
  ],
  controllers: [CommissionsController, RemittancesController],
  providers: [CommissionsService],
  exports: [CommissionsService],
})
export class CommissionsModule {}
