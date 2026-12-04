import {
  BadRequestException,
  Inject,
  Injectable,
  Logger,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { InjectRepository } from '@nestjs/typeorm';
import * as bcrypt from 'bcrypt';
import { randomUUID } from 'crypto';
import type { StringValue } from 'ms';
import { Repository } from 'typeorm';
import { User } from '../../database/entities/user.entity';
import { maskPhone, normalizeIndianMobile } from '../../common/utils/phone.util';
import { verifyTotp } from '../../common/utils/totp.util';
import { OtpService } from './otp.service';
import { hashToken, type TokenStore } from './token-store';
import { TOKEN_STORE } from './tokens';
import type { AdminLoginDto, RefreshDto, VerifyOtpDto } from './dto/auth.dto';
import type { JwtPayload } from './jwt.strategy';

export interface TokenPair {
  accessToken: string;
  refreshToken: string;
  expiresIn: string;
}

const ADMIN_ROLES = ['super_admin', 'restaurant_admin', 'hotel_admin'];

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);
  private readonly accessExpiresIn: string;
  private readonly refreshExpiresIn: string;
  private readonly refreshSecret: string;

  constructor(
    @InjectRepository(User) private readonly users: Repository<User>,
    private readonly jwt: JwtService,
    private readonly otp: OtpService,
    @Inject(TOKEN_STORE) private readonly tokens: TokenStore,
    configService: ConfigService,
  ) {
    this.accessExpiresIn = configService.get<string>('app.jwtExpiresIn') ?? '15m';
    this.refreshExpiresIn = configService.get<string>('app.jwtRefreshExpiresIn') ?? '7d';
    this.refreshSecret = configService.getOrThrow<string>('app.jwtRefreshSecret');
  }

  async sendOtp(phone: string): Promise<{ sent: boolean }> {
    const normalized = normalizeIndianMobile(phone);
    if (!normalized) throw new BadRequestException('Enter a valid Indian mobile number');
    const result = await this.otp.sendOtp(normalized);
    if (!result.ok) {
      throw new BadRequestException('Too many OTP attempts. Account locked for 30 minutes.');
    }
    return { sent: true };
  }

  async verifyOtpAndLogin(
    dto: VerifyOtpDto,
  ): Promise<TokenPair & { userId: string; role: string }> {
    const normalized = normalizeIndianMobile(dto.phone);
    if (!normalized) throw new BadRequestException('Enter a valid Indian mobile number');
    const result = await this.otp.verifyOtp(normalized, dto.otp);
    if (!result.ok) {
      if (result.reason === 'locked') {
        throw new BadRequestException('Too many wrong attempts. Locked for 30 minutes.');
      }
      if (result.reason === 'expired') {
        throw new BadRequestException('OTP expired. Please request a new one.');
      }
      throw new BadRequestException(
        result.reason === 'not_found'
          ? 'No OTP was sent to this number. Please request one first.'
          : `Wrong OTP. ${result.attemptsLeft} attempt(s) left.`,
      );
    }
    let user = await this.users.findOne({ where: { phone: normalized } });
    if (!user) {
      user = this.users.create({
        phone: normalized,
        name: dto.name ?? undefined,
        role: 'customer',
        status: 'active',
      });
      user = await this.users.save(user);
      this.logger.log(`New customer signed up via OTP: ${maskPhone(normalized)}`);
    }
    if (user.status !== 'active') {
      throw new UnauthorizedException('This account is not active. Contact SPG support.');
    }
    const deviceId = dto.deviceId ?? 'unknown-device';
    const pair = await this.issueTokens(user, deviceId);
    return { ...pair, userId: user.id, role: user.role };
  }

  async refresh(dto: RefreshDto): Promise<TokenPair> {
    let payload: JwtPayload & { jti?: string };
    try {
      payload = this.jwt.verify<JwtPayload & { jti?: string }>(dto.refreshToken, {
        secret: this.refreshSecret,
      });
    } catch {
      throw new UnauthorizedException('Refresh token is invalid or expired');
    }
    const deviceId = dto.deviceId ?? payload.deviceId ?? 'unknown-device';
    if (payload.deviceId && payload.deviceId !== deviceId) {
      throw new UnauthorizedException('Refresh token was issued for a different device');
    }
    const stored = await this.tokens.getRefresh(payload.sub, deviceId);
    if (!stored || stored !== hashToken(dto.refreshToken)) {
      throw new UnauthorizedException('Refresh token is invalid or expired');
    }
    const user = await this.users.findOne({ where: { id: payload.sub } });
    if (!user || user.status !== 'active') {
      throw new UnauthorizedException('Account is not active');
    }
    // Rotate: old refresh token is replaced by the new one.
    return this.issueTokens(user, deviceId);
  }

  async logout(user: JwtPayload, accessToken: string): Promise<{ loggedOut: boolean }> {
    const deviceId = user.deviceId ?? 'unknown-device';
    await this.tokens.deleteRefresh(user.sub, deviceId);
    const decoded = this.jwt.decode(accessToken) as { jti?: string; exp?: number } | null;
    if (decoded?.jti) {
      const ttlMs = decoded.exp ? Math.max(0, decoded.exp * 1000 - Date.now()) : 15 * 60 * 1000;
      await this.tokens.blockAccess(decoded.jti, ttlMs);
    }
    return { loggedOut: true };
  }

  async adminLogin(
    dto: AdminLoginDto,
  ): Promise<TokenPair & { userId: string; role: string; totpRequired: boolean }> {
    const user = await this.users.findOne({ where: { email: dto.email } });
    if (!user || !ADMIN_ROLES.includes(user.role) || !user.passwordHash) {
      throw new UnauthorizedException('Invalid email or password');
    }
    const passwordOk = await bcrypt.compare(dto.password, user.passwordHash);
    if (!passwordOk) throw new UnauthorizedException('Invalid email or password');
    if (user.status !== 'active') {
      throw new UnauthorizedException('This account is not active');
    }
    if (user.role === 'super_admin') {
      if (!user.totpEnabled || !user.totpSecret) {
        throw new UnauthorizedException('2FA setup is required for the super admin account');
      }
      if (!dto.totpCode || !verifyTotp(user.totpSecret, dto.totpCode)) {
        throw new UnauthorizedException('Invalid 2FA code');
      }
    }
    const pair = await this.issueTokens(user, 'admin-console');
    return { ...pair, userId: user.id, role: user.role, totpRequired: false };
  }

  private async issueTokens(user: User, deviceId: string): Promise<TokenPair> {
    const accessJti = randomUUID();
    const refreshJti = randomUUID();
    const base: JwtPayload = {
      sub: user.id,
      phone: user.phone ?? undefined,
      email: user.email ?? undefined,
      role: user.role,
      deviceId,
    };
    const accessToken = this.jwt.sign(
      { ...base, jti: accessJti },
      { expiresIn: this.accessExpiresIn as StringValue },
    );
    const refreshToken = this.jwt.sign(
      { ...base, jti: refreshJti },
      {
        secret: this.refreshSecret,
        expiresIn: this.refreshExpiresIn as StringValue,
      },
    );
    await this.tokens.storeRefresh(
      user.id,
      deviceId,
      hashToken(refreshToken),
      7 * 24 * 60 * 60 * 1000,
    );
    return { accessToken, refreshToken, expiresIn: this.accessExpiresIn };
  }
}
