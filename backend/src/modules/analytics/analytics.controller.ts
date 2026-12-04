import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import type { JwtPayload } from '../auth/jwt.strategy';
import type { AnalyticsQuery } from './analytics.service';
import { AnalyticsService } from './analytics.service';

/** Analytics dashboard — blueprint §14 item 13 (read-only aggregates). */
@Controller()
@UseGuards(JwtAuthGuard, RolesGuard)
export class AnalyticsController {
  constructor(private readonly analytics: AnalyticsService) {}

  @Get('admin/analytics/overview')
  @Roles('super_admin', 'restaurant_admin')
  async overview(
    @Query() query: AnalyticsQuery,
    @CurrentUser() user: JwtPayload,
  ): Promise<ReturnType<AnalyticsService['getOverview']>> {
    return this.analytics.getOverview(query, user);
  }
}
