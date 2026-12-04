import { Body, Controller, Get, Param, Post, UseGuards } from '@nestjs/common';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import type { JwtPayload } from '../auth/jwt.strategy';
import { CallsService } from './calls.service';
import type { AssignPooledNumberDto } from './dto/assign-pooled-number.dto';
import type { AssignPooledNumbersDto } from './dto/assign-pooled-numbers.dto';
import type { CallConsentDto } from './dto/call-consent.dto';
import type { InitiateCallDto } from './dto/initiate-call.dto';

/** Telephony — blueprint §5. Provider is a stub until Exotel/Twilio is live. */
@Controller()
@UseGuards(JwtAuthGuard, RolesGuard)
export class CallsController {
  constructor(private readonly calls: CallsService) {}

  @Post('calls/consent')
  async setConsent(
    @Body() dto: CallConsentDto,
    @CurrentUser() user: JwtPayload,
  ): Promise<ReturnType<CallsService['setConsent']>> {
    return this.calls.setConsent(user.sub, dto);
  }

  @Post('admin/restaurants/:id/pooled-numbers')
  @Roles('super_admin')
  async assignPooledNumbers(
    @Param('id') restaurantId: string,
    @Body() dto: AssignPooledNumbersDto,
    @CurrentUser() user: JwtPayload,
  ): Promise<ReturnType<CallsService['assignPooledNumbers']>> {
    return this.calls.assignPooledNumbers(restaurantId, dto, user);
  }

  @Post('restaurants/:id/pooled-numbers')
  @Roles('super_admin')
  async assignPooledNumber(
    @Param('id') restaurantId: string,
    @Body() dto: AssignPooledNumberDto,
    @CurrentUser() user: JwtPayload,
  ): Promise<ReturnType<CallsService['assignPooledNumber']>> {
    return this.calls.assignPooledNumber(restaurantId, dto, user);
  }

  @Post('restaurants/:id/call')
  @Roles('customer', 'driver', 'guide', 'company', 'restaurant_admin', 'super_admin')
  async initiateCall(
    @Param('id') restaurantId: string,
    @Body() dto: InitiateCallDto,
    @CurrentUser() user: JwtPayload,
  ): Promise<ReturnType<CallsService['initiateCall']>> {
    return this.calls.initiateCall(restaurantId, dto, user);
  }

  @Get('restaurants/:id/calls')
  @Roles('customer', 'restaurant_admin', 'super_admin')
  async listCalls(
    @Param('id') restaurantId: string,
    @CurrentUser() user: JwtPayload,
  ): Promise<ReturnType<CallsService['listCalls']>> {
    return this.calls.listCalls(restaurantId, user);
  }

  @Get('calls/:id')
  @Roles('restaurant_admin', 'super_admin')
  async getCall(
    @Param('id') id: string,
    @CurrentUser() user: JwtPayload,
  ): Promise<ReturnType<CallsService['getCall']>> {
    return this.calls.getCall(id, user);
  }
}
