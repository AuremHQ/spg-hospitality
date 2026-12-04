import { Body, Controller, Get, Param, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import type { JwtPayload } from '../auth/jwt.strategy';
import { CommissionsService } from './commissions.service';
import type { ListCommissionsDto, UpdateCommissionSettingsDto } from './dto/commission.dto';

/** Model A commissions — blueprint §7, §18. */
@Controller('commissions')
@UseGuards(JwtAuthGuard, RolesGuard)
export class CommissionsController {
  constructor(private readonly commissions: CommissionsService) {}

  @Get('settings')
  @Roles('super_admin')
  async getSettings(): Promise<ReturnType<CommissionsService['getSettings']>> {
    return this.commissions.getSettings();
  }

  @Patch('settings')
  @Roles('super_admin')
  async updateSettings(
    @Body() body: UpdateCommissionSettingsDto,
  ): Promise<ReturnType<CommissionsService['updateSettings']>> {
    return this.commissions.updateSettings(body.rate, body.remittancePeriod);
  }

  @Get()
  @Roles('super_admin', 'driver', 'guide')
  async list(
    @Query() query: ListCommissionsDto,
    @CurrentUser() user: JwtPayload,
  ): Promise<ReturnType<CommissionsService['listForUser']>> {
    return this.commissions.listForUser(user, query);
  }

  @Post(':id/approve')
  @Roles('super_admin')
  async approve(@Param('id') id: string): Promise<ReturnType<CommissionsService['approve']>> {
    return this.commissions.approve(id);
  }

  @Post(':id/waive')
  @Roles('super_admin')
  async waive(@Param('id') id: string): Promise<ReturnType<CommissionsService['waive']>> {
    return this.commissions.waive(id);
  }
}
