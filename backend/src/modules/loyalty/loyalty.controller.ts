import { Body, Controller, Get, Param, Post, UseGuards } from '@nestjs/common';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import type { JwtPayload } from '../auth/jwt.strategy';
import type { RecordReferralDto, RewardReferralDto } from './dto/loyalty.dto';
import { LoyaltyService } from './loyalty.service';

/** Referral-only loyalty — blueprint §14 item 12 (no points currency). */
@Controller()
@UseGuards(JwtAuthGuard, RolesGuard)
export class LoyaltyController {
  constructor(private readonly loyalty: LoyaltyService) {}

  @Post('loyalty/referral-code')
  @Roles('customer', 'restaurant_admin', 'hotel_admin', 'driver', 'guide', 'company', 'super_admin')
  async referralCode(
    @CurrentUser() user: JwtPayload,
  ): Promise<ReturnType<LoyaltyService['getOrCreateCode']>> {
    return this.loyalty.getOrCreateCode(user.sub);
  }

  @Post('loyalty/referrals/record')
  @Roles('customer', 'restaurant_admin', 'hotel_admin', 'driver', 'guide', 'company', 'super_admin')
  async recordReferral(
    @Body() dto: RecordReferralDto,
    @CurrentUser() user: JwtPayload,
  ): Promise<ReturnType<LoyaltyService['recordReferral']>> {
    return this.loyalty.recordReferral(dto, user);
  }

  @Get('loyalty/referrals')
  @Roles('customer', 'restaurant_admin', 'hotel_admin', 'driver', 'guide', 'company', 'super_admin')
  async listMine(
    @CurrentUser() user: JwtPayload,
  ): Promise<ReturnType<LoyaltyService['listMine']>> {
    return this.loyalty.listMine(user.sub);
  }

  @Get('admin/referrals')
  @Roles('super_admin')
  async listAll(
    @CurrentUser() user: JwtPayload,
  ): Promise<ReturnType<LoyaltyService['listAll']>> {
    return this.loyalty.listAll(user);
  }

  @Post('admin/referrals/:id/reward')
  @Roles('super_admin')
  async rewardReferral(
    @Param('id') id: string,
    @Body() dto: RewardReferralDto,
    @CurrentUser() user: JwtPayload,
  ): Promise<ReturnType<LoyaltyService['rewardReferral']>> {
    return this.loyalty.rewardReferral(id, dto, user);
  }
}
