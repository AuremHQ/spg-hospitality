import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Param,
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
import type { CreateHotelReviewDto } from './dto/create-hotel-review.dto';
import type { ReplyReviewDto } from './dto/reply-review.dto';
import { REVIEWS_PAGE_SIZE, ReviewsService } from './reviews.service';

function parsePage(query: string | undefined, fallback: number): number {
  if (query === undefined) return fallback;
  const value = Number(query);
  if (!Number.isInteger(value) || value < 1) {
    throw new BadRequestException('page must be a positive integer');
  }
  return value;
}

function parseLimit(query: string | undefined): number {
  if (query === undefined) return REVIEWS_PAGE_SIZE;
  const value = Number(query);
  if (!Number.isInteger(value) || value < 1 || value > 100) {
    throw new BadRequestException('limit must be an integer between 1 and 100');
  }
  return value;
}

/** Hotel reviews — blueprint §8, §11. Phase 5: only after a completed stay. */
@Controller('hotels/:id/reviews')
export class HotelReviewsController {
  constructor(private readonly reviews: ReviewsService) {}

  @Post()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('customer')
  async create(
    @Param('id') hotelId: string,
    @Body() dto: CreateHotelReviewDto,
    @CurrentUser() user: JwtPayload,
  ): Promise<ReturnType<ReviewsService['createHotelReview']>> {
    return this.reviews.createHotelReview(hotelId, dto, user);
  }

  @Get()
  @UseGuards(OptionalJwtAuthGuard)
  async list(
    @Param('id') hotelId: string,
    @Query('page') pageQuery?: string,
    @Query('limit') limitQuery?: string,
    @CurrentUser() user?: JwtPayload | null,
  ): Promise<ReturnType<ReviewsService['listForHotel']>> {
    return this.reviews.listForHotel(
      hotelId,
      parsePage(pageQuery, 1),
      parseLimit(limitQuery),
      user ?? null,
    );
  }

  @Post(':reviewId/reply')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('hotel_admin', 'super_admin')
  async reply(
    @Param('id') hotelId: string,
    @Param('reviewId') reviewId: string,
    @Body() dto: ReplyReviewDto,
    @CurrentUser() user: JwtPayload,
  ): Promise<ReturnType<ReviewsService['replyToHotelReview']>> {
    return this.reviews.replyToHotelReview(hotelId, reviewId, dto, user);
  }
}
