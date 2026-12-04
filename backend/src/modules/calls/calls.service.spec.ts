import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { Booking } from '../../database/entities/booking.entity';
import { Call } from '../../database/entities/call.entity';
import { PooledNumber } from '../../database/entities/pooled-number.entity';
import { Restaurant } from '../../database/entities/restaurant.entity';
import { User } from '../../database/entities/user.entity';
import type { JwtPayload } from '../auth/jwt.strategy';
import { CALL_RECORDING_DISCLAIMER, CallsService, maskPhone } from './calls.service';
import type { TelephonyProvider } from './providers/telephony.provider';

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

function user(sub: string, role: string): JwtPayload {
  return { sub, role };
}

const moets = {
  id: 'r-moets',
  name: 'Moets Since 1965',
  phone: '+911140000000',
  pooledNumber: '+911140000001',
  adminUserId: 'u-rest-admin',
} as unknown as Restaurant;

function caller(overrides: Partial<User> = {}): User {
  return {
    id: 'u-customer',
    phone: '+919876543210',
    callRecordingConsent: true,
    ...overrides,
  } as User;
}

describe('CallsService', () => {
  let calls: MockRepo;
  let pooledNumbers: MockRepo;
  let restaurants: MockRepo;
  let users: MockRepo;
  let bookings: MockRepo;
  let telephony: jest.Mocked<TelephonyProvider>;
  let events: { emitEvent: jest.Mock };
  let service: CallsService;

  beforeEach(() => {
    calls = mockRepo();
    pooledNumbers = mockRepo();
    restaurants = mockRepo();
    users = mockRepo();
    bookings = mockRepo();
    telephony = {
      name: 'stub',
      providerAvailable: false,
      initiateCall: jest.fn().mockResolvedValue({
        providerAvailable: false,
        providerCallId: null,
        recordingUrl: null,
      }),
    };
    events = { emitEvent: jest.fn() };
    service = new CallsService(
      calls as never,
      pooledNumbers as never,
      restaurants as never,
      users as never,
      bookings as never,
      telephony,
      events as never,
    );
    users.findOne.mockResolvedValue(caller());
    restaurants.findOne.mockResolvedValue(moets);
    pooledNumbers.findOne.mockResolvedValue({
      id: 'pn-1',
      number: '+911140000001',
      restaurantId: 'r-moets',
      type: 'booking',
      status: 'assigned',
    } as PooledNumber);
  });

  describe('setConsent', () => {
    it('grants consent and stamps the time', async () => {
      const saved = await service.setConsent('u-customer', { consent: true });
      expect(saved.callRecordingConsent).toBe(true);
      expect(saved.callRecordingConsentAt).toBeInstanceOf(Date);
    });

    it('withdraws consent', async () => {
      const saved = await service.setConsent('u-customer', { consent: false });
      expect(saved.callRecordingConsent).toBe(false);
    });

    it('404s for an unknown user', async () => {
      users.findOne.mockResolvedValue(null);
      await expect(service.setConsent('u-nope', { consent: true })).rejects.toThrow(
        NotFoundException,
      );
    });
  });

  describe('assignPooledNumber', () => {
    it('assigns a booking number and mirrors it onto the restaurant', async () => {
      pooledNumbers.findOne.mockResolvedValue(null);
      const pooled = await service.assignPooledNumber(
        'r-moets',
        { number: '+911140000001', type: 'booking' },
        user('u-super', 'super_admin'),
      );
      expect(pooled.status).toBe('assigned');
      expect(restaurants.save).toHaveBeenCalledWith(
        expect.objectContaining({ pooledNumber: '+911140000001' }),
      );
    });

    it('assigns a support number onto the restaurant support_number column', async () => {
      pooledNumbers.findOne.mockResolvedValue(null);
      await service.assignPooledNumber(
        'r-moets',
        { number: '+911140000002', type: 'support' },
        user('u-super', 'super_admin'),
      );
      expect(restaurants.save).toHaveBeenCalledWith(
        expect.objectContaining({ supportNumber: '+911140000002' }),
      );
    });

    it('rejects a number already assigned to another restaurant', async () => {
      pooledNumbers.findOne.mockResolvedValue({
        number: '+911140000001',
        restaurantId: 'r-other',
        type: 'booking',
      } as PooledNumber);
      await expect(
        service.assignPooledNumber(
          'r-moets',
          { number: '+911140000001', type: 'booking' },
          user('u-super', 'super_admin'),
        ),
      ).rejects.toThrow(ConflictException);
    });

    it('forbids non-super-admins', async () => {
      await expect(
        service.assignPooledNumber(
          'r-moets',
          { number: '+911140000001', type: 'booking' },
          user('u-rest-admin', 'restaurant_admin'),
        ),
      ).rejects.toThrow(ForbiddenException);
    });
  });

  describe('assignPooledNumbers (admin bulk)', () => {
    it('assigns booking + support numbers in one call', async () => {
      pooledNumbers.findOne.mockResolvedValue(null);
      const result = await service.assignPooledNumbers(
        'r-moets',
        { bookingNumber: '+911140000001', supportNumber: '+911140000002' },
        user('u-super', 'super_admin'),
      );
      expect(result.booking?.number).toBe('+911140000001');
      expect(result.support?.number).toBe('+911140000002');
      expect(restaurants.save).toHaveBeenCalledWith(
        expect.objectContaining({ pooledNumber: '+911140000001' }),
      );
      expect(restaurants.save).toHaveBeenCalledWith(
        expect.objectContaining({ supportNumber: '+911140000002' }),
      );
    });

    it('assigns only the number provided and returns null for the other', async () => {
      pooledNumbers.findOne.mockResolvedValue(null);
      const result = await service.assignPooledNumbers(
        'r-moets',
        { bookingNumber: '+911140000001' },
        user('u-super', 'super_admin'),
      );
      expect(result.booking?.number).toBe('+911140000001');
      expect(result.support).toBeNull();
    });

    it('rejects an empty assign (neither number provided)', async () => {
      await expect(
        service.assignPooledNumbers('r-moets', {}, user('u-super', 'super_admin')),
      ).rejects.toThrow(BadRequestException);
    });
  });

  describe('initiateCall', () => {
    it('returns the disclaimer, pooled number, stub flag and fallback number', async () => {
      const result = await service.initiateCall('r-moets', {}, user('u-customer', 'customer'));
      expect(result.disclaimer).toBe(CALL_RECORDING_DISCLAIMER);
      expect(result.disclaimer).toBe(
        'This call is being recorded for SPG Hospitality quality & booking confirmation',
      );
      expect(result.pooledNumber).toBe('+911140000001');
      expect(result.providerAvailable).toBe(false);
      expect(result.fallbackDirectNumber).toBe('+911140000000');
      expect(result.call.recordingUrl).toBeUndefined();
      expect(events.emitEvent).toHaveBeenCalledWith(
        expect.objectContaining({ type: 'booking_call_started', channel: 'push' }),
      );
    });

    it('creates a call log row with a masked caller phone', async () => {
      await service.initiateCall('r-moets', {}, user('u-customer', 'customer'));
      expect(calls.create).toHaveBeenCalledWith(
        expect.objectContaining({
          callerPhoneMasked: '+91******10',
          restaurantId: 'r-moets',
          pooledNumberUsed: '+911140000001',
          outcome: 'connected',
        }),
      );
    });

    it('links the call to a booking when given', async () => {
      bookings.findOne.mockResolvedValue({
        id: 'b-1',
        restaurantId: 'r-moets',
      } as Booking);
      await service.initiateCall('r-moets', { bookingId: 'b-1' }, user('u-customer', 'customer'));
      expect(calls.create).toHaveBeenCalledWith(expect.objectContaining({ bookingId: 'b-1' }));
    });

    it('403s when the caller has not given recording consent', async () => {
      users.findOne.mockResolvedValue(caller({ callRecordingConsent: false }));
      await expect(
        service.initiateCall('r-moets', {}, user('u-customer', 'customer')),
      ).rejects.toThrow(ForbiddenException);
    });

    it('404s when no pooled booking number is assigned', async () => {
      pooledNumbers.findOne.mockResolvedValue(null);
      restaurants.findOne.mockResolvedValue({ ...moets, pooledNumber: undefined });
      await expect(
        service.initiateCall('r-moets', {}, user('u-customer', 'customer')),
      ).rejects.toThrow(NotFoundException);
    });

    it('rejects a booking from a different restaurant', async () => {
      bookings.findOne.mockResolvedValue({ id: 'b-9', restaurantId: 'r-other' } as Booking);
      await expect(
        service.initiateCall('r-moets', { bookingId: 'b-9' }, user('u-customer', 'customer')),
      ).rejects.toThrow(BadRequestException);
    });
  });

  describe('listCalls / getCall', () => {
    it('lists a restaurant log for its own admin', async () => {
      calls.find.mockResolvedValue([{ id: 'c-1' } as Call]);
      const rows = await service.listCalls('r-moets', user('u-rest-admin', 'restaurant_admin'));
      expect(rows).toHaveLength(1);
      expect(calls.find).toHaveBeenCalledWith(
        expect.objectContaining({ where: { restaurantId: 'r-moets' } }),
      );
    });

    it('forbids another restaurant admin from the log', async () => {
      await expect(
        service.listCalls('r-moets', user('u-other-admin', 'restaurant_admin')),
      ).rejects.toThrow(ForbiddenException);
    });

    it("listCalls('me') resolves to the admin's own restaurant (merge fix, Phase 4)", async () => {
      calls.find.mockResolvedValue([{ id: 'c-1' } as Call]);
      const rows = await service.listCalls('me', user('u-rest-admin', 'restaurant_admin'));
      expect(restaurants.findOne).toHaveBeenCalledWith({
        where: { adminUserId: 'u-rest-admin' },
      });
      expect(rows).toHaveLength(1);
      expect(calls.find).toHaveBeenCalledWith(
        expect.objectContaining({ where: { restaurantId: 'r-moets' } }),
      );
    });

    it('lists only the customer\u2019s own calls for a restaurant (merge fix)', async () => {
      users.findOne.mockResolvedValue(caller());
      calls.find.mockResolvedValue([{ id: 'c-1' } as Call]);
      const rows = await service.listCalls('r-moets', user('u-customer', 'customer'));
      expect(rows).toHaveLength(1);
      expect(calls.find).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {
            restaurantId: 'r-moets',
            callerPhoneMasked: maskPhone('+919876543210'),
          },
        }),
      );
    });

    it('returns no calls for a customer with no phone on file', async () => {
      users.findOne.mockResolvedValue(caller({ phone: undefined }));
      const rows = await service.listCalls('r-moets', user('u-customer', 'customer'));
      expect(rows).toHaveLength(0);
      expect(calls.find).not.toHaveBeenCalled();
    });

    it('returns call detail with a null recording URL from the stub', async () => {
      calls.findOne.mockResolvedValue({
        id: 'c-1',
        restaurantId: 'r-moets',
        recordingUrl: null,
        outcome: 'connected',
      } as unknown as Call);
      const call = await service.getCall('c-1', user('u-super', 'super_admin'));
      expect(call.recordingUrl).toBeNull();
    });

    it('returns call detail to the restaurant admin who owns that restaurant', async () => {
      calls.findOne.mockResolvedValue({ id: 'c-1', restaurantId: 'r-moets' } as Call);
      const call = await service.getCall('c-1', user('u-rest-admin', 'restaurant_admin'));
      expect(call.id).toBe('c-1');
    });

    it('forbids a restaurant admin from another restaurant call', async () => {
      calls.findOne.mockResolvedValue({ id: 'c-1', restaurantId: 'r-moets' } as Call);
      await expect(
        service.getCall('c-1', user('u-other-admin', 'restaurant_admin')),
      ).rejects.toThrow(ForbiddenException);
    });
  });
});

describe('maskPhone', () => {
  it('keeps first 3 and last 2 characters', () => {
    expect(maskPhone('+919876543210')).toBe('+91******10');
    expect(maskPhone(undefined)).toBeUndefined();
    expect(maskPhone('1234')).toBe('*****');
  });
});
