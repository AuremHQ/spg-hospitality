import { BadRequestException, ConflictException, ForbiddenException, NotFoundException } from '@nestjs/common';
import type { JwtPayload } from '../auth/jwt.strategy';
import { generateReferralCode, LoyaltyService } from './loyalty.service';

type MockRepo = {
  find: jest.Mock;
  findOne: jest.Mock;
  save: jest.Mock;
  create: jest.Mock;
  delete: jest.Mock;
};

function mockRepo(): MockRepo {
  return {
    find: jest.fn(),
    findOne: jest.fn(),
    save: jest.fn((entity: unknown) => Promise.resolve(entity)),
    create: jest.fn((values: unknown) => values),
    delete: jest.fn(() => Promise.resolve({ affected: 1 })),
  } as unknown as MockRepo;
}

function user(sub: string, role: string): { sub: string; role: string } {
  return { sub, role };
}

describe('generateReferralCode', () => {
  it('produces SPG-XXXXXX codes', () => {
    expect(generateReferralCode()).toMatch(/^SPG-[A-Z2-9]{6}$/);
  });
});

describe('LoyaltyService', () => {
  let referrals: MockRepo;
  let offers: MockRepo;
  let service: LoyaltyService;
  const superAdmin = user('u-super', 'super_admin') as JwtPayload;
  const customer = user('u-cust', 'customer') as JwtPayload;

  beforeEach(() => {
    referrals = mockRepo();
    offers = mockRepo();
    service = new LoyaltyService(referrals as never, offers as never);
  });

  describe('getOrCreateCode', () => {
    it('returns the existing code instead of minting a second one', async () => {
      referrals.find.mockResolvedValue([
        { id: 'h-1', referrerUserId: 'u-cust', code: 'SPG-ABC123', status: 'pending' },
      ]);
      await expect(service.getOrCreateCode('u-cust')).resolves.toEqual({
        code: 'SPG-ABC123',
        userId: 'u-cust',
      });
      expect(referrals.create).not.toHaveBeenCalled();
    });

    it('generates and stores a code on first request', async () => {
      referrals.find.mockResolvedValue([]);
      referrals.findOne.mockResolvedValue(null);
      const out = await service.getOrCreateCode('u-cust');
      expect(out.code).toMatch(/^SPG-[A-Z2-9]{6}$/);
      expect(referrals.save).toHaveBeenCalled();
    });
  });

  describe('recordReferral', () => {
    const holder = { id: 'h-1', referrerUserId: 'u-ref', code: 'SPG-ABC123', status: 'pending' };

    it('records a referral for a new user with a valid code', async () => {
      referrals.find
        .mockResolvedValueOnce([holder])
        .mockResolvedValueOnce([]);
      const out = await service.recordReferral({ code: 'SPG-ABC123' }, customer);
      expect(out).toMatchObject({ referrerUserId: 'u-ref', referredUserId: 'u-cust', status: 'pending' });
    });

    it('rejects an unknown code, a self-referral, and a second referral', async () => {
      referrals.find.mockResolvedValue([]);
      await expect(service.recordReferral({ code: 'SPG-NOPE' }, customer)).rejects.toThrow(NotFoundException);
      referrals.find.mockResolvedValue([holder]);
      await expect(
        service.recordReferral({ code: 'SPG-ABC123', referredUserId: 'u-ref' }, customer),
      ).rejects.toThrow(BadRequestException);
      referrals.find.mockResolvedValueOnce([holder]).mockResolvedValueOnce([{ id: 'x' }]);
      await expect(service.recordReferral({ code: 'SPG-ABC123' }, customer)).rejects.toThrow(
        ConflictException,
      );
    });
  });

  describe('rewardReferral', () => {
    const referral = { id: 'ref-1', referrerUserId: 'u-ref', referredUserId: 'u-cust', code: 'SPG-ABC123', status: 'pending' };

    it('creates the reward as an offer row and flips the referral to rewarded', async () => {
      referrals.findOne.mockResolvedValue({ ...referral });
      offers.create.mockImplementation((v: unknown) => ({ id: 'off-1', ...(v as object) }));
      const out = await service.rewardReferral(
        'ref-1',
        { restaurantId: 'r-1', type: 'flat_amt', value: 200, validDays: 30 },
        superAdmin,
      );
      expect(out.status).toBe('rewarded');
      expect(out.rewardOfferId).toBe('off-1');
      expect(offers.create).toHaveBeenCalledWith(
        expect.objectContaining({ restaurantId: 'r-1', type: 'flat_amt', value: '200', terms: 'Referral reward' }),
      );
    });

    it('refuses a second reward and a non-super-admin caller', async () => {
      referrals.findOne.mockResolvedValue({ ...referral, status: 'rewarded' });
      await expect(
        service.rewardReferral('ref-1', { restaurantId: 'r-1', type: 'flat_amt', value: 200 }, superAdmin),
      ).rejects.toThrow(ConflictException);
      referrals.findOne.mockResolvedValue({ ...referral });
      await expect(
        service.rewardReferral('ref-1', { restaurantId: 'r-1', type: 'flat_amt', value: 200 }, customer),
      ).rejects.toThrow(ForbiddenException);
    });
  });

  describe('lists', () => {
    it('listMine returns only recorded referrals; listAll is super-admin only', async () => {
      referrals.find.mockResolvedValue([
        { id: 'h-1', referrerUserId: 'u-cust', code: 'SPG-ABC123', status: 'pending' },
        { id: 'r-1', referrerUserId: 'u-cust', referredUserId: 'u-new', code: 'SPG-ABC123', status: 'pending' },
      ]);
      expect(await service.listMine('u-cust')).toHaveLength(1);
      expect(await service.listAll(superAdmin)).toHaveLength(1);
      await expect(service.listAll(customer)).rejects.toThrow(ForbiddenException);
    });
  });
});
