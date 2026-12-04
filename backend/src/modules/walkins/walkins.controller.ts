import { Body, Controller, Get, Param, Post, UseGuards } from '@nestjs/common';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import type { JwtPayload } from '../auth/jwt.strategy';
import type { JoinWaitlistDto } from './dto/join-waitlist.dto';
import { WalkinsService } from './walkins.service';

/** Restaurant walk-in waitlist — blueprint §4, §11. */
@Controller('restaurants/:id/waitlist')
export class WalkinsController {
  constructor(private readonly walkins: WalkinsService) {}

  /** Join the queue — public, a guest at the door. */
  @Post()
  async join(
    @Param('id') restaurantId: string,
    @Body() dto: JoinWaitlistDto,
  ): Promise<ReturnType<WalkinsService['join']>> {
    return this.walkins.join(restaurantId, dto);
  }

  /** Today's live queue — the restaurant's own admin or super admin. */
  @Get()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('restaurant_admin', 'super_admin')
  async list(
    @Param('id') restaurantId: string,
    @CurrentUser() user: JwtPayload,
  ): Promise<ReturnType<WalkinsService['list']>> {
    return this.walkins.list(restaurantId, user);
  }

  @Post(':walkinId/call')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('restaurant_admin', 'super_admin')
  async call(
    @Param('walkinId') walkinId: string,
    @CurrentUser() user: JwtPayload,
  ): Promise<ReturnType<WalkinsService['call']>> {
    return this.walkins.call(walkinId, user);
  }

  @Post(':walkinId/ready')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('restaurant_admin', 'super_admin')
  async ready(
    @Param('walkinId') walkinId: string,
    @CurrentUser() user: JwtPayload,
  ): Promise<ReturnType<WalkinsService['ready']>> {
    return this.walkins.ready(walkinId, user);
  }

  @Post(':walkinId/seated')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('restaurant_admin', 'super_admin')
  async seated(
    @Param('walkinId') walkinId: string,
    @CurrentUser() user: JwtPayload,
  ): Promise<ReturnType<WalkinsService['seated']>> {
    return this.walkins.seated(walkinId, user);
  }

  @Post(':walkinId/left')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('restaurant_admin', 'super_admin')
  async left(
    @Param('walkinId') walkinId: string,
    @CurrentUser() user: JwtPayload,
  ): Promise<ReturnType<WalkinsService['left']>> {
    return this.walkins.left(walkinId, user);
  }

  @Post(':walkinId/expired')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('restaurant_admin', 'super_admin')
  async expired(
    @Param('walkinId') walkinId: string,
    @CurrentUser() user: JwtPayload,
  ): Promise<ReturnType<WalkinsService['expired']>> {
    return this.walkins.expired(walkinId, user);
  }
}
