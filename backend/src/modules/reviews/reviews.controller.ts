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
import type { CreateReviewDto } from './dto/create-review.dto';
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

/** Restaurant reviews — blueprint §4, §11. Hotels have their own controller. */
@Controller('restaurants/:id/reviews')
export class ReviewsController {
  constructor(private readonly reviews: ReviewsService) {}

  @Post()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('customer')
  async create(
    @Param('id') restaurantId: string,
    @Body() dto: CreateReviewDto,
    @CurrentUser() user: JwtPayload,
  ): Promise<ReturnType<ReviewsService['create']>> {
    return this.reviews.create(restaurantId, dto, user);
  }

  @Get()
  @UseGuards(OptionalJwtAuthGuard)
  async list(
    @Param('id') restaurantId: string,
    @Query('page') pageQuery?: string,
    @Query('limit') limitQuery?: string,
    @CurrentUser() user?: JwtPayload | null,
  ): Promise<ReturnType<ReviewsService['list']>> {
    return this.reviews.list(
      restaurantId,
      parsePage(pageQuery, 1),
      parseLimit(limitQuery),
      user ?? null,
    );
  }

  @Post(':reviewId/reply')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('restaurant_admin', 'super_admin')
  async reply(
    @Param('id') restaurantId: string,
    @Param('reviewId') reviewId: string,
    @Body() dto: ReplyReviewDto,
    @CurrentUser() user: JwtPayload,
  ): Promise<ReturnType<ReviewsService['reply']>> {
    return this.reviews.reply(restaurantId, reviewId, dto, user);
  }
}
