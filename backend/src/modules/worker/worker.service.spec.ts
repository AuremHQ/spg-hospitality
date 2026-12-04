import { Booking } from '../../database/entities/booking.entity';
import { Call } from '../../database/entities/call.entity';
import { Payment } from '../../database/entities/payment.entity';
import { Restaurant } from '../../database/entities/restaurant.entity';
import { User } from '../../database/entities/user.entity';
import { Walkin } from '../../database/entities/walkin.entity';
import { WorkerLog } from '../../database/entities/worker-log.entity';
import type { NotificationEventBus } from '../notifications/notifications.event-bus';
import type { NotificationsQueue } from '../notifications/notifications.queue';
import { WorkerService } from './worker.service';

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

const NOW = new Date('2026-12-05T12:00:00');

function buildService(overrides: { config?: Record<string, unknown> } = {}): {
  service: WorkerService;
  repos: Record<string, MockRepo>;
  events: { emitEvent: jest.Mock };
  queue: { retryFailed: jest.Mock };
} {
  const repos = {
    workerLogs: mockRepo(),
    bookings: mockRepo(),
    walkins: mockRepo(),
    calls: mockRepo(),
    payments: mockRepo(),
    restaurants: mockRepo(),
    notifications: mockRepo(),
    users: mockRepo(),
    hotelBookings: mockRepo(),
    hotels: mockRepo(),
  };
  const configValues: Record<string, unknown> = {
    'app.tableReadyCountdownMinutes': 10,
    'app.callRecordingRetentionDays': 90,
    'app.superAdminEmail': 'admin@spg.test',
    ...overrides.config,
  };
  const configService = { get: jest.fn((key: string) => configValues[key]) } as never;
  const events = { emitEvent: jest.fn() } as unknown as NotificationEventBus & {
    emitEvent: jest.Mock;
  };
  const queue = { retryFailed: jest.fn() } as unknown as NotificationsQueue & {
    retryFailed: jest.Mock;
  };
  const service = new WorkerService(
    repos.workerLogs as never,
    repos.bookings as never,
    repos.walkins as never,
    repos.calls as never,
    repos.payments as never,
    repos.restaurants as never,
    repos.notifications as never,
    repos.users as never,
    repos.hotelBookings as never,
    repos.hotels as never,
    events as never,
    queue as never,
    configService as never,
  );
  return { service, repos, events, queue };
}

function walkin(partial: Partial<Walkin>): Walkin {
  return {
    id: 'w-1',
    restaurantId: 'r-moets',
    partySize: 2,
    waitlistNumber: 1,
    status: 'ready',
    joinedAt: new Date('2026-12-05T11:00:00'),
    ...partial,
  } as Walkin;
}

function booking(partial: Partial<Booking>): Booking {
  return {
    id: 'b-1',
    customerId: 'u-customer',
    restaurantId: 'r-moets',
    date: '2026-12-05',
    timeSlot: '13:00',
    partySize: 2,
    status: 'confirmed',
    ...partial,
  } as Booking;
}

function restaurant(partial: Partial<Restaurant>): Restaurant {
  return {
    id: 'r-moets',
    name: 'Moets',
    address: 'CP',
    status: 'approved',
    ...partial,
  } as Restaurant;
}

describe('WorkerService', () => {
  describe('waitlistRelease', () => {
    it('expires a ready walk-in past the 10-minute countdown and notifies the next party', async () => {
      const { service, repos, events } = buildService();
      const expired = walkin({ id: 'w-1', calledAt: new Date('2026-12-05T11:30:00') });
      const waiting = walkin({
        id: 'w-2',
        customerId: 'u-next',
        waitlistNumber: 2,
        status: 'waiting',
        calledAt: undefined,
      });
      repos.walkins.find.mockImplementation((opts: { where: { status: string } }) =>
        opts.where.status === 'ready' ? Promise.resolve([expired]) : Promise.resolve([waiting]),
      );
      repos.restaurants.findOne.mockResolvedValue(restaurant({}));

      await service.waitlistRelease(NOW, 'test');

      expect(expired.status).toBe('expired');
      expect(repos.walkins.save).toHaveBeenCalledWith(expired);
      // push + WhatsApp to the next party in line
      expect(events.emitEvent).toHaveBeenCalledTimes(2);
      expect(events.emitEvent).toHaveBeenCalledWith(
        expect.objectContaining({
          type: 'table_ready',
          userId: 'u-next',
          template: 'table_ready',
        }),
      );
      expect(repos.workerLogs.save).toHaveBeenCalledWith(
        expect.objectContaining({ job: 'waitlist_release', outcome: 'waitlist_release' }),
      );
    });

    it('leaves a ready walk-in inside the countdown alone', async () => {
      const { service, repos, events } = buildService();
      const fresh = walkin({ calledAt: new Date('2026-12-05T11:55:00') });
      repos.walkins.find.mockResolvedValue([fresh]);

      await service.waitlistRelease(NOW, 'test');

      expect(fresh.status).toBe('ready');
      expect(repos.walkins.save).not.toHaveBeenCalled();
      expect(events.emitEvent).not.toHaveBeenCalled();
    });
  });

  describe('bookingReminder', () => {
    it('reminds a confirmed booking 1 hour before its slot (push + WhatsApp)', async () => {
      const { service, repos, events } = buildService();
      repos.bookings.find.mockResolvedValue([booking({})]);
      repos.workerLogs.find.mockResolvedValue([]);
      repos.restaurants.findOne.mockResolvedValue(restaurant({}));

      await service.bookingReminder(NOW, 'test');

      expect(events.emitEvent).toHaveBeenCalledTimes(2);
      expect(events.emitEvent).toHaveBeenCalledWith(
        expect.objectContaining({
          type: 'booking_reminder',
          userId: 'u-customer',
          template: 'booking_reminder',
          relatedBookingId: 'b-1',
        }),
      );
      expect(repos.workerLogs.save).toHaveBeenCalledWith(
        expect.objectContaining({ job: 'booking_reminder', action: 'reminder_sent:b-1' }),
      );
    });

    it('does not remind a booking more than 2 hours away, and never reminds twice', async () => {
      const { service, repos, events } = buildService();
      repos.bookings.find.mockResolvedValue([
        booking({ id: 'b-far', timeSlot: '15:00' }),
        booking({ id: 'b-1', timeSlot: '13:00' }),
      ]);
      repos.workerLogs.find.mockResolvedValue([{ action: 'reminder_sent:b-1' } as WorkerLog]);

      await service.bookingReminder(NOW, 'test');

      expect(events.emitEvent).not.toHaveBeenCalled();
    });
  });

  describe('noShowSweep', () => {
    it('flags a confirmed booking 30 minutes past its slot, not one 10 minutes past', async () => {
      const { service, repos } = buildService();
      const late = booking({ id: 'b-late', timeSlot: '11:00' });
      const recent = booking({ id: 'b-recent', timeSlot: '11:50' });
      repos.bookings.find.mockResolvedValue([late, recent]);

      await service.noShowSweep(NOW, 'test');

      expect(late.status).toBe('no-show');
      expect(recent.status).toBe('confirmed');
      expect(repos.bookings.save).toHaveBeenCalledTimes(1);
      expect(repos.workerLogs.save).toHaveBeenCalledWith(
        expect.objectContaining({ job: 'no_show_sweep', outcome: 'no_show_flagged' }),
      );
    });
  });

  describe('recordingRetention', () => {
    it('clears recording references older than 90 days and keeps recent ones', async () => {
      const { service, repos } = buildService();
      const old = {
        id: 'c-old',
        recordingUrl: 'https://storage/c-old.mp3',
        createdAt: new Date('2026-08-01T10:00:00'),
      } as Call;
      const recent = {
        id: 'c-new',
        recordingUrl: 'https://storage/c-new.mp3',
        createdAt: new Date('2026-11-25T10:00:00'),
      } as Call;
      repos.calls.find.mockResolvedValue([old, recent]);

      await service.recordingRetention(NOW, 'test');

      expect(old.recordingUrl).toBeUndefined();
      expect(recent.recordingUrl).toBe('https://storage/c-new.mp3');
      expect(repos.calls.save).toHaveBeenCalledTimes(1);
      expect(repos.workerLogs.save).toHaveBeenCalledWith(
        expect.objectContaining({ job: 'recording_retention', outcome: 'recording_purged' }),
      );
    });
  });

  describe('screenshotRetention', () => {
    it('clears payment screenshot references older than 90 days and keeps recent ones', async () => {
      const { service, repos } = buildService();
      const old = {
        id: 'p-old',
        screenshotUrl: 'https://storage/p-old.png',
        recordedAt: new Date('2026-08-01T10:00:00'),
      } as Payment;
      const recent = {
        id: 'p-new',
        screenshotUrl: 'https://storage/p-new.png',
        recordedAt: new Date('2026-11-25T10:00:00'),
      } as Payment;
      repos.payments.find.mockResolvedValue([old, recent]);

      await service.screenshotRetention(NOW, 'test');

      expect(old.screenshotUrl).toBeUndefined();
      expect(recent.screenshotUrl).toBe('https://storage/p-new.png');
      expect(repos.payments.save).toHaveBeenCalledTimes(1);
      expect(repos.workerLogs.save).toHaveBeenCalledWith(
        expect.objectContaining({ job: 'screenshot_retention', outcome: 'screenshot_purged' }),
      );
    });
  });

  describe('licenceExpiry', () => {
    it('suspends approved restaurants with an expired FSSAI or liquor licence and notifies super admin', async () => {
      const { service, repos, events } = buildService();
      const fssaiExpired = restaurant({ id: 'r-1', fssaiExpiry: '2026-12-04' });
      const liquorExpired = restaurant({ id: 'r-2', liquorExpiry: '2026-12-04' });
      const valid = restaurant({ id: 'r-3', fssaiExpiry: '2026-12-06' });
      repos.restaurants.find.mockResolvedValue([fssaiExpired, liquorExpired, valid]);
      repos.users.findOne.mockResolvedValue({ id: 'u-admin', email: 'admin@spg.test' } as User);

      await service.licenceExpiry(NOW, 'test');

      expect(fssaiExpired.status).toBe('suspended');
      expect(liquorExpired.status).toBe('suspended');
      expect(valid.status).toBe('approved');
      expect(repos.restaurants.save).toHaveBeenCalledTimes(2);
      expect(events.emitEvent).toHaveBeenCalledTimes(2);
      expect(events.emitEvent).toHaveBeenCalledWith(
        expect.objectContaining({
          type: 'licence_suspended',
          userId: 'u-admin',
          template: 'licence_suspended',
          vars: expect.objectContaining({ name: 'Moets', licence: 'FSSAI' }),
        }),
      );
      expect(repos.workerLogs.save).toHaveBeenCalledWith(
        expect.objectContaining({ job: 'licence_expiry', outcome: 'licence_suspended' }),
      );
    });
  });

  describe('notificationRetry', () => {
    it('re-queues failed sends through the queue and logs the outcome', async () => {
      const { service, repos, queue } = buildService();
      queue.retryFailed.mockResolvedValue({ retried: 2, deadLettered: 1 });

      await service.notificationRetry(NOW, 'test');

      expect(queue.retryFailed).toHaveBeenCalledTimes(1);
      expect(repos.workerLogs.save).toHaveBeenCalledWith(
        expect.objectContaining({
          job: 'notification_retry',
          outcome: 'notif_retry',
          action: expect.stringContaining('re-queued 2'),
        }),
      );
    });
  });

  describe('priceChangeCheck', () => {
    it('proves a menu price change never alters an existing booking booked_price', async () => {
      const { service, repos } = buildService();
      const current = [booking({ id: 'b-1', bookedPrice: 2500 })];
      repos.bookings.find.mockResolvedValue(current);

      // The menu price changed (simulated by the caller); bookings must not move.
      const result = await service.priceChangeCheck('r-moets', [{ id: 'b-1', bookedPrice: 2500 }]);

      expect(result).toEqual({ checked: 1, changed: [] });
      expect(repos.bookings.save).not.toHaveBeenCalled();
      expect(repos.workerLogs.save).toHaveBeenCalledWith(
        expect.objectContaining({ job: 'price_change_check', outcome: 'price_frozen' }),
      );
    });

    it('reports any booking whose booked_price did move', async () => {
      const { service, repos } = buildService();
      repos.bookings.find.mockResolvedValue([booking({ id: 'b-1', bookedPrice: 9999 })]);

      const result = await service.priceChangeCheck('r-moets', [{ id: 'b-1', bookedPrice: 2500 }]);

      expect(result.changed).toEqual(['b-1']);
      expect(repos.workerLogs.save).toHaveBeenCalledWith(
        expect.objectContaining({ job: 'price_change_check', outcome: 'price_changed' }),
      );
    });
  });

  describe('run', () => {
    it('rejects an unknown job name', async () => {
      const { service } = buildService();
      await expect(service.run('driver_doc_expiry', 'test')).rejects.toThrow(
        'Unknown worker job: driver_doc_expiry',
      );
    });
  });

  describe('hotel reminders (Phase 5)', () => {
    function hotelBooking(partial: Record<string, unknown>): Record<string, unknown> {
      return {
        id: 'hb-1',
        customerId: 'u-cust',
        hotelId: 'h-1',
        checkIn: '2026-12-06',
        checkOut: '2026-12-08',
        status: 'confirmed',
        ...partial,
      };
    }

    it('reminds a guest checking in tomorrow, once', async () => {
      const { service, repos, events } = buildService();
      repos.hotelBookings.find.mockResolvedValue([hotelBooking({})]);
      repos.workerLogs.find.mockResolvedValue([]);
      repos.hotels.findOne.mockResolvedValue({ id: 'h-1', name: 'Placeholder Hotel — CP' });

      await service.hotelCheckinReminder(new Date('2026-12-05T09:00:00'), 'test');

      expect(events.emitEvent).toHaveBeenCalledWith(
        expect.objectContaining({
          type: 'hotel_checkin_reminder',
          userId: 'u-cust',
          template: 'hotel_checkin_reminder',
        }),
      );
      expect(repos.workerLogs.save).toHaveBeenCalledWith(
        expect.objectContaining({
          job: 'hotel_checkin_reminder',
          action: 'hotel_checkin_reminder_sent:hb-1',
        }),
      );
    });

    it('does not remind twice for the same booking', async () => {
      const { service, repos, events } = buildService();
      repos.hotelBookings.find.mockResolvedValue([hotelBooking({})]);
      repos.workerLogs.find.mockResolvedValue([
        { job: 'hotel_checkin_reminder', action: 'hotel_checkin_reminder_sent:hb-1' },
      ]);

      await service.hotelCheckinReminder(new Date('2026-12-05T09:00:00'), 'test');

      expect(events.emitEvent).not.toHaveBeenCalled();
    });

    it('reminds a guest checking out today', async () => {
      const { service, repos, events } = buildService();
      repos.hotelBookings.find.mockResolvedValue([hotelBooking({ checkOut: '2026-12-05' })]);
      repos.workerLogs.find.mockResolvedValue([]);
      repos.hotels.findOne.mockResolvedValue({ id: 'h-1', name: 'Placeholder Hotel — CP' });

      await service.hotelCheckoutReminder(new Date('2026-12-05T09:00:00'), 'test');

      expect(events.emitEvent).toHaveBeenCalledWith(
        expect.objectContaining({
          type: 'hotel_checkout_reminder',
          userId: 'u-cust',
          template: 'hotel_checkout_reminder',
        }),
      );
    });

    it('only asks the database for confirmed bookings, and skips ones not due', async () => {
      const { service, repos, events } = buildService();
      // The mock returns what the DB would for { status: 'confirmed' }:
      // one confirmed booking whose check-in is NOT tomorrow.
      repos.hotelBookings.find.mockResolvedValue([
        hotelBooking({ id: 'hb-2', checkIn: '2026-12-07' }),
      ]);
      repos.workerLogs.find.mockResolvedValue([]);

      await service.hotelCheckinReminder(new Date('2026-12-05T09:00:00'), 'test');

      expect(repos.hotelBookings.find).toHaveBeenCalledWith({
        where: { status: 'confirmed' },
      });
      expect(events.emitEvent).not.toHaveBeenCalled();
    });
  });
});
