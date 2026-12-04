import { ConflictException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { Restaurant } from '../../database/entities/restaurant.entity';
import { Walkin } from '../../database/entities/walkin.entity';
import type { JwtPayload } from '../auth/jwt.strategy';
import { WalkinsService } from './walkins.service';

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

const moets = {
  id: 'r-moets',
  name: 'Moets Since 1965',
  status: 'approved',
  adminUserId: 'u-rest-admin',
} as unknown as Restaurant;

function walkin(id: string, overrides: Partial<Walkin> = {}): Walkin {
  return {
    id,
    restaurantId: 'r-moets',
    partySize: 2,
    guestName: 'Guest',
    guestPhone: '9876543210',
    waitlistNumber: 1,
    estimatedWaitMinutes: 10,
    status: 'waiting',
    joinedAt: new Date('2026-12-04T12:00:00Z'),
    ...overrides,
  } as Walkin;
}

function user(sub: string, role: string): JwtPayload {
  return { sub, role };
}

describe('WalkinsService', () => {
  let walkins: MockRepo;
  let restaurants: MockRepo;
  let service: WalkinsService;

  beforeEach(() => {
    walkins = mockRepo();
    restaurants = mockRepo();
    service = new WalkinsService(walkins as never, restaurants as never);
    restaurants.findOne.mockResolvedValue(moets);
  });

  describe('join', () => {
    it('first party of the day gets number 1 and a 10-minute wait', async () => {
      walkins.find.mockResolvedValue([]);
      const saved = await service.join('r-moets', {
        partySize: 2,
        guestName: 'Asha',
        guestPhone: '9876543210',
      });
      expect(walkins.create).toHaveBeenCalledWith(
        expect.objectContaining({
          restaurantId: 'r-moets',
          partySize: 2,
          guestName: 'Asha',
          waitlistNumber: 1,
          estimatedWaitMinutes: 10,
          status: 'waiting',
        }),
      );
      expect(saved.waitlistNumber).toBe(1);
    });

    it('numbers continue per restaurant per day and wait grows by 10 per party ahead', async () => {
      walkins.find.mockResolvedValue([
        walkin('w-1', { waitlistNumber: 1, status: 'waiting' }),
        walkin('w-2', { waitlistNumber: 2, status: 'called' }),
        walkin('w-3', { waitlistNumber: 3, status: 'seated' }),
      ]);
      const saved = await service.join('r-moets', {
        partySize: 4,
        guestName: 'Ravi',
        guestPhone: '9876500000',
      });
      // 2 active parties ahead (waiting + called; seated no longer waits).
      expect(saved.waitlistNumber).toBe(4);
      expect(saved.estimatedWaitMinutes).toBe(30);
    });

    it('404s for an unknown restaurant', async () => {
      restaurants.findOne.mockResolvedValue(null);
      await expect(
        service.join('r-nope', { partySize: 2, guestName: 'Asha', guestPhone: '9876543210' }),
      ).rejects.toBeInstanceOf(NotFoundException);
    });
  });

  describe('list', () => {
    it('returns the live queue first, in join order', async () => {
      walkins.find.mockResolvedValue([
        walkin('w-seated', {
          status: 'seated',
          joinedAt: new Date('2026-12-04T11:00:00Z'),
        }),
        walkin('w-2', { status: 'called', joinedAt: new Date('2026-12-04T12:10:00Z') }),
        walkin('w-1', { status: 'waiting', joinedAt: new Date('2026-12-04T12:00:00Z') }),
        walkin('w-left', { status: 'left', joinedAt: new Date('2026-12-04T11:30:00Z') }),
      ]);
      const result = await service.list('r-moets', user('u-rest-admin', 'restaurant_admin'));
      expect(result.map((w) => w.id)).toEqual(['w-1', 'w-2', 'w-seated', 'w-left']);
    });

    it('403s when another restaurant admin lists the queue', async () => {
      walkins.find.mockResolvedValue([]);
      await expect(
        service.list('r-moets', user('u-other-admin', 'restaurant_admin')),
      ).rejects.toBeInstanceOf(ForbiddenException);
    });

    it('lets super admin list any restaurant queue', async () => {
      walkins.find.mockResolvedValue([]);
      await service.list('r-moets', user('u-super', 'super_admin'));
      expect(walkins.find).toHaveBeenCalled();
    });

    it('404s for an unknown restaurant', async () => {
      restaurants.findOne.mockResolvedValue(null);
      await expect(service.list('r-nope', user('u-super', 'super_admin'))).rejects.toBeInstanceOf(
        NotFoundException,
      );
    });
  });

  describe('transitions', () => {
    it('call: waiting → called and stamps calledAt', async () => {
      const w = walkin('w-1', { status: 'waiting' });
      walkins.findOne.mockResolvedValue(w);
      const saved = await service.call('w-1', user('u-rest-admin', 'restaurant_admin'));
      expect(saved.status).toBe('called');
      expect(saved.calledAt).toBeInstanceOf(Date);
    });

    it('ready: called → ready', async () => {
      walkins.findOne.mockResolvedValue(walkin('w-1', { status: 'called' }));
      const saved = await service.ready('w-1', user('u-rest-admin', 'restaurant_admin'));
      expect(saved.status).toBe('ready');
    });

    it('seated: ready → seated and stamps seatedAt', async () => {
      walkins.findOne.mockResolvedValue(walkin('w-1', { status: 'ready' }));
      const saved = await service.seated('w-1', user('u-rest-admin', 'restaurant_admin'));
      expect(saved.status).toBe('seated');
      expect(saved.seatedAt).toBeInstanceOf(Date);
    });

    it('seated: called → seated is allowed (direct seating)', async () => {
      walkins.findOne.mockResolvedValue(walkin('w-1', { status: 'called' }));
      const saved = await service.seated('w-1', user('u-rest-admin', 'restaurant_admin'));
      expect(saved.status).toBe('seated');
    });

    it('left: waiting → left', async () => {
      walkins.findOne.mockResolvedValue(walkin('w-1', { status: 'waiting' }));
      const saved = await service.left('w-1', user('u-rest-admin', 'restaurant_admin'));
      expect(saved.status).toBe('left');
    });

    it('expired: called → expired (worker path)', async () => {
      walkins.findOne.mockResolvedValue(walkin('w-1', { status: 'called' }));
      const saved = await service.expired('w-1', user('u-super', 'super_admin'));
      expect(saved.status).toBe('expired');
    });

    it('409s on an illegal transition (ready from waiting)', async () => {
      walkins.findOne.mockResolvedValue(walkin('w-1', { status: 'waiting' }));
      await expect(
        service.ready('w-1', user('u-rest-admin', 'restaurant_admin')),
      ).rejects.toBeInstanceOf(ConflictException);
      expect(walkins.save).not.toHaveBeenCalled();
    });

    it('409s on an illegal transition (call on an already seated party)', async () => {
      walkins.findOne.mockResolvedValue(walkin('w-1', { status: 'seated' }));
      await expect(
        service.call('w-1', user('u-rest-admin', 'restaurant_admin')),
      ).rejects.toBeInstanceOf(ConflictException);
    });

    it('409s on an illegal transition (expired from ready)', async () => {
      walkins.findOne.mockResolvedValue(walkin('w-1', { status: 'ready' }));
      await expect(service.expired('w-1', user('u-super', 'super_admin'))).rejects.toBeInstanceOf(
        ConflictException,
      );
    });

    it('403s when another restaurant admin moves the queue', async () => {
      walkins.findOne.mockResolvedValue(walkin('w-1', { status: 'waiting' }));
      await expect(
        service.call('w-1', user('u-other-admin', 'restaurant_admin')),
      ).rejects.toBeInstanceOf(ForbiddenException);
      expect(walkins.save).not.toHaveBeenCalled();
    });

    it('404s for an unknown walk-in', async () => {
      walkins.findOne.mockResolvedValue(null);
      await expect(service.call('w-nope', user('u-super', 'super_admin'))).rejects.toBeInstanceOf(
        NotFoundException,
      );
    });
  });

  describe('me resolution (merge fix, Phase 4)', () => {
    it("list('me') resolves to the admin's own restaurant", async () => {
      walkins.find.mockResolvedValue([]);
      const rows = await service.list('me', user('u-rest-admin', 'restaurant_admin'));
      expect(restaurants.findOne).toHaveBeenCalledWith({
        where: { adminUserId: 'u-rest-admin' },
      });
      expect(rows).toEqual([]);
    });

    it("list('me') rejects a super admin (must pick a restaurant)", async () => {
      await expect(service.list('me', user('u-super', 'super_admin'))).rejects.toThrow(
        'Pick a restaurant first',
      );
    });

    it("list('me') rejects a customer", async () => {
      await expect(service.list('me', user('u-cust', 'customer'))).rejects.toBeInstanceOf(
        ForbiddenException,
      );
    });
  });

  describe('public status + leave (merge fix, Phase 4)', () => {
    it('status returns the public shape with a live position', async () => {
      const mine = walkin('w-2', { waitlistNumber: 2, status: 'waiting' });
      const ahead = walkin('w-1', { waitlistNumber: 1, status: 'waiting' });
      walkins.findOne.mockResolvedValue(mine);
      walkins.find.mockResolvedValue([ahead, mine]);
      const result = await service.status('w-2');
      expect(result).toEqual(
        expect.objectContaining({
          id: 'w-2',
          waitlistNumber: 2,
          position: 2,
          status: 'waiting',
        }),
      );
      expect(result).not.toHaveProperty('guestName');
      expect(result).not.toHaveProperty('guestPhone');
    });

    it('status position is null once the party is finished', async () => {
      walkins.findOne.mockResolvedValue(walkin('w-2', { status: 'seated' }));
      const result = await service.status('w-2');
      expect(result.position).toBeNull();
      expect(walkins.find).not.toHaveBeenCalled();
    });

    it('status 404s for an unknown walk-in', async () => {
      walkins.findOne.mockResolvedValue(null);
      await expect(service.status('w-nope')).rejects.toBeInstanceOf(NotFoundException);
    });

    it('leavePublic moves a waiting party to left', async () => {
      walkins.findOne.mockResolvedValue(walkin('w-2', { status: 'waiting' }));
      const result = await service.leavePublic('w-2');
      expect(walkins.save).toHaveBeenCalledWith(
        expect.objectContaining({ id: 'w-2', status: 'left' }),
      );
      expect(result.status).toBe('left');
      expect(result.position).toBeNull();
    });

    it('leavePublic 409s for a seated party', async () => {
      walkins.findOne.mockResolvedValue(walkin('w-2', { status: 'seated' }));
      await expect(service.leavePublic('w-2')).rejects.toBeInstanceOf(ConflictException);
      expect(walkins.save).not.toHaveBeenCalled();
    });

    it('leavePublic 404s for an unknown walk-in', async () => {
      walkins.findOne.mockResolvedValue(null);
      await expect(service.leavePublic('w-nope')).rejects.toBeInstanceOf(NotFoundException);
    });
  });
});
