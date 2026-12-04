import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import type { JwtPayload } from '../auth/jwt.strategy';
import { AuditService } from './audit.service';

/** Audit — super admin only. READ-ONLY reports; nothing here changes guards or data. */
@Controller('admin/audit')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('super_admin')
export class AuditController {
  constructor(private readonly audit: AuditService) {}

  @Get('data-health')
  async dataHealth(
    @CurrentUser() _user: JwtPayload,
  ): Promise<ReturnType<AuditService['dataHealth']>> {
    return this.audit.dataHealth();
  }

  @Get('security')
  security(@CurrentUser() _user: JwtPayload): ReturnType<AuditService['security']> {
    return this.audit.security();
  }

  @Get('worker-logs')
  async workerLogs(
    @CurrentUser() _user: JwtPayload,
    @Query('limit') limit?: string,
  ): Promise<ReturnType<AuditService['listWorkerLogs']>> {
    const parsed = limit === undefined ? 50 : parseInt(limit, 10);
    return this.audit.listWorkerLogs(Number.isNaN(parsed) ? 50 : parsed);
  }
}
