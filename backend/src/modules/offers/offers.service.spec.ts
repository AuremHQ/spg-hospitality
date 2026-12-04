import { BadRequestException, ForbiddenException, NotFoundException } from '@nestjs/common';
import type { JwtPayload } from '../auth/jwt.strategy';
import { isOfferLive, OffersService } from './offers.service';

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

const NOW = new Date('2026-12-04T12:00:00Z');

function offer(over: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    id: 'o-1',
    restaurantId: 'r-1',
    type: 'flat_pct',
    value: '10',
    validFrom: new Date('2026-12-01T00:00:00Z'),
    validTo: new Date('2026-12-31T00:00:00Z'),
    terms: 'test',
    status: 'active',
    repeatCustomer: false,
    ...over,
  };
}

describe('OffersService', () => {
  let offers: MockRepo;
  let restaurants: MockRepo;
  let service: OffersService;
  const superAdmin = user('u-super', 'super_admin') as JwtPayload;
  const owner = user('u-owner', 'restaurant_admin') as JwtPayload;
  const other = user('u-other', 'restaurant_admin') as JwtPayload;

  beforeEach(() => {
    offers = mockRepo();
    restaurants = mockRepo();
    restaurants.findOne.mockResolvedValue({ id: 'r-1', adminUserId: 'u-owner' });
    service = new OffersService(offers as never, restaurants as never);
  });

  describe('isOfferLive', () => {
    it('live inside its window, dead outside it or when inactive', () => {
      expect(isOfferLive(offer() as never, NOW)).toBe(true);
      expect(isOfferLive(offer({ validTo: new Date('2026-12-03T00:00:00Z') }) as never, NOW)).toBe(
        false,
      );
      expect(isOfferLive(offer({ status: 'inactive' }) as never, NOW)).toBe(false);
    });
  });

  describe('listPublic', () => {
    it('returns live offers only, paginated {items, meta}', async () => {
      offers.find.mockResolvedValue([
        offer(),
        offer({ id: 'o-2', validTo: new Date('2026-12-03T00:00:00Z') }),
        offer({ id: 'o-3', status: 'inactive' }),
      ]);
      const out = await service.listPublic('r-1', {}, NOW);
      expect(out.meta).toEqual({ total: 1, page: 1, limit: 20 });
      expect(out.items.map((o) => o.id)).toEqual(['o-1']);
    });

    it('404s for an unknown restaurant', async () => {
      restaurants.findOne.mockResolvedValue(null);
      await expect(service.listPublic('r-x', {}, NOW)).rejects.toThrow(NotFoundException);
    });

    it('filters repeat-customer offers when asked', async () => {
      offers.find.mockResolvedValue([offer(), offer({ id: 'o-2', repeatCustomer: true })]);
      const out = await service.listPublic('r-1', { repeatCustomer: 'true' }, NOW);
      expect(out.items.map((o) => o.id)).toEqual(['o-2']);
    });
  });

  describe('listAllLive (merge fix)', () => {
    it('lists live offers across all restaurants, paginated {items, meta}', async () => {
      offers.find.mockResolvedValue([
        offer(),
        offer({ id: 'o-2', restaurantId: 'r-2', repeatCustomer: true }),
        offer({ id: 'o-3', validTo: new Date('2026-12-03T00:00:00Z') }),
        offer({ id: 'o-4', status: 'inactive' }),
      ]);
      const out = await service.listAllLive({}, NOW);
      expect(out.meta).toEqual({ total: 2, page: 1, limit: 20 });
      expect(out.items.map((o) => o.id)).toEqual(['o-1', 'o-2']);
    });

    it('filters repeat-customer offers when asked', async () => {
      offers.find.mockResolvedValue([offer(), offer({ id: 'o-2', repeatCustomer: true })]);
      const out = await service.listAllLive({ repeatCustomer: 'true' }, NOW);
      expect(out.items.map((o) => o.id)).toEqual(['o-2']);
    });
  });

  describe('create', () => {
    const dto = { type: 'flat_pct', value: 10, validFrom: '2026-12-05', validTo: '2026-12-31' };

    it('creates an active offer for the owning restaurant admin', async () => {
      const created = await service.create('r-1', dto, owner);
      expect(created).toMatchObject({
        restaurantId: 'r-1',
        type: 'flat_pct',
        value: '10',
        status: 'active',
      });
    });

    it('resolves literal "me" for the owning restaurant admin', async () => {
      await service.create('me', dto, owner);
      expect(restaurants.findOne).toHaveBeenCalledWith({ where: { adminUserId: 'u-owner' } });
    });

    it('rejects a flat_pct over 100 and a backwards window', async () => {
      await expect(service.create('r-1', { ...dto, value: 101 }, owner)).rejects.toThrow(
        BadRequestException,
      );
      await expect(
        service.create('r-1', { ...dto, validFrom: '2026-12-31', validTo: '2026-12-05' }, owner),
      ).rejects.toThrow(BadRequestException);
    });

    it('forbids a restaurant admin who does not own the restaurant', async () => {
      await expect(service.create('r-1', dto, other)).rejects.toThrow(ForbiddenException);
    });
  });

  describe('update / expire', () => {
    it('updates value and flags a repeat-customer offer', async () => {
      offers.findOne.mockResolvedValue(offer());
      const updated = await service.update(
        'r-1',
        'o-1',
        { value: 25, repeatCustomer: true },
        superAdmin,
      );
      expect(updated).toMatchObject({ value: '25', repeatCustomer: true });
    });

    it('expire flips status to inactive and keeps the row', async () => {
      offers.findOne.mockResolvedValue(offer());
      const expired = await service.expire('r-1', 'o-1', superAdmin);
      expect(expired.status).toBe('inactive');
      expect(offers.save).toHaveBeenCalled();
    });

    it('404s on an unknown offer', async () => {
      offers.findOne.mockResolvedValue(null);
      await expect(service.expire('r-1', 'o-x', superAdmin)).rejects.toThrow(NotFoundException);
    });
  });

  describe('listAll', () => {
    it('super admin gets a bare array; others are forbidden', async () => {
      offers.find.mockResolvedValue([offer()]);
      expect(await service.listAll(superAdmin)).toHaveLength(1);
      await expect(service.listAll(owner)).rejects.toThrow(ForbiddenException);
    });
  });
});
