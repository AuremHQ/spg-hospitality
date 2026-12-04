import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import type { JwtPayload } from '../auth/jwt.strategy';
import type { ReportsQuery } from './reports.service';
import { ReportsService } from './reports.service';

/** Tabular reports — blueprint §14 item 11 / §10 (JSON, paginated). */
@Controller()
@UseGuards(JwtAuthGuard, RolesGuard)
export class ReportsController {
  constructor(private readonly reports: ReportsService) {}

  @Get('admin/reports/payments-per-day')
  @Roles('super_admin', 'restaurant_admin')
  async paymentsPerDay(
    @Query() query: ReportsQuery,
    @CurrentUser() user: JwtPayload,
  ): Promise<ReturnType<ReportsService['paymentsPerDay']>> {
    return this.reports.paymentsPerDay(query, user);
  }

  @Get('admin/reports/average-bill')
  @Roles('super_admin', 'restaurant_admin')
  async averageBill(
    @Query() query: ReportsQuery,
    @CurrentUser() user: JwtPayload,
  ): Promise<ReturnType<ReportsService['averageBill']>> {
    return this.reports.averageBill(query, user);
  }

  @Get('admin/reports/payment-methods')
  @Roles('super_admin', 'restaurant_admin')
  async paymentMethods(
    @Query() query: ReportsQuery,
    @CurrentUser() user: JwtPayload,
  ): Promise<ReturnType<ReportsService['paymentMethods']>> {
    return this.reports.paymentMethods(query, user);
  }

  @Get('admin/reports/disputed-payments')
  @Roles('super_admin', 'restaurant_admin')
  async disputedPayments(
    @Query() query: ReportsQuery,
    @CurrentUser() user: JwtPayload,
  ): Promise<ReturnType<ReportsService['disputedPayments']>> {
    return this.reports.disputedPayments(query, user);
  }
}
