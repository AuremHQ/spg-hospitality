import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import { User } from '../../database/entities/user.entity';
import { Driver } from '../../database/entities/driver.entity';
import { Guide } from '../../database/entities/guide.entity';
import { UsersService } from './users.service';

type MockRepo = {
  findOne: jest.Mock;
  find: jest.Mock;
  save: jest.Mock;
  create: jest.Mock;
};

function mockRepo(): MockRepo {
  return {
    findOne: jest.fn(),
    find: jest.fn(),
    save: jest.fn((entity: unknown) => Promise.resolve(entity)),
    create: jest.fn((values: unknown) => values),
  } as unknown as MockRepo;
}

function user(overrides: Partial<User> = {}): User {
  return {
    id: 'u-1',
    name: 'Test User',
    phone: '+919876543210',
    email: null,
    role: 'customer',
    status: 'active',
    optInWhatsapp: true,
    optInSms: true,
    optInPush: true,
    optInEmail: true,
    optInMarketing: false,
    aadhaarVerified: false,
    callRecordingConsent: false,
    callRecordingConsentAt: undefined,
    totpSecret: undefined,
    totpEnabled: false,
    languages: [],
    area: undefined,
    vehicleReg: undefined,
    vehicleCategory: undefined,
    companyName: undefined,
    managerName: undefined,
    contactPhone: undefined,
    country: undefined,
    createdAt: new Date('2026-12-05T00:00:00.000Z'),
    updatedAt: new Date('2026-12-05T00:00:00.000Z'),
    ...overrides,
  } as User;
}

describe('UsersService (Item 2 — PATCH /users/me)', () => {
  let users: MockRepo;
  let drivers: MockRepo;
  let guides: MockRepo;
  let driversService: { createDriver: jest.Mock; createGuide: jest.Mock };
  let service: UsersService;

  beforeEach(() => {
    users = mockRepo();
    drivers = mockRepo();
    guides = mockRepo();
    driversService = { createDriver: jest.fn(), createGuide: jest.fn() };
    drivers.findOne.mockResolvedValue(null);
    guides.findOne.mockResolvedValue(null);
    service = new UsersService(
      users as never,
      drivers as never,
      guides as never,
      driversService as never,
    );
  });

  it('profile returns the per-role fields + linked profile ids', async () => {
    users.findOne.mockResolvedValue(
      user({
        role: 'guide',
        languages: ['English', 'Hindi'],
        area: 'Connaught Place',
      }),
    );
    guides.findOne.mockResolvedValue({ id: 'g-1' } as Guide);
    const profile = await service.profile('u-1');
    expect(profile.role).toBe('guide');
    expect(profile.languages).toEqual(['English', 'Hindi']);
    expect(profile.area).toBe('Connaught Place');
    expect(profile.guideId).toBe('g-1');
    expect(profile.driverId).toBeNull();
    // Phone is masked in the public profile.
    expect(profile.phone).toBe('+91 98XXXXXX10');
  });

  it('profile throws 404 for an unknown user', async () => {
    users.findOne.mockResolvedValue(null);
    await expect(service.profile('u-missing')).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });

  it('updateProfile stores guide fields', async () => {
    users.findOne.mockResolvedValue(user({ role: 'customer' }));
    const saved = await service.updateProfile('u-1', {
      role: 'guide',
      name: 'Asha Guide',
      languages: ['English', 'French'],
      area: 'Mehrauli',
    });
    expect(users.save).toHaveBeenCalled();
    expect(saved.role).toBe('guide');
    expect(saved.name).toBe('Asha Guide');
    expect(saved.languages).toEqual(['English', 'French']);
    expect(saved.area).toBe('Mehrauli');
  });

  it('updateProfile stores driver fields', async () => {
    users.findOne.mockResolvedValue(user({ role: 'customer' }));
    const saved = await service.updateProfile('u-1', {
      role: 'driver',
      name: 'Raj Driver',
      vehicleReg: 'DL1A1234',
      vehicleCategory: 'Sedan',
    });
    expect(saved.role).toBe('driver');
    expect(saved.vehicleReg).toBe('DL1A1234');
    expect(saved.vehicleCategory).toBe('Sedan');
  });

  it('updateProfile stores company fields', async () => {
    users.findOne.mockResolvedValue(user({ role: 'customer' }));
    const saved = await service.updateProfile('u-1', {
      role: 'company',
      name: 'Priya Manager',
      companyName: 'Acme Travels',
      managerName: 'Priya Manager',
      contactPhone: '+919876543210',
      country: 'India',
    });
    expect(saved.role).toBe('company');
    expect(saved.companyName).toBe('Acme Travels');
    expect(saved.managerName).toBe('Priya Manager');
    expect(saved.contactPhone).toBe('+919876543210');
    expect(saved.country).toBe('India');
  });

  it('updateProfile stores guest name only', async () => {
    users.findOne.mockResolvedValue(user());
    const saved = await service.updateProfile('u-1', { name: 'Guest One' });
    expect(saved.role).toBe('customer');
    expect(saved.name).toBe('Guest One');
    expect(saved.languages).toEqual([]);
    expect(saved.vehicleReg).toBeNull();
  });

  it('updateProfile leaves untouched fields alone', async () => {
    users.findOne.mockResolvedValue(
      user({ role: 'guide', languages: ['Hindi'], area: 'Mehrauli' }),
    );
    const saved = await service.updateProfile('u-1', { name: 'New Name' });
    expect(saved.name).toBe('New Name');
    expect(saved.languages).toEqual(['Hindi']);
    expect(saved.area).toBe('Mehrauli');
  });

  it('updateProfile throws 404 for an unknown user', async () => {
    users.findOne.mockResolvedValue(null);
    await expect(
      service.updateProfile('u-missing', { name: 'Nobody' }),
    ).rejects.toBeInstanceOf(NotFoundException);
    expect(users.save).not.toHaveBeenCalled();
  });

  it('profile returns linked driver id when the user has one', async () => {
    users.findOne.mockResolvedValue(user({ role: 'driver' }));
    drivers.findOne.mockResolvedValue({ id: 'd-9' } as Driver);
    const profile = await service.profile('u-1');
    expect(profile.driverId).toBe('d-9');
    expect(profile.guideId).toBeNull();
  });
});

describe('UsersService partner approval queue (Item 4 — PIN login)', () => {
  let users: MockRepo;
  let driversService: { createDriver: jest.Mock; createGuide: jest.Mock };
  let service: UsersService;

  beforeEach(() => {
    users = mockRepo();
    driversService = { createDriver: jest.fn(), createGuide: jest.fn() };
    service = new UsersService(
      users as never,
      mockRepo() as never,
      mockRepo() as never,
      driversService as never,
    );
  });

  it('listPartnersForAdmin lists partners only, oldest first', async () => {
    const pending = user({ role: 'driver', status: 'pending_approval' });
    users.find.mockResolvedValue([pending]);
    const list = await service.listPartnersForAdmin('pending_approval');
    expect(users.find).toHaveBeenCalledWith(
      expect.objectContaining({ order: { createdAt: 'ASC' } }),
    );
    expect(list).toHaveLength(1);
    expect(list[0].role).toBe('driver');
    expect(list[0].status).toBe('pending_approval');
    // No secrets leak into the admin summary.
    expect(list[0]).not.toHaveProperty('pinHash');
    expect(list[0]).not.toHaveProperty('passwordHash');
  });

  it('approvePartner activates a driver and creates the driver profile row', async () => {
    users.findOne.mockResolvedValue(
      user({
        role: 'driver',
        status: 'pending_approval',
        name: 'Raj Driver',
        vehicleReg: 'DL1A1234',
        vehicleCategory: 'Sedan',
      }),
    );
    const approved = await service.approvePartner('u-1');
    expect(approved.status).toBe('active');
    expect(driversService.createDriver).toHaveBeenCalledWith(
      expect.objectContaining({
        name: 'Raj Driver',
        vehicleMake: 'Sedan',
        vehicleNumber: 'DL1A1234',
      }),
      expect.objectContaining({ sub: 'u-1' }),
    );
    expect(driversService.createGuide).not.toHaveBeenCalled();
  });

  it('approvePartner creates the guide row with languages + area', async () => {
    users.findOne.mockResolvedValue(
      user({
        role: 'guide',
        status: 'pending_approval',
        name: 'Asha Guide',
        languages: ['English', 'Hindi'],
        area: 'Connaught Place',
      }),
    );
    const approved = await service.approvePartner('u-1');
    expect(approved.status).toBe('active');
    expect(driversService.createGuide).toHaveBeenCalledWith(
      expect.objectContaining({
        name: 'Asha Guide',
        languages: ['English', 'Hindi'],
        areas: ['Connaught Place'],
      }),
      expect.objectContaining({ sub: 'u-1' }),
    );
  });

  it('approvePartner still approves when the profile row already exists', async () => {
    users.findOne.mockResolvedValue(
      user({ role: 'driver', status: 'pending_approval' }),
    );
    driversService.createDriver.mockRejectedValue(
      new ConflictException('You already have a driver profile'),
    );
    const approved = await service.approvePartner('u-1');
    expect(approved.status).toBe('active');
  });

  it('approvePartner rejects a non-partner account', async () => {
    users.findOne.mockResolvedValue(user({ role: 'customer', status: 'active' }));
    await expect(service.approvePartner('u-1')).rejects.toBeInstanceOf(
      BadRequestException,
    );
    expect(driversService.createDriver).not.toHaveBeenCalled();
  });

  it('rejectPartner blocks the account', async () => {
    users.findOne.mockResolvedValue(
      user({ role: 'guide', status: 'pending_approval' }),
    );
    const rejected = await service.rejectPartner('u-1', 'Licence not valid');
    expect(rejected.status).toBe('blocked');
    expect(driversService.createGuide).not.toHaveBeenCalled();
  });

  it('approvePartner throws 404 for an unknown user', async () => {
    users.findOne.mockResolvedValue(null);
    await expect(service.approvePartner('u-missing')).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });
});
