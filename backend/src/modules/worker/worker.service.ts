import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { IsNull, Not, Repository } from 'typeorm';
import { Booking } from '../../database/entities/booking.entity';
import { Call } from '../../database/entities/call.entity';
import { Hotel } from '../../database/entities/hotel.entity';
import { HotelBooking } from '../../database/entities/hotel-booking.entity';
import { Notification } from '../../database/entities/notification.entity';
import { Payment } from '../../database/entities/payment.entity';
import { Restaurant } from '../../database/entities/restaurant.entity';
import { User } from '../../database/entities/user.entity';
import { Walkin } from '../../database/entities/walkin.entity';
import { WorkerLog } from '../../database/entities/worker-log.entity';
import { NotificationEventBus } from '../notifications/notifications.event-bus';
import { NotificationsQueue } from '../notifications/notifications.queue';
import { bookedPricesUnchanged, type BookedPriceSnapshot } from './price-freeze';

/** Slot start as a local Date from the booking's date + time_slot. */
export function slotStart(date: string, timeSlot: string): Date {
  return new Date(`${date}T${timeSlot}:00`);
}

/** Local YYYY-MM-DD for a Date (licence expiry dates are date-only). */
export function dateOnly(d: Date): string {
  const pad = (n: number): string => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export const REMINDER_LEAD_MS = 2 * 60 * 60 * 1000;
export const NO_SHOW_GRACE_MS = 15 * 60 * 1000;

/**
 * Background worker — blueprint §20.1. Every job writes a worker_logs row
 * (job, trigger, action, outcome) so super admin can see what it did.
 *
 * SKIPPED: driver_doc_expiry — drivers/guides are Phase 2 scope; no
 * driver doc-expiry job is implemented here.
 *
 * HOTELS (Phase 5): hotel_checkin_reminder + hotel_checkout_reminder run
 * here on the same scan pattern as booking_reminder. The review request
 * after a stay is NOT a worker job — hotel-bookings complete() emits
 * hotel_review_request the moment the stay is marked completed, which
 * is exactly when §9 wants it.
 *
 * OPEN QUESTIONS (not decided here): §16 Q4 retention period — default
 * 90 days via CALL_RECORDING_RETENTION_DAYS; §16 Q5 table-ready
 * countdown — default 10 minutes via TABLE_READY_COUNTDOWN_MINUTES.
 * §16 Q11 (how many no-shows before an account is flagged/blocked) is
 * also open: the sweep only flags the booking itself as no-show, it
 * never blocks an account.
 *
 * All jobs are plain methods with mocked repositories in tests — no live
 * Redis or Postgres is needed to unit-test them. The BullMQ scheduler
 * (worker.queue.ts / worker.processor.ts) only activates when Redis is
 * configured.
 */
@Injectable()
export class WorkerService {
  private readonly logger = new Logger(WorkerService.name);
  private readonly countdownMs: number;
  private readonly retentionDays: number;

  constructor(
    @InjectRepository(WorkerLog)
    private readonly workerLogs: Repository<WorkerLog>,
    @InjectRepository(Booking)
    private readonly bookings: Repository<Booking>,
    @InjectRepository(Walkin)
    private readonly walkins: Repository<Walkin>,
    @InjectRepository(Call)
    private readonly calls: Repository<Call>,
    @InjectRepository(Payment)
    private readonly payments: Repository<Payment>,
    @InjectRepository(Restaurant)
    private readonly restaurants: Repository<Restaurant>,
    @InjectRepository(Notification)
    private readonly notifications: Repository<Notification>,
    @InjectRepository(User)
    private readonly users: Repository<User>,
    @InjectRepository(HotelBooking)
    private readonly hotelBookings: Repository<HotelBooking>,
    @InjectRepository(Hotel)
    private readonly hotels: Repository<Hotel>,
    private readonly events: NotificationEventBus,
    private readonly queue: NotificationsQueue,
    private readonly configService: ConfigService,
  ) {
    this.countdownMs =
      (configService.get<number>('app.tableReadyCountdownMinutes') ?? 10) * 60 * 1000;
    this.retentionDays = configService.get<number>('app.callRecordingRetentionDays') ?? 90;
  }

  /** Dispatch one job by name (called by the BullMQ processor). */
  async run(jobName: string, trigger: string, now = new Date()): Promise<void> {
    switch (jobName) {
      case 'waitlist_release':
        await this.waitlistRelease(now, trigger);
        break;
      case 'booking_reminder':
        await this.bookingReminder(now, trigger);
        break;
      case 'no_show_sweep':
        await this.noShowSweep(now, trigger);
        break;
      case 'recording_retention':
        await this.recordingRetention(now, trigger);
        break;
      case 'screenshot_retention':
        await this.screenshotRetention(now, trigger);
        break;
      case 'licence_expiry':
        await this.licenceExpiry(now, trigger);
        break;
      case 'hotel_checkin_reminder':
        await this.hotelCheckinReminder(now, trigger);
        break;
      case 'hotel_checkout_reminder':
        await this.hotelCheckoutReminder(now, trigger);
        break;
      case 'notification_retry':
        await this.notificationRetry(now, trigger);
        break;
      default:
        throw new Error(`Unknown worker job: ${jobName}`);
    }
  }

  /**
   * waitlist_release (every 30 s): a table-ready walk-in whose countdown
   * expired without arrival → 'expired', and the next party in line is
   * notified (push + WhatsApp, table_ready template).
   */
  async waitlistRelease(now = new Date(), trigger = 'manual'): Promise<void> {
    const ready = await this.walkins.find({ where: { status: 'ready' } });
    const expired = ready.filter(
      (w) => w.calledAt && w.calledAt.getTime() + this.countdownMs < now.getTime(),
    );
    let notified = 0;
    for (const walkin of expired) {
      walkin.status = 'expired';
      await this.walkins.save(walkin);
      const next = await this.walkins.find({
        where: { restaurantId: walkin.restaurantId, status: 'waiting' },
        order: { waitlistNumber: 'ASC' },
        take: 1,
      });
      const party = next[0];
      if (!party?.customerId) continue;
      const restaurant = await this.restaurants.findOne({
        where: { id: walkin.restaurantId },
      });
      for (const channel of ['push', 'whatsapp'] as const) {
        this.events.emitEvent({
          type: 'table_ready',
          userId: party.customerId,
          channel,
          template: 'table_ready',
          vars: { name: 'guest', restaurant: restaurant?.name ?? 'the restaurant', id: party.id },
        });
      }
      notified++;
    }
    await this.writeLog(
      'waitlist_release',
      trigger,
      `expired ${expired.length} table-ready walk-in(s), notified ${notified} next part(ies)`,
      'waitlist_release',
    );
  }

  /**
   * booking_reminder (at T-2h): confirmed bookings whose slot starts
   * within the next 2 hours get a push + WhatsApp reminder. A booking is
   * reminded once — reminder_sent log rows are the dedupe record, so a
   * re-run never double-reminds.
   */
  async bookingReminder(now = new Date(), trigger = 'manual'): Promise<void> {
    const due = (await this.bookings.find({ where: { status: 'confirmed' } })).filter((b) => {
      const start = slotStart(b.date, b.timeSlot).getTime();
      return start > now.getTime() && start <= now.getTime() + REMINDER_LEAD_MS;
    });
    const sentLogs = await this.workerLogs.find({ where: { job: 'booking_reminder' } });
    const alreadySent = new Set(
      sentLogs
        .map((l) => l.action)
        .filter((a) => a.startsWith('reminder_sent:'))
        .map((a) => a.slice('reminder_sent:'.length)),
    );
    const names = new Map<string, string>();
    let sent = 0;
    for (const booking of due) {
      if (alreadySent.has(booking.id)) continue;
      if (!names.has(booking.restaurantId)) {
        const restaurant = await this.restaurants.findOne({
          where: { id: booking.restaurantId },
        });
        names.set(booking.restaurantId, restaurant?.name ?? 'the restaurant');
      }
      for (const channel of ['push', 'whatsapp'] as const) {
        this.events.emitEvent({
          type: 'booking_reminder',
          userId: booking.customerId,
          channel,
          template: 'booking_reminder',
          vars: {
            name: booking.guestName ?? 'guest',
            restaurant: names.get(booking.restaurantId) as string,
            date: booking.date,
            time: booking.timeSlot,
            id: booking.id,
          },
          relatedBookingId: booking.id,
        });
      }
      await this.writeLog(
        'booking_reminder',
        trigger,
        `reminder_sent:${booking.id}`,
        'reminder_sent',
      );
      sent++;
    }
    if (sent === 0) {
      await this.writeLog(
        'booking_reminder',
        trigger,
        'no bookings due a reminder in the next 2 hours',
        'reminder_sent',
      );
    }
  }

  /**
   * no_show_sweep (at slot + 15 min): a confirmed booking whose slot
   * started more than 15 minutes ago with no arrival → 'no-show'.
   * Only the booking is flagged (§16 Q11 account rule is still open).
   */
  async noShowSweep(now = new Date(), trigger = 'manual'): Promise<void> {
    const overdue = (await this.bookings.find({ where: { status: 'confirmed' } })).filter(
      (b) => slotStart(b.date, b.timeSlot).getTime() + NO_SHOW_GRACE_MS < now.getTime(),
    );
    for (const booking of overdue) {
      booking.status = 'no-show';
      await this.bookings.save(booking);
    }
    await this.writeLog(
      'no_show_sweep',
      trigger,
      `flagged ${overdue.length} confirmed booking(s) as no-show`,
      'no_show_flagged',
    );
  }

  /**
   * hotel_checkin_reminder (every 60 s scan, blueprint §9): confirmed
   * hotel bookings whose check-in is tomorrow get a push + WhatsApp
   * reminder. Sent once per booking — the worker_logs action is the
   * dedupe record, same pattern as booking_reminder.
   */
  async hotelCheckinReminder(now = new Date(), trigger = 'manual'): Promise<void> {
    const tomorrow = dateOnly(new Date(now.getTime() + 86_400_000));
    const due = (await this.hotelBookings.find({ where: { status: 'confirmed' } })).filter(
      (b) => b.checkIn === tomorrow,
    );
    const sent = await this.sentHotelReminderIds('hotel_checkin_reminder');
    let reminded = 0;
    for (const booking of due) {
      if (sent.has(booking.id)) continue;
      const hotel = await this.hotels.findOne({ where: { id: booking.hotelId } });
      for (const channel of ['push', 'whatsapp'] as const) {
        this.events.emitEvent({
          type: 'hotel_checkin_reminder',
          userId: booking.customerId,
          channel,
          template: 'hotel_checkin_reminder',
          vars: {
            name: 'guest',
            hotel: hotel?.name ?? 'the hotel',
            checkIn: booking.checkIn,
            id: booking.id,
          },
          relatedBookingId: booking.id,
        });
      }
      await this.writeLog(
        'hotel_checkin_reminder',
        trigger,
        `hotel_checkin_reminder_sent:${booking.id}`,
        'reminder_sent',
      );
      reminded++;
    }
    if (reminded === 0) {
      await this.writeLog(
        'hotel_checkin_reminder',
        trigger,
        'no hotel check-ins tomorrow',
        'reminder_sent',
      );
    }
  }

  /**
   * hotel_checkout_reminder (every 60 s scan, blueprint §9): confirmed
   * hotel bookings whose check-out is today get a push + WhatsApp
   * reminder. Sent once per booking, same dedupe pattern as above.
   */
  async hotelCheckoutReminder(now = new Date(), trigger = 'manual'): Promise<void> {
    const today = dateOnly(now);
    const due = (await this.hotelBookings.find({ where: { status: 'confirmed' } })).filter(
      (b) => b.checkOut === today,
    );
    const sent = await this.sentHotelReminderIds('hotel_checkout_reminder');
    let reminded = 0;
    for (const booking of due) {
      if (sent.has(booking.id)) continue;
      const hotel = await this.hotels.findOne({ where: { id: booking.hotelId } });
      for (const channel of ['push', 'whatsapp'] as const) {
        this.events.emitEvent({
          type: 'hotel_checkout_reminder',
          userId: booking.customerId,
          channel,
          template: 'hotel_checkout_reminder',
          vars: {
            name: 'guest',
            hotel: hotel?.name ?? 'the hotel',
            checkOut: booking.checkOut,
            id: booking.id,
          },
          relatedBookingId: booking.id,
        });
      }
      await this.writeLog(
        'hotel_checkout_reminder',
        trigger,
        `hotel_checkout_reminder_sent:${booking.id}`,
        'reminder_sent',
      );
      reminded++;
    }
    if (reminded === 0) {
      await this.writeLog(
        'hotel_checkout_reminder',
        trigger,
        'no hotel check-outs today',
        'reminder_sent',
      );
    }
  }

  /** Booking ids already reminded by one hotel reminder job (dedupe). */
  private async sentHotelReminderIds(job: string): Promise<Set<string>> {
    const logs = await this.workerLogs.find({ where: { job } });
    const prefix = `${job}_sent:`;
    return new Set(
      logs
        .map((l) => l.action)
        .filter((a) => a.startsWith(prefix))
        .map((a) => a.slice(prefix.length)),
    );
  }

  /**
   * recording_retention (daily 03:00): call recordings older than N days
   * are purged. Only the recording reference is cleared — there is no
   * cloud storage wired yet, so no real file is deleted; the stub
   * purgeRecordingFromStorage() marks that gap explicitly.
   */
  async recordingRetention(now = new Date(), trigger = 'manual'): Promise<void> {
    const cutoff = now.getTime() - this.retentionDays * 24 * 60 * 60 * 1000;
    const stale = (await this.calls.find({ where: { recordingUrl: Not(IsNull()) } })).filter(
      (c) => c.createdAt && c.createdAt.getTime() < cutoff,
    );
    for (const call of stale) {
      this.purgeRecordingFromStorage(call.recordingUrl as string);
      call.recordingUrl = undefined;
      await this.calls.save(call);
    }
    await this.writeLog(
      'recording_retention',
      trigger,
      `purged ${stale.length} call recording reference(s) older than ${this.retentionDays} days`,
      'recording_purged',
    );
  }

  /**
   * STUB — no cloud storage is wired for call recordings yet, so there is
   * no real file to delete. When a storage provider lands, delete the
   * file here BEFORE the reference is cleared in recordingRetention().
   */
  purgeRecordingFromStorage(recordingUrl: string): void {
    this.logger.log(
      `STUB: no cloud storage wired — recording file NOT deleted, only the reference is cleared: ${recordingUrl}`,
    );
  }

  /**
   * screenshot_retention (daily 03:00): payment screenshots older than N
   * days are purged (screenshots are sensitive PII — bank details can
   * show in them). Same N as recordings (§16 Q4 covers both).
   */
  async screenshotRetention(now = new Date(), trigger = 'manual'): Promise<void> {
    const cutoff = now.getTime() - this.retentionDays * 24 * 60 * 60 * 1000;
    const stale = (await this.payments.find({ where: { screenshotUrl: Not(IsNull()) } })).filter(
      (p) => p.recordedAt && p.recordedAt.getTime() < cutoff,
    );
    for (const payment of stale) {
      payment.screenshotUrl = undefined;
      await this.payments.save(payment);
    }
    await this.writeLog(
      'screenshot_retention',
      trigger,
      `purged ${stale.length} payment screenshot reference(s) older than ${this.retentionDays} days`,
      'screenshot_purged',
    );
  }

  /**
   * licence_expiry (daily 02:00): an approved restaurant whose FSSAI or
   * liquor licence expired → status 'suspended', super admin notified.
   * The licence fields exist (fssai_expiry / liquor_expiry); 'suspended'
   * is a new status value added in Phase 4 (varchar column, no
   * migration needed).
   */
  async licenceExpiry(now = new Date(), trigger = 'manual'): Promise<void> {
    const today = dateOnly(now);
    const approved = await this.restaurants.find({ where: { status: 'approved' } });
    const expired = approved.filter(
      (r) => (r.fssaiExpiry && r.fssaiExpiry < today) || (r.liquorExpiry && r.liquorExpiry < today),
    );
    const superAdminEmail = this.configSuperAdminEmail();
    const superAdmin = superAdminEmail
      ? await this.users.findOne({ where: { email: superAdminEmail } })
      : null;
    for (const restaurant of expired) {
      const licence = restaurant.fssaiExpiry && restaurant.fssaiExpiry < today ? 'FSSAI' : 'liquor';
      const expiry = licence === 'FSSAI' ? restaurant.fssaiExpiry : restaurant.liquorExpiry;
      restaurant.status = 'suspended';
      await this.restaurants.save(restaurant);
      if (superAdmin) {
        this.events.emitEvent({
          type: 'licence_suspended',
          userId: superAdmin.id,
          channel: 'email',
          template: 'licence_suspended',
          vars: { name: restaurant.name, licence, date: expiry as string },
        });
      }
    }
    await this.writeLog(
      'licence_expiry',
      trigger,
      `suspended ${expired.length} restaurant(s) with an expired licence` +
        (expired.length > 0 && !superAdmin
          ? '; super admin not notified (no super-admin user found)'
          : ''),
      'licence_suspended',
    );
  }

  /** notification_retry (every 60 s): re-queue failed sends, 3 attempts, then dead-letter. */
  async notificationRetry(now = new Date(), trigger = 'manual'): Promise<void> {
    void now;
    const { retried, deadLettered } = await this.queue.retryFailed();
    await this.writeLog(
      'notification_retry',
      trigger,
      `re-queued ${retried} failed notification(s), ${deadLettered} still dead-lettered`,
      'notif_retry',
    );
  }

  /**
   * price_change_check (on menu save): verify that a menu price change
   * left every existing booking's booked_price untouched. `before` is the
   * pre-save snapshot of the restaurant's bookings; the check re-reads
   * them after the save and compares. No menu price-edit endpoint exists
   * yet (menus are seeded and approved/rejected only), so this is the
   * guard the future menu-update path must call — the test proves the
   * invariant (a menu price change never alters booked_price).
   */
  async priceChangeCheck(
    restaurantId: string,
    before: BookedPriceSnapshot[],
    trigger = 'menu-save',
  ): Promise<{ checked: number; changed: string[] }> {
    const current = await this.bookings.find({ where: { restaurantId } });
    const after: BookedPriceSnapshot[] = current.map((b) => ({
      id: b.id,
      bookedPrice: b.bookedPrice,
    }));
    const { unchanged, changedIds } = bookedPricesUnchanged(before, after);
    await this.writeLog(
      'price_change_check',
      trigger,
      `checked ${after.length} booking(s) for restaurant ${restaurantId}; ${changedIds.length} booked_price(s) changed`,
      unchanged ? 'price_frozen' : 'price_changed',
    );
    return { checked: after.length, changed: changedIds };
  }

  private configSuperAdminEmail(): string {
    return this.configService.get<string>('app.superAdminEmail') ?? '';
  }

  private async writeLog(
    job: string,
    trigger: string,
    action: string,
    outcome: string,
  ): Promise<void> {
    await this.workerLogs.save(this.workerLogs.create({ job, trigger, action, outcome }));
  }
}
