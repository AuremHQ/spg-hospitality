import { Body, Controller, Get, Param, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { OptionalJwtAuthGuard } from '../../common/guards/optional-jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import type { JwtPayload } from '../auth/jwt.strategy';
import { DriversService } from './drivers.service';
import {
  CreateDriverDto,
  RejectDriverDto,
  UpdateDriverDto,
  VerifyDriverDto,
} from './dto/driver.dto';

/** Driver profiles — blueprint §7, §11. */
@Controller('drivers')
@UseGuards(JwtAuthGuard, RolesGuard)
export class DriversController {
  constructor(private readonly drivers: DriversService) {}

  /**
   * A driver creates their own profile (one per user). Any signed-in
   * user may self-register: OTP sign-in always creates a `customer`
   * user, so requiring the `driver` role here 403s every brand-new
   * driver (Item 2 fix, Dec 5 2026). The role is NOT the gate —
   * verification is: the profile stays unverified until a super
   * admin checks the documents, and only verified profiles are
   * listed or bookable.
   */
  @Post()
  @Roles('customer', 'driver')
  async create(
    @Body() dto: CreateDriverDto,
    @CurrentUser() user: JwtPayload,
  ): Promise<ReturnType<DriversService['createDriver']>> {
    return this.drivers.createDriver(dto, user);
  }

  @Get()
  @UseGuards(OptionalJwtAuthGuard)
  async list(
    @Query() query: Record<string, unknown>,
    @CurrentUser() user?: JwtPayload,
  ): Promise<ReturnType<DriversService['listDrivers']>> {
    return this.drivers.listDrivers(query, user ?? null);
  }

  @Get(':id')
  @UseGuards(OptionalJwtAuthGuard)
  async get(
    @Param('id') id: string,
    @CurrentUser() user?: JwtPayload,
  ): Promise<ReturnType<DriversService['getDriver']>> {
    return this.drivers.getDriver(id, user ?? null);
  }

  @Patch(':id')
  @Roles('customer', 'driver', 'super_admin')
  async update(
    @Param('id') id: string,
    @Body() dto: UpdateDriverDto,
    @CurrentUser() user: JwtPayload,
  ): Promise<ReturnType<DriversService['updateDriver']>> {
    return this.drivers.updateDriver(id, dto, user);
  }

  @Post(':id/verify')
  @Roles('super_admin')
  async verify(
    @Param('id') id: string,
    @Body() dto: VerifyDriverDto,
  ): Promise<ReturnType<DriversService['verifyDriver']>> {
    return this.drivers.verifyDriver(id, dto);
  }

  @Post(':id/suspend')
  @Roles('super_admin')
  async suspend(@Param('id') id: string): Promise<ReturnType<DriversService['suspendDriver']>> {
    return this.drivers.suspendDriver(id);
  }

  @Post(':id/reinstate')
  @Roles('super_admin')
  async reinstate(@Param('id') id: string): Promise<ReturnType<DriversService['reinstateDriver']>> {
    return this.drivers.reinstateDriver(id);
  }

  @Post(':id/reject')
  @Roles('super_admin')
  async reject(
    @Param('id') id: string,
    @Body() dto: RejectDriverDto,
  ): Promise<ReturnType<DriversService['rejectDriver']>> {
    return this.drivers.rejectDriver(id, dto);
  }
}
