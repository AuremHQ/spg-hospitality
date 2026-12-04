import { Body, Controller, Get, Param, Post, UseGuards } from '@nestjs/common';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import type { JwtPayload } from '../auth/jwt.strategy';
import { CommissionsService } from './commissions.service';
import type { SubmitRemittanceDto } from './dto/commission.dto';

/** Model A remittances — driver/guide remits SPG's commission to SPG (blueprint §7). */
@Controller('commissions/remittances')
@UseGuards(JwtAuthGuard, RolesGuard)
export class RemittancesController {
  constructor(private readonly commissions: CommissionsService) {}

  @Post()
  @Roles('driver', 'guide')
  async submit(
    @Body() dto: SubmitRemittanceDto,
    @CurrentUser() user: JwtPayload,
  ): Promise<ReturnType<CommissionsService['submitRemittance']>> {
    return this.commissions.submitRemittance(dto, user);
  }

  @Get()
  @Roles('super_admin', 'driver', 'guide')
  async list(
    @CurrentUser() user: JwtPayload,
  ): Promise<ReturnType<CommissionsService['listRemittances']>> {
    return this.commissions.listRemittances(user);
  }

  @Get('overdue')
  @Roles('super_admin')
  async overdue(): Promise<ReturnType<CommissionsService['listOverdue']>> {
    return this.commissions.listOverdue();
  }

  @Post(':id/approve')
  @Roles('super_admin')
  async approve(
    @Param('id') id: string,
  ): Promise<ReturnType<CommissionsService['approveRemittance']>> {
    return this.commissions.approveRemittance(id);
  }
}
