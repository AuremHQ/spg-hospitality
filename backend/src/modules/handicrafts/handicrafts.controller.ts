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
import { RolesGuard } from '../../common/guards/roles.guard';
import type { JwtPayload } from '../auth/jwt.strategy';
import type {
  ApplyDiscountDto,
  CreateDiscountDto,
  CreateItemDto,
  CreateStoreDto,
  UpdateItemDto,
  UpdateStoreDto,
} from './dto/handicraft.dto';
import { HandicraftsService } from './handicrafts.service';

/** Handicrafts — blueprint §4, §11 (stores, items, partner discounts). */
@Controller()
@UseGuards(JwtAuthGuard, RolesGuard)
export class HandicraftsController {
  constructor(private readonly handicrafts: HandicraftsService) {}

  @Get('handicrafts/stores')
  @Roles('customer', 'restaurant_admin', 'hotel_admin', 'driver', 'guide', 'company', 'super_admin')
  async listPublicStores(
    @Query() query: { page?: string; limit?: string },
  ): Promise<ReturnType<HandicraftsService['listPublicStores']>> {
    return this.handicrafts.listPublicStores(query);
  }

  @Get('admin/handicrafts/stores')
  @Roles('super_admin')
  async listAdminStores(
    @CurrentUser() user: JwtPayload,
  ): Promise<ReturnType<HandicraftsService['listAdminStores']>> {
    return this.handicrafts.listAdminStores(user);
  }

  @Get('handicrafts/stores/:id')
  @Roles('customer', 'restaurant_admin', 'hotel_admin', 'driver', 'guide', 'company', 'super_admin')
  async getStore(
    @Param('id') id: string,
    @CurrentUser() user: JwtPayload,
  ): Promise<ReturnType<HandicraftsService['getStore']>> {
    return this.handicrafts.getStore(id, user);
  }

  @Post('handicrafts/stores')
  @Roles('customer', 'restaurant_admin', 'hotel_admin', 'driver', 'guide', 'company', 'super_admin')
  async createStore(
    @Body() dto: CreateStoreDto,
    @CurrentUser() user: JwtPayload,
  ): Promise<ReturnType<HandicraftsService['createStore']>> {
    return this.handicrafts.createStore(dto, user);
  }

  @Patch('handicrafts/stores/:id')
  @Roles('customer', 'restaurant_admin', 'hotel_admin', 'driver', 'guide', 'company', 'super_admin')
  async updateStore(
    @Param('id') id: string,
    @Body() dto: UpdateStoreDto,
    @CurrentUser() user: JwtPayload,
  ): Promise<ReturnType<HandicraftsService['updateStore']>> {
    return this.handicrafts.updateStore(id, dto, user);
  }

  @Post('admin/handicrafts/stores/:id/approve')
  @Roles('super_admin')
  async approveStore(
    @Param('id') id: string,
    @CurrentUser() user: JwtPayload,
  ): Promise<ReturnType<HandicraftsService['approveStore']>> {
    return this.handicrafts.approveStore(id, user);
  }

  @Post('admin/handicrafts/stores/:id/reject')
  @Roles('super_admin')
  async rejectStore(
    @Param('id') id: string,
    @CurrentUser() user: JwtPayload,
  ): Promise<ReturnType<HandicraftsService['rejectStore']>> {
    return this.handicrafts.rejectStore(id, user);
  }

  @Get('handicrafts/stores/:storeId/items')
  @Roles('customer', 'restaurant_admin', 'hotel_admin', 'driver', 'guide', 'company', 'super_admin')
  async listItems(
    @Param('storeId') storeId: string,
    @Query() query: { page?: string; limit?: string; all?: string },
    @CurrentUser() user: JwtPayload,
  ): Promise<ReturnType<HandicraftsService['listItems']>> {
    return this.handicrafts.listItems(storeId, query, user);
  }

  @Get('handicrafts/items/:id')
  @Roles('customer', 'restaurant_admin', 'hotel_admin', 'driver', 'guide', 'company', 'super_admin')
  async getItem(
    @Param('id') id: string,
    @CurrentUser() user: JwtPayload,
  ): Promise<ReturnType<HandicraftsService['getItem']>> {
    return this.handicrafts.getItem(id, user);
  }

  @Post('handicrafts/stores/:storeId/items')
  @Roles('customer', 'restaurant_admin', 'hotel_admin', 'driver', 'guide', 'company', 'super_admin')
  async createItem(
    @Param('storeId') storeId: string,
    @Body() dto: CreateItemDto,
    @CurrentUser() user: JwtPayload,
  ): Promise<ReturnType<HandicraftsService['createItem']>> {
    return this.handicrafts.createItem(storeId, dto, user);
  }

  @Patch('handicrafts/items/:id')
  @Roles('customer', 'restaurant_admin', 'hotel_admin', 'driver', 'guide', 'company', 'super_admin')
  async updateItem(
    @Param('id') id: string,
    @Body() dto: UpdateItemDto,
    @CurrentUser() user: JwtPayload,
  ): Promise<ReturnType<HandicraftsService['updateItem']>> {
    return this.handicrafts.updateItem(id, dto, user);
  }

  @Delete('handicrafts/items/:id')
  @Roles('customer', 'restaurant_admin', 'hotel_admin', 'driver', 'guide', 'company', 'super_admin')
  async deleteItem(
    @Param('id') id: string,
    @CurrentUser() user: JwtPayload,
  ): Promise<ReturnType<HandicraftsService['deleteItem']>> {
    return this.handicrafts.deleteItem(id, user);
  }

  @Get('handicrafts/stores/:storeId/discounts')
  @Roles('customer', 'restaurant_admin', 'hotel_admin', 'driver', 'guide', 'company', 'super_admin')
  async listDiscounts(
    @Param('storeId') storeId: string,
    @Query() query: { all?: string },
    @CurrentUser() user: JwtPayload,
  ): Promise<ReturnType<HandicraftsService['listDiscounts']>> {
    return this.handicrafts.listDiscounts(storeId, query, user);
  }

  @Post('handicrafts/stores/:storeId/discounts')
  @Roles('customer', 'restaurant_admin', 'hotel_admin', 'driver', 'guide', 'company', 'super_admin')
  async createDiscount(
    @Param('storeId') storeId: string,
    @Body() dto: CreateDiscountDto,
    @CurrentUser() user: JwtPayload,
  ): Promise<ReturnType<HandicraftsService['createDiscount']>> {
    return this.handicrafts.createDiscount(storeId, dto, user);
  }

  @Post('handicrafts/discounts/:id/apply')
  @Roles('customer', 'restaurant_admin', 'hotel_admin', 'driver', 'guide', 'company', 'super_admin')
  async applyDiscount(
    @Param('id') id: string,
    @Body() dto: ApplyDiscountDto,
  ): Promise<ReturnType<HandicraftsService['applyDiscount']>> {
    return this.handicrafts.applyDiscount(id, dto);
  }
}
