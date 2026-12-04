import { Body, Controller, Get, Param, Post, Query, UseGuards } from '@nestjs/common';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { BookingCreateRateLimitGuard } from '../../common/guards/booking-create-rate-limit.guard';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import type { JwtPayload } from '../auth/jwt.strategy';
import { BookingsService } from './bookings.service';
import type { CancelBookingDto, CreateBookingDto } from './dto/create-booking.dto';

/** Table bookings — blueprint §4, §18. Availability is public (like discovery). */
@Controller('bookings')
export class BookingsController {
  constructor(private readonly bookings: BookingsService) {}

  @Post()
  @UseGuards(JwtAuthGuard, RolesGuard, BookingCreateRateLimitGuard)
  @Roles('customer', 'driver', 'guide', 'company', 'restaurant_admin', 'super_admin')
  async create(
    @Body() dto: CreateBookingDto,
    @CurrentUser() user: JwtPayload,
  ): Promise<ReturnType<BookingsService['create']>> {
    return this.bookings.create(dto, user);
  }

  @Get('availability')
  async availability(
    @Query('restaurantId') restaurantId: string,
    @Query('date') date: string,
  ): Promise<ReturnType<BookingsService['getAvailability']>> {
    return this.bookings.getAvailability(restaurantId, date);
  }

  @Get('me')
  @UseGuards(JwtAuthGuard)
  async mine(@CurrentUser() user: JwtPayload): Promise<ReturnType<BookingsService['listMine']>> {
    return this.bookings.listMine(user.sub);
  }

  @Get('restaurant/:restaurantId')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('restaurant_admin', 'super_admin')
  async forRestaurant(
    @Param('restaurantId') restaurantId: string,
    @CurrentUser() user: JwtPayload,
  ): Promise<ReturnType<BookingsService['listForRestaurant']>> {
    return this.bookings.listForRestaurant(restaurantId, user);
  }

  @Post(':id/confirm')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('restaurant_admin', 'super_admin')
  async confirm(
    @Param('id') id: string,
    @CurrentUser() user: JwtPayload,
  ): Promise<ReturnType<BookingsService['confirm']>> {
    return this.bookings.confirm(id, user);
  }

  @Post(':id/cancel')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('customer', 'driver', 'guide', 'company', 'restaurant_admin', 'super_admin')
  async cancel(
    @Param('id') id: string,
    @Body() body: CancelBookingDto,
    @CurrentUser() user: JwtPayload,
  ): Promise<ReturnType<BookingsService['cancel']>> {
    return this.bookings.cancel(id, user, body.reason);
  }

  @Post(':id/no-show')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('restaurant_admin', 'super_admin')
  async noShow(
    @Param('id') id: string,
    @CurrentUser() user: JwtPayload,
  ): Promise<ReturnType<BookingsService['noShow']>> {
    return this.bookings.noShow(id, user);
  }

  @Post(':id/complete')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('restaurant_admin', 'super_admin')
  async complete(
    @Param('id') id: string,
    @CurrentUser() user: JwtPayload,
  ): Promise<ReturnType<BookingsService['complete']>> {
    return this.bookings.complete(id, user);
  }
}
