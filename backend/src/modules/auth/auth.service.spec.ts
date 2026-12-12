import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcrypt';
import { AuthService } from './auth.service';
import { MemoryOtpStore, OtpService } from './otp.service';
import { hashToken, MemoryTokenStore } from './token-store';
import { generateTotpSecret, totpCode } from '../../common/utils/totp.util';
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

  it('registers a guest: active at once, PIN stored hashed, tokens back', async () => {
    users.findOne.mockResolvedValue(null);
    const result = await service.register({
      phone: '9876543210',
      name: 'Aarav Sharma',
      role: 'customer',
      pin: '1234',
    });
    expect(result.userId).toBe('user-1');
    expect(result.role).toBe('customer');
    expect(result.status).toBe('active');
    expect((result as { accessToken?: string }).accessToken).toBe('access-user-1');
    const created = users.create.mock.calls[0][0] as Partial<User>;
    expect(created.phone).toBe('+919876543210');
    expect(created.status).toBe('active');
    // The PIN is never stored in plain text.
    expect(created.pinHash).not.toBe('1234');
    expect(await bcrypt.compare('1234', created.pinHash as string)).toBe(true);
  });

  it('registers a partner as pending_approval with no tokens', async () => {
    users.findOne.mockResolvedValue(null);
    const result = await service.register({
      phone: '9876543210',
      name: 'Raj Driver',
      role: 'driver',
      pin: '5678',
      vehicleReg: 'DL1A1234',
      vehicleCategory: 'Sedan',
    });
    expect(result.userId).toBe('user-1');
    expect(result.role).toBe('driver');
    expect(result.status).toBe('pending_approval');
    expect((result as { accessToken?: string }).accessToken).toBeUndefined();
    const created = users.create.mock.calls[0][0] as Partial<User>;
    expect(created.vehicleReg).toBe('DL1A1234');
    expect(created.vehicleCategory).toBe('Sedan');
  });

  it('register rejects a phone that is already registered', async () => {
    users.findOne.mockResolvedValue({ id: 'user-1' } as User);
    await expect(
      service.register({ phone: '9876543210', name: 'Dup', role: 'customer', pin: '1234' }),
    ).rejects.toBeInstanceOf(ConflictException);
  });

  it('login with the right PIN returns tokens and clears the counter', async () => {
    const pinHash = await bcrypt.hash('1234', 10);
    users.findOne.mockResolvedValue({
      id: 'user-1',
      phone: '+919876543210',
      role: 'customer',
      status: 'active',
      pinHash,
      pinFailedAttempts: 2,
      pinLockedUntil: null,
    } as User);
    const result = await service.loginWithPin({ phone: '9876543210', pin: '1234' });
    expect(result.userId).toBe('user-1');
    expect(result.accessToken).toBe('access-user-1');
    const saved = users.save.mock.calls[0][0] as User;
    expect(saved.pinFailedAttempts).toBe(0);
    expect(saved.pinLockedUntil).toBeNull();
  });

  it('login with a wrong PIN counts the attempt and says how many are left', async () => {
    const pinHash = await bcrypt.hash('1234', 10);
    users.findOne.mockResolvedValue({
      id: 'user-1',
      phone: '+919876543210',
      role: 'customer',
      status: 'active',
      pinHash,
      pinFailedAttempts: 0,
      pinLockedUntil: null,
    } as User);
    await expect(
      service.loginWithPin({ phone: '9876543210', pin: '0000' }),
    ).rejects.toThrow('Wrong PIN. 4 attempt(s) left.');
    expect((users.save.mock.calls[0][0] as User).pinFailedAttempts).toBe(1);
  });

  it('login locks the account for 30 minutes after 5 wrong PINs', async () => {
    const pinHash = await bcrypt.hash('1234', 10);
    const account = {
      id: 'user-1',
      phone: '+919876543210',
      role: 'customer',
      status: 'active',
      pinHash,
      pinFailedAttempts: 0,
      pinLockedUntil: null,
    } as User;
    users.findOne.mockResolvedValue(account);
    for (let attempt = 1; attempt <= 4; attempt++) {
      await expect(
        service.loginWithPin({ phone: '9876543210', pin: '0000' }),
      ).rejects.toThrow(`Wrong PIN. ${5 - attempt} attempt(s) left.`);
    }
    await expect(
      service.loginWithPin({ phone: '9876543210', pin: '0000' }),
    ).rejects.toThrow('Too many wrong PINs. Locked for 30 minutes.');
    expect(account.pinFailedAttempts).toBe(5);
    expect(account.pinLockedUntil).toBeInstanceOf(Date);
    // Locked: even the right PIN is refused until the lock expires.
    await expect(
      service.loginWithPin({ phone: '9876543210', pin: '1234' }),
    ).rejects.toThrow('Too many wrong PINs. Try again in 30 minutes.');
  });

  it('login after the 30-minute lock expires gives a fresh 5 tries', async () => {
    const pinHash = await bcrypt.hash('1234', 10);
    const account = {
      id: 'user-1',
      phone: '+919876543210',
      role: 'customer',
      status: 'active',
      pinHash,
      pinFailedAttempts: 5,
      pinLockedUntil: new Date(Date.now() - 1000),
    } as User;
    users.findOne.mockResolvedValue(account);
    await expect(
      service.loginWithPin({ phone: '9876543210', pin: '0000' }),
    ).rejects.toThrow('Wrong PIN. 4 attempt(s) left.');
    expect(account.pinFailedAttempts).toBe(1);
    expect(account.pinLockedUntil).toBeNull();
    const result = await service.loginWithPin({ phone: '9876543210', pin: '1234' });
    expect(result.accessToken).toBe('access-user-1');
  });

  it('login refuses a partner who is still waiting for approval', async () => {
    const pinHash = await bcrypt.hash('1234', 10);
    users.findOne.mockResolvedValue({
      id: 'user-1',
      phone: '+919876543210',
      role: 'driver',
      status: 'pending_approval',
      pinHash,
      pinFailedAttempts: 0,
    } as User);
    await expect(
      service.loginWithPin({ phone: '9876543210', pin: '1234' }),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('login refuses an account with no PIN set', async () => {
    users.findOne.mockResolvedValue({
      id: 'user-1',
      phone: '+919876543210',
      role: 'customer',
      status: 'active',
      pinHash: undefined,
      pinFailedAttempts: 0,
    } as User);
    await expect(
      service.loginWithPin({ phone: '9876543210', pin: '1234' }),
    ).rejects.toThrow('No PIN is set on this account');
  });

  it('login refuses an unknown number', async () => {
    users.findOne.mockResolvedValue(null);
    await expect(
      service.loginWithPin({ phone: '9876543210', pin: '1234' }),
    ).rejects.toThrow('No account with this number');
  });

  it('change PIN works with the right old PIN and rejects a wrong one', async () => {
    const account = {
      id: 'user-1',
      role: 'customer',
      pinHash: await bcrypt.hash('1234', 10),
      pinFailedAttempts: 1,
      pinLockedUntil: new Date(Date.now() + 1000),
    } as User;
    users.findOne.mockResolvedValue(account);
    await expect(
      service.changePin({ sub: 'user-1', role: 'customer' }, { oldPin: '0000', newPin: '5678' }),
    ).rejects.toThrow('The old PIN is wrong.');
    const result = await service.changePin(
      { sub: 'user-1', role: 'customer' },
      { oldPin: '1234', newPin: '5678' },
    );
    expect(result.changed).toBe(true);
    expect(await bcrypt.compare('5678', account.pinHash as string)).toBe(true);
    expect(account.pinFailedAttempts).toBe(0);
    expect(account.pinLockedUntil).toBeNull();
  });

  it('admin PIN reset sets the new PIN and clears the lock', async () => {
    const account = {
      id: 'user-1',
      phone: '+919876543210',
      role: 'driver',
      status: 'active',
      pinHash: await bcrypt.hash('1234', 10),
      pinFailedAttempts: 5,
      pinLockedUntil: new Date(Date.now() + 30 * 60 * 1000),
    } as User;
    users.findOne.mockResolvedValue(account);
    const result = await service.adminResetPin('user-1', { newPin: '9999' });
    expect(result.reset).toBe(true);
    expect(await bcrypt.compare('9999', account.pinHash as string)).toBe(true);
    expect(account.pinFailedAttempts).toBe(0);
    expect(account.pinLockedUntil).toBeNull();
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
