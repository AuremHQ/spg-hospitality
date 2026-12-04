import { Body, Controller, Get, Param, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import type { JwtPayload } from '../auth/jwt.strategy';
import type { CreateOfferDto, ListOffersQueryDto, UpdateOfferDto } from './dto/offer.dto';
import { OffersService } from './offers.service';

/** Offers — blueprint §14 item 12. */
@Controller()
@UseGuards(JwtAuthGuard, RolesGuard)
export class OffersController {
  constructor(private readonly offers: OffersService) {}

  @Get('offers')
  @Roles('customer', 'restaurant_admin', 'super_admin', 'company', 'driver', 'guide')
  async listAllLive(
    @Query() query: ListOffersQueryDto,
  ): Promise<ReturnType<OffersService['listAllLive']>> {
    return this.offers.listAllLive(query);
  }

  @Get('restaurants/:id/offers')
  @Roles('customer', 'restaurant_admin', 'super_admin', 'company', 'driver', 'guide')
  async listPublic(
    @Param('id') restaurantId: string,
    @Query() query: ListOffersQueryDto,
  ): Promise<ReturnType<OffersService['listPublic']>> {
    return this.offers.listPublic(restaurantId, query);
  }

  @Get('restaurants/:id/offers/admin')
  @Roles('restaurant_admin', 'super_admin')
  async listForRestaurant(
    @Param('id') restaurantId: string,
    @CurrentUser() user: JwtPayload,
  ): Promise<ReturnType<OffersService['listForRestaurant']>> {
    return this.offers.listForRestaurant(restaurantId, user);
  }

  @Get('admin/offers')
  @Roles('super_admin')
  async listAll(
    @CurrentUser() user: JwtPayload,
    @Query('restaurantId') restaurantId?: string,
  ): Promise<ReturnType<OffersService['listAll']>> {
    return this.offers.listAll(user, restaurantId);
  }

  @Post('restaurants/:id/offers')
  @Roles('restaurant_admin', 'super_admin')
  async create(
    @Param('id') restaurantId: string,
    @Body() dto: CreateOfferDto,
    @CurrentUser() user: JwtPayload,
  ): Promise<ReturnType<OffersService['create']>> {
    return this.offers.create(restaurantId, dto, user);
  }

  @Patch('restaurants/:id/offers/:offerId')
  @Roles('restaurant_admin', 'super_admin')
  async update(
    @Param('id') restaurantId: string,
    @Param('offerId') offerId: string,
    @Body() dto: UpdateOfferDto,
    @CurrentUser() user: JwtPayload,
  ): Promise<ReturnType<OffersService['update']>> {
    return this.offers.update(restaurantId, offerId, dto, user);
  }

  @Post('restaurants/:id/offers/:offerId/expire')
  @Roles('restaurant_admin', 'super_admin')
  async expire(
    @Param('id') restaurantId: string,
    @Param('offerId') offerId: string,
    @CurrentUser() user: JwtPayload,
  ): Promise<ReturnType<OffersService['expire']>> {
    return this.offers.expire(restaurantId, offerId, user);
  }
}
