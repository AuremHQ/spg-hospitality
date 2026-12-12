import { Reflector } from '@nestjs/core';
import type { JwtPayload } from '../auth/jwt.strategy';
import { ROLES_KEY } from '../../common/decorators/roles.decorator';
import { DriversController } from './drivers.controller';
import type { DriversService } from './drivers.service';
import { GuidesController } from './guides.controller';
import { TripsController } from './trips.controller';
import type { TripsService } from './trips.service';

function user(sub: string, role: string): JwtPayload {
  return { sub, role };
}

/** Roles required by a controller method (the @Roles metadata). */
function requiredRoles(target: object, method: string): string[] {
  const reflector = new Reflector();
  return (
    reflector.get<string[]>(ROLES_KEY, target[method as keyof typeof target]) ??
    []
  );
}

describe('DriversController', () => {
  let service: jest.Mocked<DriversService>;
  let controller: DriversController;

  beforeEach(() => {
    service = {
      createDriver: jest.fn(),
      listDrivers: jest.fn(),
      getDriver: jest.fn(),
      updateDriver: jest.fn(),
      verifyDriver: jest.fn(),
      suspendDriver: jest.fn(),
      reinstateDriver: jest.fn(),
    } as unknown as jest.Mocked<DriversService>;
    controller = new DriversController(service);
  });

  it('create delegates with dto + caller', async () => {
    const dto = { name: 'Test Driver' } as never;
    await controller.create(dto, user('u-driver', 'driver'));
    expect(service.createDriver).toHaveBeenCalledWith(dto, user('u-driver', 'driver'));
  });

  it('verify delegates with id + dto', async () => {
    await controller.verify('d-1', { backgroundCheck: 'yes' });
    expect(service.verifyDriver).toHaveBeenCalledWith('d-1', { backgroundCheck: 'yes' });
  });

  it('suspend / reinstate delegate with the id', async () => {
    await controller.suspend('d-1');
    expect(service.suspendDriver).toHaveBeenCalledWith('d-1');
    await controller.reinstate('d-1');
    expect(service.reinstateDriver).toHaveBeenCalledWith('d-1');
  });

  // Item 2 403 fix: OTP sign-in always creates a `customer` user, so
  // a brand-new driver must be able to self-register their profile.
  it('create allows customer self-registration (Item 2 403 fix)', () => {
    const roles = requiredRoles(DriversController.prototype, 'create');
    expect(roles).toContain('customer');
    expect(roles).toContain('driver');
  });

  it('update allows the customer-role owner to edit their profile', () => {
    const roles = requiredRoles(DriversController.prototype, 'update');
    expect(roles).toContain('customer');
    expect(roles).toContain('driver');
    expect(roles).toContain('super_admin');
  });
});

describe('GuidesController', () => {
  let service: jest.Mocked<DriversService>;
  let controller: GuidesController;

  beforeEach(() => {
    service = {
      createGuide: jest.fn(),
      listGuides: jest.fn(),
      getGuide: jest.fn(),
      updateGuide: jest.fn(),
      verifyGuide: jest.fn(),
      suspendGuide: jest.fn(),
      reinstateGuide: jest.fn(),
    } as unknown as jest.Mocked<DriversService>;
    controller = new GuidesController(service);
  });

  it('create delegates with dto + caller', async () => {
    const dto = { name: 'Test Guide' } as never;
    await controller.create(dto, user('u-guide', 'guide'));
    expect(service.createGuide).toHaveBeenCalledWith(dto, user('u-guide', 'guide'));
  });

  it('verify delegates with id + dto', async () => {
    await controller.verify('g-1', {});
    expect(service.verifyGuide).toHaveBeenCalledWith('g-1', {});
  });

  // Item 2 403 fix: same self-registration reason as drivers.
  it('create allows customer self-registration (Item 2 403 fix)', () => {
    const roles = requiredRoles(GuidesController.prototype, 'create');
    expect(roles).toContain('customer');
    expect(roles).toContain('guide');
  });

  it('update allows the customer-role owner to edit their profile', () => {
    const roles = requiredRoles(GuidesController.prototype, 'update');
    expect(roles).toContain('customer');
    expect(roles).toContain('guide');
    expect(roles).toContain('super_admin');
  });
});

describe('TripsController', () => {
  let service: jest.Mocked<TripsService>;
  let controller: TripsController;

  beforeEach(() => {
    service = {
      createTrip: jest.fn(),
      listTrips: jest.fn(),
      getTrip: jest.fn(),
      updateStatus: jest.fn(),
      cancelTrip: jest.fn(),
      shareLocation: jest.fn(),
      latestLocation: jest.fn(),
      raiseSos: jest.fn(),
      listSos: jest.fn(),
      resolveSos: jest.fn(),
      rateTrip: jest.fn(),
      bookRestaurantForGuest: jest.fn(),
      bookHotelForGuest: jest.fn(),
    } as unknown as jest.Mocked<TripsService>;
    controller = new TripsController(service);
  });

  it('create delegates with dto + caller', async () => {
    const dto = { type: 'driver' } as never;
    await controller.create(dto, user('u-cust', 'customer'));
    expect(service.createTrip).toHaveBeenCalledWith(dto, user('u-cust', 'customer'));
  });

  it('status delegates with id + status + caller', async () => {
    await controller.updateStatus('trip-1', { status: 'assigned' }, user('u-driver', 'driver'));
    expect(service.updateStatus).toHaveBeenCalledWith(
      'trip-1',
      'assigned',
      user('u-driver', 'driver'),
    );
  });

  it('cancel delegates with id + dto + caller', async () => {
    await controller.cancel('trip-1', { reason: 'x' }, user('u-cust', 'customer'));
    expect(service.cancelTrip).toHaveBeenCalledWith(
      'trip-1',
      { reason: 'x' },
      user('u-cust', 'customer'),
    );
  });

  it('sos raise / resolve delegate', async () => {
    await controller.raiseSos('trip-1', {}, user('u-cust', 'customer'));
    expect(service.raiseSos).toHaveBeenCalledWith('trip-1', {}, user('u-cust', 'customer'));
    await controller.resolveSos('trip-1', 'sos-1');
    expect(service.resolveSos).toHaveBeenCalledWith('trip-1', 'sos-1');
  });

  it('book-for-guest delegates to the service', async () => {
    const dto = { restaurantId: 'r-1' } as never;
    await controller.bookRestaurantForGuest(dto, user('u-driver', 'driver'));
    expect(service.bookRestaurantForGuest).toHaveBeenCalledWith(dto, user('u-driver', 'driver'));
    const hotelDto = { hotelId: 'h-1' } as never;
    await controller.bookHotelForGuest(hotelDto, user('u-guide', 'guide'));
    expect(service.bookHotelForGuest).toHaveBeenCalledWith(hotelDto, user('u-guide', 'guide'));
  });
});
