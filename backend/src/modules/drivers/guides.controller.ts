import { Body, Controller, Get, Param, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { OptionalJwtAuthGuard } from '../../common/guards/optional-jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import type { JwtPayload } from '../auth/jwt.strategy';
import { DriversService } from './drivers.service';
import {
  CreateGuideDto,
  RejectDriverDto,
  UpdateGuideDto,
  VerifyDriverDto,
} from './dto/driver.dto';

/** Guide profiles — blueprint §7, §11. */
@Controller('guides')
@UseGuards(JwtAuthGuard, RolesGuard)
export class GuidesController {
  constructor(private readonly drivers: DriversService) {}

  /**
   * A guide creates their own profile (one per user). Same
   * self-registration fix as drivers (Item 2, Dec 5 2026): OTP
   * sign-in creates a `customer` user, so requiring the `guide`
   * role 403s every brand-new guide. Verification stays admin-gated.
   */
  @Post()
  @Roles('customer', 'guide')
  async create(
    @Body() dto: CreateGuideDto,
    @CurrentUser() user: JwtPayload,
  ): Promise<ReturnType<DriversService['createGuide']>> {
    return this.drivers.createGuide(dto, user);
  }

  @Get()
  @UseGuards(OptionalJwtAuthGuard)
  async list(
    @Query() query: Record<string, unknown>,
    @CurrentUser() user?: JwtPayload,
  ): Promise<ReturnType<DriversService['listGuides']>> {
    return this.drivers.listGuides(query, user ?? null);
  }

  @Get(':id')
  @UseGuards(OptionalJwtAuthGuard)
  async get(
    @Param('id') id: string,
    @CurrentUser() user?: JwtPayload,
  ): Promise<ReturnType<DriversService['getGuide']>> {
    return this.drivers.getGuide(id, user ?? null);
  }

  @Patch(':id')
  @Roles('customer', 'guide', 'super_admin')
  async update(
    @Param('id') id: string,
    @Body() dto: UpdateGuideDto,
    @CurrentUser() user: JwtPayload,
  ): Promise<ReturnType<DriversService['updateGuide']>> {
    return this.drivers.updateGuide(id, dto, user);
  }

  @Post(':id/verify')
  @Roles('super_admin')
  async verify(
    @Param('id') id: string,
    @Body() dto: VerifyDriverDto,
  ): Promise<ReturnType<DriversService['verifyGuide']>> {
    return this.drivers.verifyGuide(id, dto);
  }

  @Post(':id/suspend')
  @Roles('super_admin')
  async suspend(@Param('id') id: string): Promise<ReturnType<DriversService['suspendGuide']>> {
    return this.drivers.suspendGuide(id);
  }

  @Post(':id/reinstate')
  @Roles('super_admin')
  async reinstate(@Param('id') id: string): Promise<ReturnType<DriversService['reinstateGuide']>> {
    return this.drivers.reinstateGuide(id);
  }

  @Post(':id/reject')
  @Roles('super_admin')
  async reject(
    @Param('id') id: string,
    @Body() dto: RejectDriverDto,
  ): Promise<ReturnType<DriversService['rejectGuide']>> {
    return this.drivers.rejectGuide(id, dto);
  }
}
