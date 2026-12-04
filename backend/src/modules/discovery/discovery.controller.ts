import { Controller, Get, Param, Query } from '@nestjs/common';
import { DiscoveryService } from './discovery.service';
import type { ListRestaurantsDto } from './dto/list-restaurants.dto';

/** Public discovery endpoints — no auth (blueprint §4). */
@Controller('restaurants')
export class DiscoveryController {
  constructor(private readonly discovery: DiscoveryService) {}

  @Get()
  async list(
    @Query() query: ListRestaurantsDto,
  ): Promise<ReturnType<DiscoveryService['listRestaurants']>> {
    return this.discovery.listRestaurants(query);
  }

  @Get(':id')
  async detail(
    @Param('id') id: string,
  ): Promise<ReturnType<DiscoveryService['getRestaurantDetail']>> {
    return this.discovery.getRestaurantDetail(id);
  }

  @Get(':id/menu')
  async menu(@Param('id') id: string): Promise<ReturnType<DiscoveryService['getRestaurantMenu']>> {
    return this.discovery.getRestaurantMenu(id);
  }
}
