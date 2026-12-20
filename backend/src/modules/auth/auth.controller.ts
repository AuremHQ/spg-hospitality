import { Body, Controller, Headers, Post, UseGuards } from '@nestjs/common';
import { AuthService } from './auth.service';
import {
  AdminLoginDto,
  ChangePinDto,
  LoginPinDto,
  RefreshDto,
  RegisterDto,
  SendOtpDto,
  VerifyOtpDto,
} from './dto/auth.dto';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import type { JwtPayload } from './jwt.strategy';

@Controller('auth')
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  /**
   * PIN login (Item 4, Dec 5 2026 — the login method; OTP is dropped).
   * Register with name + mobile + role + 4–6 digit PIN. Guests get
   * tokens back at once; partners register as pending_approval and
   * get no tokens until super admin approves them.
   */
  @Post('register')
  async register(@Body() dto: RegisterDto): Promise<ReturnType<AuthService['register']>> {
    return this.auth.register(dto);
  }

  /** Sign in with phone + PIN. 5 wrong PINs lock the account for 30 minutes. */
  @Post('login')
  async loginWithPin(
    @Body() dto: LoginPinDto,
  ): Promise<ReturnType<AuthService['loginWithPin']>> {
    return this.auth.loginWithPin(dto);
  }

  /** Change your own PIN — the old PIN must match first. */
  @UseGuards(JwtAuthGuard)
  @Post('change-pin')
  async changePin(
    @CurrentUser() user: JwtPayload,
    @Body() dto: ChangePinDto,
  ): Promise<{ changed: boolean }> {
    return this.auth.changePin(user, dto);
  }

  /** Step 1 of OTP sign-in. Rate-limited (OTP spam protection). */
  @Post('send-otp')
  async sendOtp(@Body() dto: SendOtpDto): Promise<{ sent: boolean }> {
    return this.auth.sendOtp(dto.phone);
  }

  /** Step 2 of OTP sign-in. Creates the customer account on first login. */
  @Post('verify-otp')
  async verifyOtp(
    @Body() dto: VerifyOtpDto,
  ): Promise<ReturnType<AuthService['verifyOtpAndLogin']>> {
    return this.auth.verifyOtpAndLogin(dto);
  }

  @Post('refresh')
  async refresh(@Body() dto: RefreshDto): Promise<ReturnType<AuthService['refresh']>> {
    return this.auth.refresh(dto);
  }

  @UseGuards(JwtAuthGuard)
  @Post('logout')
  async logout(
    @CurrentUser() user: JwtPayload,
    @Headers('authorization') authorization: string,
  ): Promise<{ loggedOut: boolean }> {
    const token = authorization?.replace(/^Bearer\s+/i, '') ?? '';
    return this.auth.logout(user, token);
  }

  /** Admin email + password login. Super admin must also pass 2FA (TOTP). */
  @Post('admin/login')
  async adminLogin(@Body() dto: AdminLoginDto): Promise<ReturnType<AuthService['adminLogin']>> {
    return this.auth.adminLogin(dto);
  }
}
