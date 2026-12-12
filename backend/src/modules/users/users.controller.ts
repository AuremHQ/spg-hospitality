import { Body, Controller, Get, Patch, UseGuards } from '@nestjs/common';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { UsersService } from './users.service';
import { UpdateProfileDto } from './dto/update-profile.dto';
import type { JwtPayload } from '../auth/jwt.strategy';

@Controller('users')
@UseGuards(JwtAuthGuard)
export class UsersController {
  constructor(private readonly users: UsersService) {}

  @Get('me')
  async me(@CurrentUser() user: JwtPayload): Promise<ReturnType<UsersService['profile']>> {
    return this.users.profile(user.sub);
  }

  /**
   * PATCH /users/me — the signed-in user saves their own profile
   * (blueprint §4, §11; Item 2). Works for every role: Guide
   * (languages, area), Driver (vehicleReg, vehicleCategory), Company
   * (companyName, managerName, contactPhone, country), Guest (name).
   * The role in the DTO moves the user between the four self-service
   * roles only — admin roles are never settable here.
   */
  @Patch('me')
  async updateMe(
    @CurrentUser() user: JwtPayload,
    @Body() dto: UpdateProfileDto,
  ): Promise<ReturnType<UsersService['updateProfile']>> {
    return this.users.updateProfile(user.sub, dto);
  }
}
