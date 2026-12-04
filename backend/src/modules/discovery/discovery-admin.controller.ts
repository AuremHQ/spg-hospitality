import { Body, Controller, Get, Param, Post, Query, UseGuards } from '@nestjs/common';
import { Roles } from '../../common/decorators/roles.decorator';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { DiscoveryService } from './discovery.service';
import type { RejectDto } from './dto/reject.dto';

/**
 * Admin approval queues — super_admin only (Phase 0 JWT + RolesGuard).
 * Restaurant approval already existed (restaurants.status); menu approval
 * is new in Phase 1 (migration 1760000000026-add-menu-status).
 */
@Controller('admin')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('super_admin')
export class DiscoveryAdminController {
  constructor(private readonly discovery: DiscoveryService) {}

  @Get('restaurants')
  async listRestaurants(
    @Query('status') status?: string,
  ): Promise<ReturnType<DiscoveryService['listRestaurantsForAdmin']>> {
    return this.discovery.listRestaurantsForAdmin(status);
  }

  @Post('restaurants/:id/approve')
  async approveRestaurant(
    @Param('id') id: string,
  ): Promise<ReturnType<DiscoveryService['approveRestaurant']>> {
    return this.discovery.approveRestaurant(id);
  }

  @Post('restaurants/:id/reject')
  async rejectRestaurant(
    @Param('id') id: string,
    @Body() body: RejectDto,
  ): Promise<ReturnType<DiscoveryService['rejectRestaurant']>> {
    return this.discovery.rejectRestaurant(id, body.reason);
  }

  @Get('menus')
  async listMenus(
    @Query('status') status?: string,
  ): Promise<ReturnType<DiscoveryService['listMenusForAdmin']>> {
    return this.discovery.listMenusForAdmin(status);
  }

  @Post('menus/:id/approve')
  async approveMenu(@Param('id') id: string): Promise<ReturnType<DiscoveryService['approveMenu']>> {
    return this.discovery.approveMenu(id);
  }

  @Post('menus/:id/reject')
  async rejectMenu(
    @Param('id') id: string,
    @Body() body: RejectDto,
  ): Promise<ReturnType<DiscoveryService['rejectMenu']>> {
    return this.discovery.rejectMenu(id, body.reason);
  }
}
