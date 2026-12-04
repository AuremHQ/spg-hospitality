import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { Commission } from '../../database/entities/commission.entity';
import { Remittance } from '../../database/entities/remittance.entity';
import {
  COMMISSION_RATE_NOTE,
  CommissionsService,
  DEFAULT_COMMISSION_RATE,
  DEFAULT_REMITTANCE_PERIOD,
} from './commissions.service';

type MockRepo = {
  find: jest.Mock;
  findOne: jest.Mock;
  save: jest.Mock;
  create: jest.Mock;
};

function mockRepo(): MockRepo {
  return {
    find: jest.fn(),
    findOne: jest.fn(),
    save: jest.fn((entity: unknown) => Promise.resolve(entity)),
    create: jest.fn((values: unknown) => values),
  } as unknown as MockRepo;
}

describe('CommissionsService', () => {
  let repo: MockRepo;
  let remittancesRepo: MockRepo;
  let service: CommissionsService;

  beforeEach(() => {
    repo = mockRepo();
    remittancesRepo = mockRepo();
    service = new CommissionsService(repo as never, remittancesRepo as never);
  });

  describe('calculateCommission', () => {
    it('10% of the §7 worked-example fee ₹1,000 is ₹100', () => {
      expect(service.calculateCommission(1000, 10)).toBe(100);
    });

    it('rounds to paise', () => {
      expect(service.calculateCommission(333, 10)).toBe(33.3);
      expect(service.calculateCommission(999, 7.5)).toBe(74.93);
    });

    it('zero fee or zero rate is zero', () => {
      expect(service.calculateCommission(0, 10)).toBe(0);
      expect(service.calculateCommission(1000, 0)).toBe(0);
    });

    it('rejects a negative fee and a rate outside 0–100', () => {
      expect(() => service.calculateCommission(-1, 10)).toThrow(BadRequestException);
      expect(() => service.calculateCommission(1000, 101)).toThrow(BadRequestException);
    });
  });

  describe('settings', () => {
    it('defaults to the placeholder 10% with the open-question note and weekly remittance', () => {
      expect(DEFAULT_COMMISSION_RATE).toBe(10);
      expect(DEFAULT_REMITTANCE_PERIOD).toBe('weekly');
      expect(service.getSettings()).toEqual({
        rate: 10,
        note: COMMISSION_RATE_NOTE,
        remittancePeriod: 'weekly',
      });
    });

    it('PATCH updates the remittance period; monthly changes the overdue window', async () => {
      service.updateSettings(undefined, 'monthly');
      expect(service.getSettings().remittancePeriod).toBe('monthly');
      expect(() => service.updateSettings(undefined, 'daily' as never)).toThrow(
        BadRequestException,
      );
    });

    it('PATCH updates the rate used by later commissions', async () => {
      service.updateSettings(12.5);
      expect(service.getSettings().rate).toBe(12.5);
      const created = await service.createForTrip({ tripId: 't-1', driverId: 'd-1', fee: 1000 });
      expect(created.commissionDue).toBe(125);
      expect(created.commissionRate).toBe('12.50');
    });

    it('rejects a rate outside 0–100', () => {
      expect(() => service.updateSettings(101)).toThrow(BadRequestException);
      expect(() => service.updateSettings(-1)).toThrow(BadRequestException);
    });
  });

  describe('createForTrip', () => {
    it('records a due commission on the driver fee at the current rate', async () => {
      const created = await service.createForTrip({ tripId: 't-1', driverId: 'd-1', fee: 1000 });
      expect(created).toMatchObject({
        tripId: 't-1',
        driverId: 'd-1',
        fee: 1000,
        commissionRate: '10.00',
        commissionDue: 100,
        status: 'due',
      });
    });

    it('accepts an explicit per-trip rate override', async () => {
      const created = await service.createForTrip({
        tripId: 't-1',
        guideId: 'g-1',
        fee: 2000,
        rate: 5,
      });
      expect(created.commissionDue).toBe(100);
      expect(created.commissionRate).toBe('5.00');
    });

    it('requires exactly one of driverId / guideId', async () => {
      await expect(service.createForTrip({ tripId: 't-1', fee: 1000 })).rejects.toBeInstanceOf(
        BadRequestException,
      );
      await expect(
        service.createForTrip({ tripId: 't-1', driverId: 'd-1', guideId: 'g-1', fee: 1000 }),
      ).rejects.toBeInstanceOf(BadRequestException);
    });
  });

  describe('list', () => {
    it('filters by driver / guide / status', async () => {
      repo.find.mockResolvedValue([]);
      await service.list({ driverId: 'd-1', status: 'due' });
      expect(repo.find).toHaveBeenCalledWith({
        where: { driverId: 'd-1', status: 'due' },
        order: { createdAt: 'DESC' },
      });
    });

    it('a driver listing forces their own id, ignoring the query filter', async () => {
      repo.find.mockResolvedValue([]);
      await service.listForUser({ sub: 'd-1', role: 'driver' }, { driverId: 'd-2' });
      expect(repo.find).toHaveBeenCalledWith({
        where: { driverId: 'd-1' },
        order: { createdAt: 'DESC' },
      });
    });

    it('super admin lists with the query filter as given', async () => {
      repo.find.mockResolvedValue([]);
      await service.listForUser({ sub: 'u-super', role: 'super_admin' }, { status: 'due' });
      expect(repo.find).toHaveBeenCalledWith({
        where: { status: 'due' },
        order: { createdAt: 'DESC' },
      });
    });
  });

  describe('approve / waive', () => {
    it('approve moves due -> received', async () => {
      repo.findOne.mockResolvedValue({ id: 'c-1', status: 'due' } as Commission);
      expect((await service.approve('c-1')).status).toBe('received');
    });

    it('waive moves due -> waived', async () => {
      repo.findOne.mockResolvedValue({ id: 'c-1', status: 'due' } as Commission);
      expect((await service.waive('c-1')).status).toBe('waived');
    });

    it('approve on a received commission is a conflict', async () => {
      repo.findOne.mockResolvedValue({ id: 'c-1', status: 'received' } as Commission);
      await expect(service.approve('c-1')).rejects.toBeInstanceOf(ConflictException);
    });

    it('404s on an unknown commission', async () => {
      repo.findOne.mockResolvedValue(null);
      await expect(service.approve('nope')).rejects.toBeInstanceOf(NotFoundException);
    });
  });

  describe('remittances', () => {
    const driver = { sub: 'u-driver', role: 'driver' };
    const dueCommission = {
      id: 'c-1',
      tripId: 't-1',
      driverId: 'u-driver',
      fee: 1000,
      commissionRate: '10.00',
      commissionDue: 100,
      status: 'due',
      createdAt: new Date('2026-11-20T00:00:00Z'),
    } as Commission;

    beforeEach(() => {
      repo.findOne.mockResolvedValue(dueCommission);
    });

    it('submit records a due remittance with the bank ref', async () => {
      const created = await service.submitRemittance(
        { commissionId: 'c-1', amount: 100, bankRef: 'UTR123456789' },
        driver as never,
      );
      expect(created).toMatchObject({
        commissionId: 'c-1',
        amount: 100,
        bankRef: 'UTR123456789',
        status: 'due',
      });
      expect((created as Remittance).remittedAt).toBeInstanceOf(Date);
    });

    it('submit rejects an amount above the commission due and a non-positive amount', async () => {
      await expect(
        service.submitRemittance({ commissionId: 'c-1', amount: 101 }, driver as never),
      ).rejects.toBeInstanceOf(BadRequestException);
      await expect(
        service.submitRemittance({ commissionId: 'c-1', amount: 0 }, driver as never),
      ).rejects.toBeInstanceOf(BadRequestException);
    });

    it('submit rejects another driver remitting someone else commission', async () => {
      await expect(
        service.submitRemittance({ commissionId: 'c-1', amount: 100 }, {
          sub: 'u-other',
          role: 'driver',
        } as never),
      ).rejects.toBeInstanceOf(ForbiddenException);
    });

    it('submit rejects a commission that is not due', async () => {
      repo.findOne.mockResolvedValue({ ...dueCommission, status: 'received' });
      await expect(
        service.submitRemittance({ commissionId: 'c-1', amount: 100 }, driver as never),
      ).rejects.toBeInstanceOf(ConflictException);
    });

    it('approve moves the remittance due -> received and the commission due -> received', async () => {
      remittancesRepo.findOne.mockResolvedValue({
        id: 'r-1',
        commissionId: 'c-1',
        amount: 100,
        status: 'due',
      } as Remittance);
      const approved = await service.approveRemittance('r-1');
      expect(approved.status).toBe('received');
      expect(approved.approvedAt).toBeInstanceOf(Date);
      expect(repo.save).toHaveBeenCalledWith(
        expect.objectContaining({ id: 'c-1', status: 'received' }),
      );
    });

    it('approve on a received remittance is a conflict', async () => {
      remittancesRepo.findOne.mockResolvedValue({ id: 'r-1', status: 'received' } as Remittance);
      await expect(service.approveRemittance('r-1')).rejects.toBeInstanceOf(ConflictException);
    });

    it('listRemittances scopes a driver to their own commissions only', async () => {
      repo.find.mockResolvedValue([dueCommission]);
      remittancesRepo.find.mockResolvedValue([]);
      await service.listRemittances(driver as never);
      expect(repo.find).toHaveBeenCalledWith({
        where: { driverId: 'u-driver' },
        order: { createdAt: 'DESC' },
      });
      expect(remittancesRepo.find).toHaveBeenCalledWith({
        where: [{ commissionId: 'c-1' }],
        order: { createdAt: 'DESC' },
      });
    });

    it('listRemittances gives super admin everything', async () => {
      remittancesRepo.find.mockResolvedValue([]);
      await service.listRemittances({ sub: 'u-super', role: 'super_admin' } as never);
      expect(remittancesRepo.find).toHaveBeenCalledWith({ order: { createdAt: 'DESC' } });
    });
  });

  describe('overdue', () => {
    it('weekly: a due commission older than 7 days is overdue, a fresh one is not', async () => {
      const now = new Date('2026-12-04T12:00:00Z');
      const all = [
        {
          id: 'c-old',
          tripId: 't-1',
          driverId: 'u-driver',
          fee: 1000,
          commissionRate: '10.00',
          commissionDue: 100,
          status: 'due',
          createdAt: new Date('2026-11-20T00:00:00Z'),
        },
        {
          id: 'c-fresh',
          tripId: 't-2',
          driverId: 'u-driver',
          fee: 500,
          commissionRate: '10.00',
          commissionDue: 50,
          status: 'due',
          createdAt: new Date('2026-12-03T00:00:00Z'),
        },
        {
          id: 'c-paid',
          tripId: 't-3',
          driverId: 'u-driver',
          fee: 500,
          commissionRate: '10.00',
          commissionDue: 50,
          status: 'received',
          createdAt: new Date('2026-11-01T00:00:00Z'),
        },
      ];
      // The real repository filters by status; the mock must do the same.
      repo.find.mockImplementation(({ where }: { where?: Record<string, unknown> }) =>
        Promise.resolve(all.filter((c) => !where?.status || c.status === where.status)),
      );
      const overdue = await service.listOverdue(now);
      expect(overdue.map((o) => o.id)).toEqual(['c-old']);
      expect(overdue[0]).toMatchObject({ dueDate: '2026-11-27', daysOverdue: 7 });
    });

    it('monthly: the same commission is not overdue inside 30 days', async () => {
      service.updateSettings(undefined, 'monthly');
      const now = new Date('2026-12-04T12:00:00Z');
      repo.find.mockResolvedValue([
        {
          id: 'c-old',
          tripId: 't-1',
          driverId: 'u-driver',
          fee: 1000,
          commissionRate: '10.00',
          commissionDue: 100,
          status: 'due',
          createdAt: new Date('2026-11-20T00:00:00Z'),
        },
      ]);
      expect(await service.listOverdue(now)).toEqual([]);
    });
  });
});
