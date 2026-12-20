import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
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
import type {
  AdminLoginDto,
  AdminResetPinDto,
  ChangePinDto,
  LoginPinDto,
  RefreshDto,
  RegisterDto,
  VerifyOtpDto,
} from './dto/auth.dto';
import type { JwtPayload } from './jwt.strategy';

export interface TokenPair {
  accessToken: string;
  refreshToken: string;
  expiresIn: string;
}

/**
 * PIN login rules (blueprint §12, §13; Item 4, Dec 5 2026) — the same
 * lockout the OTP policy had: 5 wrong PINs lock the account for
 * 30 minutes. PINs are bcrypt-hashed (12 rounds, same as admin
 * passwords) and never stored or logged in plain text.
 */
export const PIN_MAX_ATTEMPTS = 5;
export const PIN_LOCK_MS = 30 * 60 * 1000;
export const PIN_BCRYPT_ROUNDS = 12;

/** Roles that register through the app (admin roles never self-register). */
const SELF_SERVICE_ROLES = ['customer', 'driver', 'guide', 'company'];

/** Partner roles need super-admin approval before they can sign in. */
const PARTNER_ROLES = ['driver', 'guide', 'company'];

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

  // ---- PIN login (Item 4, Dec 5 2026; blueprint §12, §13) ----
  // OTP is dropped as the login method (no PAN/GST for DLT, so no SMS
  // OTP). The OTP module stays in the code but no login path calls it.

  /**
   * Register with a 4–6 digit PIN. Guests (role `customer`) are active
   * at once and get tokens back; partners (driver/guide/company)
   * register as `pending_approval` and get NO tokens — super admin
   * must approve them first (see UsersService.approvePartner).
   * The per-role profile fields ride on the user so the admin
   * approval queue can see them.
   */
  async register(
    dto: RegisterDto,
  ): Promise<
    | (TokenPair & { userId: string; role: string; status: string })
    | { userId: string; role: string; status: string }
  > {
    const normalized = normalizeIndianMobile(dto.phone);
    if (!normalized) throw new BadRequestException('Enter a valid Indian mobile number');
    if (!SELF_SERVICE_ROLES.includes(dto.role)) {
      throw new BadRequestException('Pick a valid role to register');
    }
    const existing = await this.users.findOne({ where: { phone: normalized } });
    if (existing) {
      throw new ConflictException('This mobile number is already registered. Sign in instead.');
    }
    const pinHash = await bcrypt.hash(dto.pin, PIN_BCRYPT_ROUNDS);
    const isPartner = PARTNER_ROLES.includes(dto.role);
    let user = this.users.create({
      phone: normalized,
      name: dto.name,
      email: dto.email ?? undefined,
      role: dto.role,
      status: isPartner ? 'pending_approval' : 'active',
      pinHash,
      pinFailedAttempts: 0,
      pinLockedUntil: null,
      languages: dto.languages ?? [],
      area: dto.area ?? undefined,
      vehicleReg: dto.vehicleReg ?? undefined,
      vehicleCategory: dto.vehicleCategory ?? undefined,
      companyName: dto.companyName ?? undefined,
      managerName: dto.managerName ?? undefined,
      contactPhone: dto.contactPhone ?? undefined,
      country: dto.country ?? undefined,
    });
    user = await this.users.save(user);
    this.logger.log(
      `New ${dto.role} registered (${maskPhone(normalized)}): ${user.status}`,
    );
    if (isPartner) {
      return { userId: user.id, role: user.role, status: user.status };
    }
    const deviceId = dto.deviceId ?? 'unknown-device';
    const pair = await this.issueTokens(user, deviceId);
    return { ...pair, userId: user.id, role: user.role, status: user.status };
  }

  /**
   * Sign in with phone + PIN. Reuses the Phase 0 JWT/refresh +
   * device binding (issueTokens). 5 wrong PINs lock the account for
   * 30 minutes; a lock that has expired gives the user a fresh 5 tries.
   */
  async loginWithPin(
    dto: LoginPinDto,
  ): Promise<TokenPair & { userId: string; role: string; status: string }> {
    const normalized = normalizeIndianMobile(dto.phone);
    if (!normalized) throw new BadRequestException('Enter a valid Indian mobile number');
    const user = await this.users.findOne({ where: { phone: normalized } });
    if (!user) {
      throw new UnauthorizedException('No account with this number. Register first.');
    }
    if (user.status === 'pending_approval') {
      throw new ForbiddenException(
        'Your account is waiting for SPG approval. We will call you once it is checked.',
      );
    }
    if (user.status !== 'active') {
      throw new UnauthorizedException('This account is not active. Contact SPG support.');
    }
    const now = Date.now();
    if (user.pinLockedUntil && user.pinLockedUntil.getTime() > now) {
      throw new BadRequestException('Too many wrong PINs. Try again in 30 minutes.');
    }
    if (!user.pinHash) {
      throw new UnauthorizedException('No PIN is set on this account. Contact SPG support.');
    }
    const pinOk = await bcrypt.compare(dto.pin, user.pinHash);
    if (!pinOk) {
      // A lock that expired gives a fresh set of tries.
      const attempts =
        user.pinLockedUntil && user.pinLockedUntil.getTime() <= now
          ? 1
          : (user.pinFailedAttempts ?? 0) + 1;
      user.pinFailedAttempts = attempts;
      if (attempts >= PIN_MAX_ATTEMPTS) {
        user.pinLockedUntil = new Date(now + PIN_LOCK_MS);
        await this.users.save(user);
        throw new BadRequestException('Too many wrong PINs. Locked for 30 minutes.');
      }
      user.pinLockedUntil = null;
      await this.users.save(user);
      throw new BadRequestException(
        `Wrong PIN. ${PIN_MAX_ATTEMPTS - attempts} attempt(s) left.`,
      );
    }
    user.pinFailedAttempts = 0;
    user.pinLockedUntil = null;
    await this.users.save(user);
    const deviceId = dto.deviceId ?? 'unknown-device';
    const pair = await this.issueTokens(user, deviceId);
    return { ...pair, userId: user.id, role: user.role, status: user.status };
  }

  /** Change your own PIN — the old PIN must match first. */
  async changePin(user: JwtPayload, dto: ChangePinDto): Promise<{ changed: boolean }> {
    const account = await this.users.findOne({ where: { id: user.sub } });
    if (!account) throw new NotFoundException('User not found');
    if (!account.pinHash) {
      throw new BadRequestException('No PIN is set on this account. Contact SPG support.');
    }
    const oldOk = await bcrypt.compare(dto.oldPin, account.pinHash);
    if (!oldOk) throw new BadRequestException('The old PIN is wrong.');
    account.pinHash = await bcrypt.hash(dto.newPin, PIN_BCRYPT_ROUNDS);
    account.pinFailedAttempts = 0;
    account.pinLockedUntil = null;
    await this.users.save(account);
    return { changed: true };
  }

  /**
   * Super admin resets a user's PIN after verifying identity by
   * calling the registered number — no OTP anywhere in this flow.
   * Also clears any lock and the failed-attempt counter.
   */
  async adminResetPin(
    userId: string,
    dto: AdminResetPinDto,
  ): Promise<{ reset: boolean; userId: string; role: string; status: string }> {
    const account = await this.users.findOne({ where: { id: userId } });
    if (!account) throw new NotFoundException(`User ${userId} not found`);
    account.pinHash = await bcrypt.hash(dto.newPin, PIN_BCRYPT_ROUNDS);
    account.pinFailedAttempts = 0;
    account.pinLockedUntil = null;
    await this.users.save(account);
    this.logger.log(`PIN reset by admin for user ${userId} (${maskPhone(account.phone ?? '')})`);
    return { reset: true, userId: account.id, role: account.role, status: account.status };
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
