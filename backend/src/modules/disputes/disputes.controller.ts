import { Body, Controller, Get, Param, Patch, Query, UseGuards } from '@nestjs/common';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import type { JwtPayload } from '../auth/jwt.strategy';
import type { ResolveDisputeDto } from './dto/dispute.dto';
import { DisputesService } from './disputes.service';

/** Disputes — evidence only, the API never decides who is right (§6). */
@Controller()
@UseGuards(JwtAuthGuard, RolesGuard)
export class DisputesController {
  constructor(private readonly disputes: DisputesService) {}

  @Get('admin/disputes')
  @Roles('super_admin', 'restaurant_admin')
  async listDisputes(
    @CurrentUser() user: JwtPayload,
    @Query('restaurantId') restaurantId?: string,
    @Query('resolved') resolved?: string,
  ): Promise<ReturnType<DisputesService['listDisputes']>> {
    return this.disputes.listDisputes(user, { restaurantId, resolved });
  }

  @Get('admin/disputes/:id')
  @Roles('super_admin', 'restaurant_admin')
  async getDispute(
    @Param('id') id: string,
    @CurrentUser() user: JwtPayload,
  ): Promise<ReturnType<DisputesService['getDispute']>> {
    return this.disputes.getDispute(id, user);
  }

  @Patch('admin/disputes/:id/resolve')
  @Roles('super_admin')
  async resolveDispute(
    @Param('id') id: string,
    @Body() dto: ResolveDisputeDto,
    @CurrentUser() user: JwtPayload,
  ): Promise<ReturnType<DisputesService['resolveDispute']>> {
    return this.disputes.resolveDispute(id, dto, user);
  }
}
