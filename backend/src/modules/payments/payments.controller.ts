import { Body, Controller, Get, Param, Post, Query, UseGuards } from '@nestjs/common';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import type { JwtPayload } from '../auth/jwt.strategy';
import type { RecordPaymentDto } from './dto/record-payment.dto';
import { PaymentsService } from './payments.service';

/** QR-direct payment records — blueprint §6, §11. No gateway, no cards. */
@Controller()
@UseGuards(JwtAuthGuard, RolesGuard)
export class PaymentsController {
  constructor(private readonly payments: PaymentsService) {}

  @Post('bookings/:id/payments')
  @Roles('customer', 'restaurant_admin', 'super_admin')
  async record(
    @Param('id') bookingId: string,
    @Body() dto: RecordPaymentDto,
    @CurrentUser() user: JwtPayload,
  ): Promise<ReturnType<PaymentsService['record']>> {
    return this.payments.record(bookingId, dto, user);
  }

  /** I-paid for a hotel booking — same QR-direct flow, hotel confirms. */
  @Post('hotel-bookings/:id/payments')
  @Roles('customer', 'hotel_admin', 'super_admin')
  async recordForHotelBooking(
    @Param('id') hotelBookingId: string,
    @Body() dto: RecordPaymentDto,
    @CurrentUser() user: JwtPayload,
  ): Promise<ReturnType<PaymentsService['recordForHotelBooking']>> {
    return this.payments.recordForHotelBooking(hotelBookingId, dto, user);
  }

  @Get('bookings/:id/payments')
  @Roles('customer', 'restaurant_admin', 'super_admin')
  async listForBooking(
    @Param('id') bookingId: string,
    @CurrentUser() user: JwtPayload,
  ): Promise<ReturnType<PaymentsService['listForBooking']>> {
    return this.payments.listForBooking(bookingId, user);
  }

  @Get('hotel-bookings/:id/payments')
  @Roles('customer', 'hotel_admin', 'super_admin')
  async listForHotelBooking(
    @Param('id') hotelBookingId: string,
    @CurrentUser() user: JwtPayload,
  ): Promise<ReturnType<PaymentsService['listForHotelBooking']>> {
    return this.payments.listForHotelBooking(hotelBookingId, user);
  }

  @Get('admin/payments')
  @Roles('super_admin')
  async listAll(
    @Query('restaurant') restaurantId: string | undefined,
    @CurrentUser() user: JwtPayload,
  ): Promise<ReturnType<PaymentsService['listAll']>> {
    return this.payments.listAll({ restaurantId }, user);
  }

  @Get('payments/:id')
  @Roles('customer', 'restaurant_admin', 'hotel_admin', 'super_admin')
  async getOne(
    @Param('id') id: string,
    @CurrentUser() user: JwtPayload,
  ): Promise<ReturnType<PaymentsService['getOne']>> {
    return this.payments.getOne(id, user);
  }

  @Post('payments/:id/confirm')
  @Roles('restaurant_admin', 'hotel_admin', 'super_admin')
  async confirm(
    @Param('id') id: string,
    @CurrentUser() user: JwtPayload,
  ): Promise<ReturnType<PaymentsService['confirm']>> {
    return this.payments.confirm(id, user);
  }

  @Post('payments/:id/dispute')
  @Roles('restaurant_admin', 'hotel_admin', 'super_admin')
  async dispute(
    @Param('id') id: string,
    @CurrentUser() user: JwtPayload,
  ): Promise<ReturnType<PaymentsService['dispute']>> {
    return this.payments.dispute(id, user);
  }
}
