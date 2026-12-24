import { Body, Controller, Get, Param, Post, Query, UseGuards } from '@nestjs/common';
import { Roles } from '../../common/decorators/roles.decorator';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { RejectDto } from '../discovery/dto/reject.dto';
import { AdminResetPinDto } from '../auth/dto/auth.dto';
import { AuthService } from '../auth/auth.service';
import { UsersService } from './users.service';

/**
 * Partner approval queue — super_admin only (Phase 0 JWT + RolesGuard).
 * Mirrors the restaurant approve/reject pattern in
 * DiscoveryAdminController (same guards, same POST approve/reject
 * shape, same "log the reason" reject).
 *
 * Partners (driver/guide/company) register with a PIN and wait here
 * as `pending_approval` until SPG checks their details (licence,
 * vehicle, phone, bank/UPI) and approves them. Approval also creates
 * the driver/guide profile row from the details stored at
 * registration, so the partner can be listed and booked once their
 * profile itself is verified.
 */
@Controller('admin')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('super_admin')
export class UsersAdminController {
  constructor(
    private readonly users: UsersService,
    private readonly auth: AuthService,
  ) {}

  @Get('users')
  async listUsers(
    @Query('role') role?: string,
    @Query('status') status?: string,
  ): Promise<ReturnType<UsersService['listAllUsersForAdmin']>> {
    return this.users.listAllUsersForAdmin(role, status);
  }

  @Get('partners')
  async listPartners(
    @Query('status') status?: string,
  ): Promise<ReturnType<UsersService['listPartnersForAdmin']>> {
    return this.users.listPartnersForAdmin(status);
  }

  @Post('partners/:id/approve')
  async approvePartner(
    @Param('id') id: string,
  ): Promise<ReturnType<UsersService['approvePartner']>> {
    return this.users.approvePartner(id);
  }

  @Post('partners/:id/reject')
  async rejectPartner(
    @Param('id') id: string,
    @Body() body: RejectDto,
  ): Promise<ReturnType<UsersService['rejectPartner']>> {
    return this.users.rejectPartner(id, body.reason);
  }

  /**
   * Reset a user's PIN. The admin verifies identity by calling the
   * registered number first, then sets a new PIN here — no OTP
   * anywhere in this flow. Also clears any lock and the failed-
   * attempt counter.
   */
  @Post('partners/:id/reset-pin')
  async resetPartnerPin(
    @Param('id') id: string,
    @Body() dto: AdminResetPinDto,
  ): Promise<ReturnType<AuthService['adminResetPin']>> {
    return this.auth.adminResetPin(id, dto);
  }
}
