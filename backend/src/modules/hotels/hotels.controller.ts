import { Body, Controller, Get, Param, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { OptionalJwtAuthGuard } from '../../common/guards/optional-jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import type { JwtPayload } from '../auth/jwt.strategy';
import { HotelsService } from './hotels.service';
import type { CreateHotelDto, UpdateHotelDto } from './dto/create-hotel.dto';
import type { ListHotelsDto } from './dto/list-hotels.dto';
import type { RejectDto } from './dto/room.dto';

/** Hotel listings — blueprint §8, §18. List + detail are public (approved only). */
@Controller('hotels')
export class HotelsController {
  constructor(private readonly hotels: HotelsService) {}

  @Get()
  async list(@Query() query: ListHotelsDto): Promise<ReturnType<HotelsService['listHotels']>> {
    return this.hotels.listHotels(query);
  }

  @Get('me')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('hotel_admin')
  async mine(@CurrentUser() user: JwtPayload): Promise<ReturnType<HotelsService['getMine']>> {
    return this.hotels.getMine(user);
  }

  @Get('admin')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('super_admin')
  async listForAdmin(
    @Query('status') status?: string,
  ): Promise<ReturnType<HotelsService['listForAdmin']>> {
    return this.hotels.listForAdmin(status);
  }

  @Get(':id')
  @UseGuards(OptionalJwtAuthGuard)
  async detail(
    @Param('id') id: string,
    @Query('checkIn') checkIn?: string,
    @Query('checkOut') checkOut?: string,
    @CurrentUser() user?: JwtPayload | null,
  ): Promise<ReturnType<HotelsService['getHotelDetail']>> {
    return this.hotels.getHotelDetail(id, checkIn, checkOut, user ?? null);
  }

  @Post()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('hotel_admin')
  async create(
    @Body() dto: CreateHotelDto,
    @CurrentUser() user: JwtPayload,
  ): Promise<ReturnType<HotelsService['create']>> {
    return this.hotels.create(dto, user);
  }

  @Patch(':id')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('hotel_admin', 'super_admin')
  async update(
    @Param('id') id: string,
    @Body() dto: UpdateHotelDto,
    @CurrentUser() user: JwtPayload,
  ): Promise<ReturnType<HotelsService['update']>> {
    return this.hotels.update(id, dto, user);
  }

  @Post(':id/approve')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('super_admin')
  async approve(@Param('id') id: string): Promise<ReturnType<HotelsService['approve']>> {
    return this.hotels.approve(id);
  }

  @Post(':id/reject')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('super_admin')
  async reject(
    @Param('id') id: string,
    @Body() body: RejectDto,
  ): Promise<ReturnType<HotelsService['reject']>> {
    return this.hotels.reject(id, body.reason);
  }
}
