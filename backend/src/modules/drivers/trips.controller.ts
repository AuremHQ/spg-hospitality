import { Body, Controller, Get, Param, Post, Query, UseGuards } from '@nestjs/common';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import type { JwtPayload } from '../auth/jwt.strategy';
import type { CreateBookingDto } from '../bookings/dto/create-booking.dto';
import type { CreateHotelBookingDto } from '../hotel-bookings/dto/create-hotel-booking.dto';
import type {
  CancelTripDto,
  CreateTripDto,
  RaiseSosDto,
  RateTripDto,
  ShareLocationDto,
  UpdateTripStatusDto,
} from './dto/driver.dto';
import { TripsService } from './trips.service';

/** Driver/guide trips (dg bookings) — blueprint §7, §11. */
@Controller('trips')
@UseGuards(JwtAuthGuard, RolesGuard)
export class TripsController {
  constructor(private readonly trips: TripsService) {}

  @Post()
  @Roles('customer', 'driver', 'guide', 'super_admin')
  async create(
    @Body() dto: CreateTripDto,
    @CurrentUser() user: JwtPayload,
  ): Promise<ReturnType<TripsService['createTrip']>> {
    return this.trips.createTrip(dto, user);
  }

  @Get()
  @Roles('customer', 'driver', 'guide', 'super_admin')
  async list(
    @Query() query: Record<string, unknown>,
    @CurrentUser() user: JwtPayload,
  ): Promise<ReturnType<TripsService['listTrips']>> {
    return this.trips.listTrips(query, user);
  }

  @Get(':id')
  @Roles('customer', 'driver', 'guide', 'super_admin')
  async get(
    @Param('id') id: string,
    @CurrentUser() user: JwtPayload,
  ): Promise<ReturnType<TripsService['getTrip']>> {
    return this.trips.getTrip(id, user);
  }

  @Post(':id/status')
  @Roles('driver', 'guide', 'super_admin')
  async updateStatus(
    @Param('id') id: string,
    @Body() dto: UpdateTripStatusDto,
    @CurrentUser() user: JwtPayload,
  ): Promise<ReturnType<TripsService['updateStatus']>> {
    return this.trips.updateStatus(id, dto.status, user);
  }

  @Post(':id/cancel')
  @Roles('customer', 'driver', 'guide', 'super_admin')
  async cancel(
    @Param('id') id: string,
    @Body() dto: CancelTripDto,
    @CurrentUser() user: JwtPayload,
  ): Promise<ReturnType<TripsService['cancelTrip']>> {
    return this.trips.cancelTrip(id, dto, user);
  }

  @Post(':id/location')
  @Roles('driver', 'guide', 'super_admin')
  async shareLocation(
    @Param('id') id: string,
    @Body() dto: ShareLocationDto,
    @CurrentUser() user: JwtPayload,
  ): Promise<ReturnType<TripsService['shareLocation']>> {
    return this.trips.shareLocation(id, dto, user);
  }

  @Get(':id/location')
  @Roles('customer', 'driver', 'guide', 'super_admin')
  async latestLocation(
    @Param('id') id: string,
    @CurrentUser() user: JwtPayload,
  ): Promise<ReturnType<TripsService['latestLocation']>> {
    return this.trips.latestLocation(id, user);
  }

  @Post(':id/sos')
  @Roles('customer', 'driver', 'guide')
  async raiseSos(
    @Param('id') id: string,
    @Body() dto: RaiseSosDto,
    @CurrentUser() user: JwtPayload,
  ): Promise<ReturnType<TripsService['raiseSos']>> {
    return this.trips.raiseSos(id, dto, user);
  }

  @Get(':id/sos')
  @Roles('customer', 'driver', 'guide', 'super_admin')
  async listSos(
    @Param('id') id: string,
    @CurrentUser() user: JwtPayload,
  ): Promise<ReturnType<TripsService['listSos']>> {
    return this.trips.listSos(id, user);
  }

  @Post(':id/sos/:sosId/resolve')
  @Roles('super_admin')
  async resolveSos(
    @Param('id') id: string,
    @Param('sosId') sosId: string,
  ): Promise<ReturnType<TripsService['resolveSos']>> {
    return this.trips.resolveSos(id, sosId);
  }

  @Post(':id/rate')
  @Roles('customer')
  async rate(
    @Param('id') id: string,
    @Body() dto: RateTripDto,
    @CurrentUser() user: JwtPayload,
  ): Promise<ReturnType<TripsService['rateTrip']>> {
    return this.trips.rateTrip(id, dto, user);
  }

  @Post('book-for-guest/restaurant')
  @Roles('driver', 'guide')
  async bookRestaurantForGuest(
    @Body() dto: CreateBookingDto,
    @CurrentUser() user: JwtPayload,
  ): Promise<ReturnType<TripsService['bookRestaurantForGuest']>> {
    return this.trips.bookRestaurantForGuest(dto, user);
  }

  @Post('book-for-guest/hotel')
  @Roles('driver', 'guide')
  async bookHotelForGuest(
    @Body() dto: CreateHotelBookingDto,
    @CurrentUser() user: JwtPayload,
  ): Promise<ReturnType<TripsService['bookHotelForGuest']>> {
    return this.trips.bookHotelForGuest(dto, user);
  }
}
