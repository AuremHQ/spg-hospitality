import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { OptionalJwtAuthGuard } from '../../common/guards/optional-jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import type { JwtPayload } from '../auth/jwt.strategy';
import { RoomsService } from './rooms.service';
import type {
  CreateRoomDto,
  SetAvailabilityDto,
  SetAvailabilityRangeDto,
  UpdateRoomDto,
} from './dto/room.dto';

/** Rooms + availability calendar — blueprint §8, §18. List is public (approved hotels). */
@Controller('hotels/:hotelId/rooms')
export class RoomsController {
  constructor(private readonly rooms: RoomsService) {}

  @Get()
  @UseGuards(OptionalJwtAuthGuard)
  async list(
    @Param('hotelId') hotelId: string,
    @CurrentUser() user?: JwtPayload | null,
  ): Promise<ReturnType<RoomsService['listRooms']>> {
    return this.rooms.listRooms(hotelId, user ?? null);
  }

  @Post()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('hotel_admin', 'super_admin')
  async create(
    @Param('hotelId') hotelId: string,
    @Body() dto: CreateRoomDto,
    @CurrentUser() user: JwtPayload,
  ): Promise<ReturnType<RoomsService['createRoom']>> {
    return this.rooms.createRoom(hotelId, dto, user);
  }

  @Patch(':roomId')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('hotel_admin', 'super_admin')
  async update(
    @Param('hotelId') hotelId: string,
    @Param('roomId') roomId: string,
    @Body() dto: UpdateRoomDto,
    @CurrentUser() user: JwtPayload,
  ): Promise<ReturnType<RoomsService['updateRoom']>> {
    return this.rooms.updateRoom(hotelId, roomId, dto, user);
  }

  @Delete(':roomId')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('hotel_admin', 'super_admin')
  async remove(
    @Param('hotelId') hotelId: string,
    @Param('roomId') roomId: string,
    @CurrentUser() user: JwtPayload,
  ): Promise<void> {
    return this.rooms.removeRoom(hotelId, roomId, user);
  }

  @Get(':roomId/availability')
  @UseGuards(OptionalJwtAuthGuard)
  async availability(
    @Param('hotelId') hotelId: string,
    @Param('roomId') roomId: string,
    @Query('from') from: string,
    @Query('to') to: string,
    @CurrentUser() user?: JwtPayload | null,
  ): Promise<ReturnType<RoomsService['getAvailability']>> {
    return this.rooms.getAvailability(hotelId, roomId, from, to, user ?? null);
  }

  @Post(':roomId/availability')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('hotel_admin', 'super_admin')
  async setAvailability(
    @Param('hotelId') hotelId: string,
    @Param('roomId') roomId: string,
    @Body() dto: SetAvailabilityDto,
    @CurrentUser() user: JwtPayload,
  ): Promise<ReturnType<RoomsService['setAvailability']>> {
    return this.rooms.setAvailability(hotelId, roomId, dto, user);
  }

  @Post(':roomId/availability/range')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('hotel_admin', 'super_admin')
  async setAvailabilityRange(
    @Param('hotelId') hotelId: string,
    @Param('roomId') roomId: string,
    @Body() dto: SetAvailabilityRangeDto,
    @CurrentUser() user: JwtPayload,
  ): Promise<ReturnType<RoomsService['setAvailabilityRange']>> {
    return this.rooms.setAvailabilityRange(hotelId, roomId, dto, user);
  }

  @Get(':roomId/price')
  @UseGuards(OptionalJwtAuthGuard)
  async price(
    @Param('hotelId') hotelId: string,
    @Param('roomId') roomId: string,
    @Query('checkIn') checkIn: string,
    @Query('checkOut') checkOut: string,
    @Query('rooms') rooms: string | undefined,
    @CurrentUser() user?: JwtPayload | null,
  ): Promise<ReturnType<RoomsService['quoteStay']>> {
    const roomsRequested = rooms === undefined ? 1 : Number(rooms);
    return this.rooms.quoteStay(hotelId, roomId, checkIn, checkOut, roomsRequested, user ?? null);
  }
}
