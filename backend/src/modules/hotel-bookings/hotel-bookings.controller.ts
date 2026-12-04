import { Body, Controller, Get, Param, Post, UseGuards } from '@nestjs/common';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import type { JwtPayload } from '../auth/jwt.strategy';
import { HotelBookingsService } from './hotel-bookings.service';
import type { CancelHotelBookingDto, CreateHotelBookingDto } from './dto/create-hotel-booking.dto';

/** Hotel bookings — blueprint §8, §18. */
@Controller('hotel-bookings')
@UseGuards(JwtAuthGuard, RolesGuard)
export class HotelBookingsController {
  constructor(private readonly hotelBookings: HotelBookingsService) {}

  @Post()
  @Roles('customer')
  async create(
    @Body() dto: CreateHotelBookingDto,
    @CurrentUser() user: JwtPayload,
  ): Promise<ReturnType<HotelBookingsService['create']>> {
    return this.hotelBookings.create(dto, user);
  }

  @Get('me')
  @Roles('customer')
  async mine(
    @CurrentUser() user: JwtPayload,
  ): Promise<ReturnType<HotelBookingsService['listMine']>> {
    return this.hotelBookings.listMine(user.sub);
  }

  @Get('hotel/:hotelId')
  @Roles('hotel_admin', 'super_admin')
  async forHotel(
    @Param('hotelId') hotelId: string,
    @CurrentUser() user: JwtPayload,
  ): Promise<ReturnType<HotelBookingsService['listForHotel']>> {
    return this.hotelBookings.listForHotel(hotelId, user);
  }

  @Get(':id')
  @Roles('customer', 'hotel_admin', 'super_admin')
  async one(
    @Param('id') id: string,
    @CurrentUser() user: JwtPayload,
  ): Promise<ReturnType<HotelBookingsService['getOne']>> {
    return this.hotelBookings.getOne(id, user);
  }

  @Post(':id/confirm')
  @Roles('hotel_admin', 'super_admin')
  async confirm(
    @Param('id') id: string,
    @CurrentUser() user: JwtPayload,
  ): Promise<ReturnType<HotelBookingsService['confirm']>> {
    return this.hotelBookings.confirm(id, user);
  }

  @Post(':id/cancel')
  @Roles('customer', 'hotel_admin', 'super_admin')
  async cancel(
    @Param('id') id: string,
    @Body() body: CancelHotelBookingDto,
    @CurrentUser() user: JwtPayload,
  ): Promise<ReturnType<HotelBookingsService['cancel']>> {
    return this.hotelBookings.cancel(id, user, body);
  }

  @Post(':id/no-show')
  @Roles('hotel_admin', 'super_admin')
  async noShow(
    @Param('id') id: string,
    @CurrentUser() user: JwtPayload,
  ): Promise<ReturnType<HotelBookingsService['noShow']>> {
    return this.hotelBookings.noShow(id, user);
  }

  @Post(':id/complete')
  @Roles('hotel_admin', 'super_admin')
  async complete(
    @Param('id') id: string,
    @CurrentUser() user: JwtPayload,
  ): Promise<ReturnType<HotelBookingsService['complete']>> {
    return this.hotelBookings.complete(id, user);
  }
}
