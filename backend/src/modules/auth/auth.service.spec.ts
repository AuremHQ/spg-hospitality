import { BadRequestException, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcrypt';
import { AuthService } from './auth.service';
import { MemoryOtpStore, OtpService } from './otp.service';
import { hashToken, MemoryTokenStore } from './token-store';
import { generateTotpSecret, totpCode } from '../../common/utils/totp.util';
import { newOtpRecord } from '../../common/utils/otp.util';
import type { User } from '../../database/entities/user.entity';

function configService(): ConfigService {
  const values: Record<string, string> = {
    'app.jwtExpiresIn': '15m',
    'app.jwtRefreshExpiresIn': '7d',
    'app.jwtRefreshSecret': 'refresh-secret',
    'app.otpPepper': 'test-pepper',
  };
  return {
    get: (key: string): string | undefined => values[key],
    getOrThrow: (key: string): string => {
      const value = values[key];
      if (value === undefined) throw new Error(`Missing ${key}`);
      return value;
    },
  } as unknown as ConfigService;
}

describe('AuthService', () => {
  let service: AuthService;
  let otpStore: MemoryOtpStore;
  let tokenStore: MemoryTokenStore;
  let users: {
    findOne: jest.Mock;
    create: jest.Mock;
    save: jest.Mock;
  };
  let jwt: {
    sign: jest.Mock;
    verify: jest.Mock;
    decode: jest.Mock;
  };

  beforeEach(() => {
    otpStore = new MemoryOtpStore();
    tokenStore = new MemoryTokenStore();
    users = {
      findOne: jest.fn(),
      create: jest.fn((input: Partial<User>) => ({ ...input, id: 'user-1' })),
      save: jest.fn(async (user: User) => user),
    };
    jwt = {
      sign: jest.fn((payload: Record<string, unknown>, options?: Record<string, unknown>) =>
        options?.secret === 'refresh-secret'
          ? 'refresh-token-fixed'
          : `access-${String(payload.sub)}`,
      ),
      verify: jest.fn(),
      decode: jest.fn(() => ({ jti: 'jti-1', exp: Math.floor(Date.now() / 1000) + 900 })),
    };
    service = new AuthService(
      users as never,
      jwt as unknown as JwtService,
      new OtpService(otpStore, configService()),
      tokenStore,
      configService(),
    );
  });

  it('verifies a correct OTP and creates a new customer on first login', async () => {
    await otpStore.set('otp:+919876543210', newOtpRecord('123456', 'test-pepper'), 600_000);
    users.findOne.mockResolvedValue(null);
    const result = await service.verifyOtpAndLogin({ phone: '9876543210', otp: '123456' });
    expect(result.userId).toBe('user-1');
    expect(result.role).toBe('customer');
    expect(result.accessToken).toBe('access-user-1');
    expect(users.create).toHaveBeenCalledWith(
      expect.objectContaining({ phone: '+919876543210', role: 'customer' }),
    );
  });

  it('rejects a wrong OTP', async () => {
    await otpStore.set('otp:+919876543210', newOtpRecord('123456', 'test-pepper'), 600_000);
    await expect(service.verifyOtpAndLogin({ phone: '9876543210', otp: '000000' })).rejects.toThrow(
      BadRequestException,
    );
  });

  it('rejects a login when no OTP was sent', async () => {
    await expect(service.verifyOtpAndLogin({ phone: '9876543210', otp: '123456' })).rejects.toThrow(
      BadRequestException,
    );
  });

  it('admin login rejects a wrong password', async () => {
    const passwordHash = await bcrypt.hash('correct-password-123', 10);
    users.findOne.mockResolvedValue({
      id: 'admin-1',
      email: 'admin@spghospitality.com',
      role: 'restaurant_admin',
      status: 'active',
      passwordHash,
    } as User);
    await expect(
      service.adminLogin({ email: 'admin@spghospitality.com', password: 'wrong-password' }),
    ).rejects.toThrow(UnauthorizedException);
  });

  it('super admin login requires a valid 2FA code', async () => {
    const secret = generateTotpSecret();
    const passwordHash = await bcrypt.hash('correct-password-123', 10);
    users.findOne.mockResolvedValue({
      id: 'admin-1',
      email: 'admin@spghospitality.com',
      role: 'super_admin',
      status: 'active',
      passwordHash,
      totpSecret: secret,
      totpEnabled: true,
    } as User);
    await expect(
      service.adminLogin({ email: 'admin@spghospitality.com', password: 'correct-password-123' }),
    ).rejects.toThrow(UnauthorizedException);
    const result = await service.adminLogin({
      email: 'admin@spghospitality.com',
      password: 'correct-password-123',
      totpCode: totpCode(secret),
    });
    expect(result.role).toBe('super_admin');
  });

  it('refresh rotates tokens when the stored refresh token matches', async () => {
    await tokenStore.storeRefresh('user-1', 'dev-1', hashToken('refresh-token-fixed'), 604_800_000);
    jwt.verify.mockReturnValue({ sub: 'user-1', deviceId: 'dev-1' });
    users.findOne.mockResolvedValue({ id: 'user-1', status: 'active', role: 'customer' } as User);
    const result = await service.refresh({
      refreshToken: 'refresh-token-fixed',
      deviceId: 'dev-1',
    });
    expect(result.accessToken).toBe('access-user-1');
    expect(result.refreshToken).toBe('refresh-token-fixed');
  });

  it('refresh rejects a token bound to a different device', async () => {
    jwt.verify.mockReturnValue({ sub: 'user-1', deviceId: 'dev-1' });
    await expect(
      service.refresh({ refreshToken: 'refresh-token-fixed', deviceId: 'other-device' }),
    ).rejects.toThrow(UnauthorizedException);
  });
});
