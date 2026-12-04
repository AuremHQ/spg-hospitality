import { Body, Controller, Get, Param, Patch, UseGuards } from '@nestjs/common';
import { IsInt, IsOptional, IsString, MaxLength, Min } from 'class-validator';
import { Roles } from '../../common/decorators/roles.decorator';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import {
  NotificationsAdminService,
  type BudgetsView,
  type TemplateView,
} from './notifications-admin.service';

export class UpdateTemplateDto {
  @IsString()
  @MaxLength(2000)
  text!: string;
}

export class UpdateBudgetsDto {
  @IsOptional()
  @IsInt()
  @Min(0)
  whatsappMonthly?: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  smsMonthly?: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  pushMonthly?: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  emailMonthly?: number;
}

/** Notification templates + budgets admin — blueprint §10, super admin only. */
@Controller()
@UseGuards(JwtAuthGuard, RolesGuard)
export class NotificationsAdminController {
  constructor(private readonly admin: NotificationsAdminService) {}

  @Get('admin/notifications/templates')
  @Roles('super_admin')
  async listTemplates(): Promise<TemplateView[]> {
    return this.admin.listTemplates();
  }

  @Patch('admin/notifications/templates/:key')
  @Roles('super_admin')
  async updateTemplate(
    @Param('key') key: string,
    @Body() dto: UpdateTemplateDto,
  ): Promise<TemplateView> {
    return this.admin.updateTemplate(key, dto.text);
  }

  @Get('admin/notifications/budgets')
  @Roles('super_admin')
  async getBudgets(): Promise<BudgetsView> {
    return this.admin.getBudgets();
  }

  @Patch('admin/notifications/budgets')
  @Roles('super_admin')
  async updateBudgets(@Body() dto: UpdateBudgetsDto): Promise<BudgetsView> {
    return this.admin.updateBudgets(dto);
  }
}
