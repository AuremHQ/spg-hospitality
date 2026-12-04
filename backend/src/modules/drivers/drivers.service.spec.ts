import { ConflictException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { Driver } from '../../database/entities/driver.entity';
import { Guide } from '../../database/entities/guide.entity';
import { DriversService } from './drivers.service';

type MockRepo = {
  find: jest.Mock;
  findOne: jest.Mock;
  findAndCount: jest.Mock;
  save: jest.Mock;
  create: jest.Mock;
};

function mockRepo(): MockRepo {
  return {
    find: jest.fn(),
    findOne: jest.fn(),
    findAndCount: jest.fn(),
    save: jest.fn((entity: unknown) => Promise.resolve(entity)),
    create: jest.fn((values: unknown) => values),
  } as unknown as MockRepo;
}

function driver(overrides: Partial<Driver> = {}): Driver {
  return {
    id: 'd-1',
    userId: 'u-driver',
    name: 'Test Driver',
    phone: '+919876543210',
    vehicleMake: 'Maruti',
    vehicleModel: 'Swift',
    vehicleNumber: 'DL1A1234',
    licenceNumber: 'DL123456',
    licenceExpiry: '2030-01-01',
    insuranceExpiry: '2030-01-01',
    idVerified: true,
    backgroundCheck: 'yes',
    rating: '4.50',
    tripsCompleted: 3,
    cancelsCount: 0,
    status: 'active',
    ...overrides,
  } as Driver;
}

function guide(overrides: Partial<Guide> = {}): Guide {
  return {
    id: 'g-1',
    userId: 'u-guide',
    name: 'Test Guide',
    phone: '+919876543210',
    languages: ['en', 'hi'],
    areas: ['Old Delhi'],
    themes: ['heritage'],
    rate: 1500,
    idVerified: true,
    backgroundCheck: 'pending',
    rating: '5.00',
    tripsCompleted: 1,
    cancelsCount: 0,
    status: 'active',
    ...overrides,
  } as Guide;
}

describe('DriversService', () => {
  let drivers: MockRepo;
  let guides: MockRepo;
  let service: DriversService;

  beforeEach(() => {
    drivers = mockRepo();
    guides = mockRepo();
    service = new DriversService(drivers as never, guides as never);
  });

  describe('createDriver', () => {
    it('creates a profile for the caller', async () => {
      drivers.findOne.mockResolvedValue(null);
      const created = await service.createDriver(
        { name: 'Test Driver' },
        { sub: 'u-driver', role: 'driver' },
      );
      expect(created).toMatchObject({ name: 'Test Driver', userId: 'u-driver' });
    });

    it('rejects a second profile for the same user', async () => {
      drivers.findOne.mockResolvedValue(driver());
      await expect(
        service.createDriver({ name: 'Test Driver' }, { sub: 'u-driver', role: 'driver' }),
      ).rejects.toBeInstanceOf(ConflictException);
    });
  });

  describe('listDrivers', () => {
    it('public list shows verified + active only, phone masked, paginated {items, meta}', async () => {
      drivers.findAndCount.mockResolvedValue([[driver()], 1]);
      const result = await service.listDrivers({ page: '1', limit: '20' });
      expect(drivers.findAndCount).toHaveBeenCalledWith({
        where: { idVerified: true, status: 'active' },
        order: { createdAt: 'DESC' },
        skip: 0,
        take: 20,
      });
      expect(result).toMatchObject({
        items: [expect.objectContaining({ id: 'd-1' })],
        meta: { total: 1, page: 1, limit: 20 },
      });
      const item = (result as { items: Driver[] }).items[0];
      expect(item.phone).toBe('+91 98XXXXXX10');
      expect(item.licenceNumber).toBeUndefined();
      expect(item.govtIdUrl).toBeUndefined();
    });

    it('super admin with scope=all gets the bare array of every profile', async () => {
      drivers.find.mockResolvedValue([driver({ idVerified: false })]);
      const result = await service.listDrivers(
        { scope: 'all' },
        { sub: 'u-super', role: 'super_admin' },
      );
      expect(Array.isArray(result)).toBe(true);
      expect((result as Driver[])[0].phone).toBe('+919876543210');
    });

    it('a customer cannot use scope=all', async () => {
      await expect(
        service.listDrivers({ scope: 'all' }, { sub: 'u-c', role: 'customer' }),
      ).rejects.toBeInstanceOf(ForbiddenException);
    });
  });

  describe('getDriver', () => {
    it('masks the phone for a customer, shows it to the owner and super admin', async () => {
      drivers.findOne.mockResolvedValue(driver());
      const asCustomer = await service.getDriver('d-1', { sub: 'u-c', role: 'customer' });
      expect(asCustomer.phone).toBe('+91 98XXXXXX10');
      const asOwner = await service.getDriver('d-1', { sub: 'u-driver', role: 'driver' });
      expect(asOwner.phone).toBe('+919876543210');
      const asAdmin = await service.getDriver('d-1', { sub: 'u-super', role: 'super_admin' });
      expect(asAdmin.phone).toBe('+919876543210');
    });

    it('404s on an unknown driver', async () => {
      drivers.findOne.mockResolvedValue(null);
      await expect(service.getDriver('nope')).rejects.toBeInstanceOf(NotFoundException);
    });
  });

  describe('updateDriver', () => {
    it('owner edits contact/vehicle fields but not verification fields', async () => {
      drivers.findOne.mockResolvedValue(driver());
      const updated = await service.updateDriver(
        'd-1',
        { vehicleModel: 'Baleno' },
        { sub: 'u-driver', role: 'driver' },
      );
      expect(updated.vehicleModel).toBe('Baleno');
      await expect(
        service.updateDriver('d-1', { idVerified: true }, { sub: 'u-driver', role: 'driver' }),
      ).rejects.toBeInstanceOf(ForbiddenException);
    });

    it('another driver cannot edit the profile', async () => {
      drivers.findOne.mockResolvedValue(driver());
      await expect(
        service.updateDriver('d-1', { name: 'X' }, { sub: 'u-other', role: 'driver' }),
      ).rejects.toBeInstanceOf(ForbiddenException);
    });

    it('super admin can change verification fields', async () => {
      drivers.findOne.mockResolvedValue(driver({ idVerified: false }));
      const updated = await service.updateDriver(
        'd-1',
        { idVerified: true, backgroundCheck: 'yes' },
        { sub: 'u-super', role: 'super_admin' },
      );
      expect(updated.idVerified).toBe(true);
    });
  });

  describe('verify / suspend / reinstate', () => {
    it('verify sets idVerified and records the background check', async () => {
      drivers.findOne.mockResolvedValue(driver({ idVerified: false, backgroundCheck: 'pending' }));
      const verified = await service.verifyDriver('d-1', { backgroundCheck: 'yes' });
      expect(verified.idVerified).toBe(true);
      expect(verified.backgroundCheck).toBe('yes');
    });

    it('suspend then reinstate flips the status', async () => {
      drivers.findOne.mockResolvedValue(driver());
      expect((await service.suspendDriver('d-1')).status).toBe('suspended');
      drivers.findOne.mockResolvedValue(driver({ status: 'suspended' }));
      expect((await service.reinstateDriver('d-1')).status).toBe('active');
    });

    it('reject suspends, unverifies and stores the reason (merge fix)', async () => {
      drivers.findOne.mockResolvedValue(driver({ idVerified: true, status: 'active' }));
      const rejected = await service.rejectDriver('d-1', { reason: 'Fake licence document' });
      expect(rejected.status).toBe('suspended');
      expect(rejected.idVerified).toBe(false);
      expect(rejected.verificationNote).toBe('Fake licence document');
    });
  });

  describe('guides', () => {
    it('creates a guide profile and masks the phone in the public list', async () => {
      guides.findOne.mockResolvedValue(null);
      const created = await service.createGuide(
        { name: 'Test Guide' },
        { sub: 'u-guide', role: 'guide' },
      );
      expect(created).toMatchObject({ name: 'Test Guide', userId: 'u-guide' });

      guides.findAndCount.mockResolvedValue([[guide()], 1]);
      const listed = await service.listGuides({});
      const item = (listed as { items: Guide[] }).items[0];
      expect(item.phone).toBe('+91 98XXXXXX10');
      expect(item.govtIdUrl).toBeUndefined();
    });

    it('verify + suspend work for guides', async () => {
      guides.findOne.mockResolvedValue(guide({ idVerified: false }));
      expect((await service.verifyGuide('g-1', {})).idVerified).toBe(true);
      guides.findOne.mockResolvedValue(guide());
      expect((await service.suspendGuide('g-1')).status).toBe('suspended');
    });

    it('reject suspends a guide and stores the reason (merge fix)', async () => {
      guides.findOne.mockResolvedValue(guide({ idVerified: true, status: 'active' }));
      const rejected = await service.rejectGuide('g-1', { reason: 'No govt ID on file' });
      expect(rejected.status).toBe('suspended');
      expect(rejected.idVerified).toBe(false);
      expect(rejected.verificationNote).toBe('No govt ID on file');
    });
  });
});
