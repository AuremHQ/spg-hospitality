import {
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Booking } from '../../database/entities/booking.entity';
import { Hotel } from '../../database/entities/hotel.entity';
import { HotelBooking } from '../../database/entities/hotel-booking.entity';
import { Payment } from '../../database/entities/payment.entity';
import { Restaurant } from '../../database/entities/restaurant.entity';
import type { JwtPayload } from '../auth/jwt.strategy';
import { NotificationEventBus } from '../notifications/notifications.event-bus';
import type { RecordPaymentDto } from './dto/record-payment.dto';

export interface PaymentSummary {
  /** Bill amount from the booking's booked_price snapshot (null if none). */
  billAmount: number | null;
  /** Sum of all recorded payment rows for the booking (split bill). */
  totalRecorded: number;
  /** Sum of confirmed payment rows only. */
  totalConfirmed: number;
  /** Sum of still-pending payment rows (needed by the app's totals strip). */
  totalPending: number;
  /** Sum of disputed payment rows. */
  totalDisputed: number;
  /** Bill minus confirmed, floored at 0 (null when there is no bill). */
  remaining: number | null;
  /** True when sum(confirmed) >= bill amount (blueprint §11). */
  billFullyConfirmed: boolean;
}

export interface BookingPayments {
  bookingId: string;
  /** Rows under the `items` key (merge fix: the app reads `data.items`). */
  items: Payment[];
  summary: PaymentSummary;
}

export interface PaymentReceipt {
  payment: Payment;
  /** Receipt data as JSON from the recorded payment; no PDF at launch. */
  receipt: {
    receiptNumber: string;
    /** Restaurant booking id, or hotel booking id for hotel payments. */
    bookingId: string;
    /** Null for hotel payments (see hotelId instead). */
    restaurantId: string | null;
    /** Null for restaurant payments. */
    hotelId: string | null;
    /** Null for restaurant payments. */
    hotelBookingId: string | null;
    customerId: string;
    amount: number;
    method: string;
    utr: string | null;
    status: string;
    settlementStatus: string;
    recordedAt: Date;
    confirmedAt: Date | null;
  };
}

/**
 * QR-direct payments — blueprint §6, §11.
 *
 * The app NEVER holds money: no payment gateway, no card storage, no
 * automated UTR/NPCI verification (Phase 2 upgrade). A payment is a record
 * (amount + 12-digit UTR + optional screenshot) that the restaurant
 * manually confirms. A refund is a note only — no refund flow in the app.
 * A booking can have N payment rows (split bill); the bill is settled
 * when sum(confirmed) >= booked_price.
 */
@Injectable()
export class PaymentsService {
  constructor(
    @InjectRepository(Payment)
    private readonly payments: Repository<Payment>,
    @InjectRepository(Booking)
    private readonly bookings: Repository<Booking>,
    @InjectRepository(Restaurant)
    private readonly restaurants: Repository<Restaurant>,
    @InjectRepository(HotelBooking)
    private readonly hotelBookings: Repository<HotelBooking>,
    @InjectRepository(Hotel)
    private readonly hotels: Repository<Hotel>,
    private readonly events: NotificationEventBus,
  ) {}

  /** Record a payment for a booking — status pending, settlement PENDING. */
  async record(bookingId: string, dto: RecordPaymentDto, user: JwtPayload): Promise<Payment> {
    const booking = await this.loadBooking(bookingId);
    await this.assertPaymentAccess(booking, user);
    const payment = this.payments.create({
      bookingId: booking.id,
      restaurantId: booking.restaurantId,
      customerId: booking.customerId,
      amount: dto.amount,
      method: dto.method ?? 'UPI',
      utr: dto.utr,
      screenshotUrl: dto.screenshotUrl,
      grossAmount: booking.bookedPrice ?? undefined,
      status: 'pending',
      settlementStatus: 'PENDING',
    });
    const saved = await this.payments.save(payment);
    const restaurant = await this.restaurants.findOne({ where: { id: booking.restaurantId } });
    if (restaurant?.adminUserId) {
      this.events.emitEvent({
        type: 'payment_recorded',
        userId: restaurant.adminUserId,
        channel: 'push',
        template: 'payment_recorded',
        vars: { amount: saved.amount, id: booking.id },
        relatedBookingId: booking.id,
        relatedPaymentId: saved.id,
      });
    }
    return saved;
  }

  /** Payments for a booking, with the bill summary (split-bill check). */
  async listForBooking(bookingId: string, user: JwtPayload): Promise<BookingPayments> {
    const booking = await this.loadBooking(bookingId);
    await this.assertPaymentAccess(booking, user);
    const payments = await this.payments.find({
      where: { bookingId },
      order: { recordedAt: 'DESC' },
    });
    return { bookingId, items: payments, summary: this.summarize(booking, payments) };
  }

  /**
   * Record a hotel payment — the Phase 3 I-paid flow for hotel bookings
   * (blueprint §8, Option A QR-direct). The customer scans the hotel's
   * own QR, pays, then records amount + 12-digit UTR here; the hotel
   * confirms receipt. Same rules as restaurants: no gateway, no
   * automated UTR verification, the hotel's manual confirm is the check.
   */
  async recordForHotelBooking(
    hotelBookingId: string,
    dto: RecordPaymentDto,
    user: JwtPayload,
  ): Promise<Payment> {
    const booking = await this.loadHotelBooking(hotelBookingId);
    await this.assertHotelPaymentAccess(booking, user);
    const payment = this.payments.create({
      hotelBookingId: booking.id,
      hotelId: booking.hotelId,
      customerId: booking.customerId,
      amount: dto.amount,
      method: dto.method ?? 'UPI',
      utr: dto.utr,
      screenshotUrl: dto.screenshotUrl,
      grossAmount: booking.totalPrice ?? undefined,
      status: 'pending',
      settlementStatus: 'PENDING',
    });
    const saved = await this.payments.save(payment);
    const hotel = await this.hotels.findOne({ where: { id: booking.hotelId } });
    if (hotel?.adminUserId) {
      this.events.emitEvent({
        type: 'payment_recorded',
        userId: hotel.adminUserId,
        channel: 'push',
        template: 'payment_recorded',
        vars: { amount: saved.amount, id: booking.id },
        relatedBookingId: booking.id,
        relatedPaymentId: saved.id,
      });
    }
    return saved;
  }

  /** Payments for a hotel booking, with the bill summary. */
  async listForHotelBooking(hotelBookingId: string, user: JwtPayload): Promise<BookingPayments> {
    const booking = await this.loadHotelBooking(hotelBookingId);
    await this.assertHotelPaymentAccess(booking, user);
    const payments = await this.payments.find({
      where: { hotelBookingId },
      order: { recordedAt: 'DESC' },
    });
    return {
      bookingId: hotelBookingId,
      items: payments,
      summary: this.summarizeHotel(booking, payments),
    };
  }

  /**
   * Admin payments queue (Lane 3 bonus): all payments, optionally filtered
   * to one restaurant. Super admin only. The per-booking endpoints are
   * unchanged — the admin UI may merge those lists instead.
   */
  async listAll(filter: { restaurantId?: string }, user: JwtPayload): Promise<Payment[]> {
    if (user.role !== 'super_admin') {
      throw new ForbiddenException('Only a super admin can list all payments');
    }
    return this.payments.find({
      where: filter.restaurantId ? { restaurantId: filter.restaurantId } : {},
      order: { recordedAt: 'DESC' },
    });
  }

  /** One payment + its receipt data. Works for restaurant and hotel payments. */
  async getOne(id: string, user: JwtPayload): Promise<PaymentReceipt> {
    const payment = await this.payments.findOne({ where: { id } });
    if (!payment) throw new NotFoundException(`Payment ${id} not found`);
    if (payment.hotelBookingId) {
      const booking = await this.loadHotelBooking(payment.hotelBookingId);
      await this.assertHotelPaymentAccess(booking, user);
      return {
        payment,
        receipt: {
          receiptNumber: payment.id,
          bookingId: payment.hotelBookingId,
          restaurantId: null,
          hotelId: payment.hotelId ?? null,
          hotelBookingId: payment.hotelBookingId,
          customerId: payment.customerId,
          amount: payment.amount,
          method: payment.method,
          utr: payment.utr ?? null,
          status: payment.status,
          settlementStatus: payment.settlementStatus,
          recordedAt: payment.recordedAt,
          confirmedAt: payment.confirmedAt ?? null,
        },
      };
    }
    const booking = await this.loadBooking(payment.bookingId as string);
    await this.assertPaymentAccess(booking, user);
    return {
      payment,
      receipt: {
        receiptNumber: payment.id,
        bookingId: payment.bookingId as string,
        restaurantId: payment.restaurantId ?? null,
        hotelId: null,
        hotelBookingId: null,
        customerId: payment.customerId,
        amount: payment.amount,
        method: payment.method,
        utr: payment.utr ?? null,
        status: payment.status,
        settlementStatus: payment.settlementStatus,
        recordedAt: payment.recordedAt,
        confirmedAt: payment.confirmedAt ?? null,
      },
    };
  }

  /**
   * Restaurant confirms receipt — restaurant admin (own restaurant only)
   * or super admin. Sets status confirmed, confirmed_at, settlement
   * CONFIRMED. The UTR itself is never auto-verified; this manual confirm
   * is the only real check (blueprint §6).
   */
  async confirm(id: string, user: JwtPayload): Promise<Payment> {
    const payment = await this.loadPayment(id);
    const target = payment.hotelBookingId
      ? await this.confirmHotelPayment(payment, user)
      : await this.confirmRestaurantPayment(payment, user);
    if (payment.status !== 'pending') {
      throw new ConflictException(
        `Only a pending payment can be confirmed (now ${payment.status})`,
      );
    }
    payment.status = 'confirmed';
    payment.confirmedAt = new Date();
    payment.settlementStatus = 'CONFIRMED';
    const saved = await this.payments.save(payment);
    this.events.emitEvent({
      type: 'payment_confirmed',
      userId: target.customerId,
      channel: 'push',
      template: 'payment_confirmed',
      vars: { name: target.guestName, amount: saved.amount, id: target.bookingId },
      relatedBookingId: target.bookingId,
      relatedPaymentId: saved.id,
    });
    return saved;
  }

  /** Hotel confirms receipt of a hotel payment — its own admin or super admin. */
  private async confirmHotelPayment(
    payment: Payment,
    user: JwtPayload,
  ): Promise<{ customerId: string; bookingId: string; guestName: string }> {
    const booking = await this.loadHotelBooking(payment.hotelBookingId as string);
    await this.assertHotelOwnership(booking, user);
    return { customerId: booking.customerId, bookingId: booking.id, guestName: 'guest' };
  }

  /** Restaurant confirms receipt of a restaurant payment — its own admin or super admin. */
  private async confirmRestaurantPayment(
    payment: Payment,
    user: JwtPayload,
  ): Promise<{ customerId: string; bookingId: string; guestName: string }> {
    const booking = await this.loadBooking(payment.bookingId as string);
    await this.assertRestaurantOwnership(booking, user);
    return {
      customerId: booking.customerId,
      bookingId: booking.id,
      guestName: booking.guestName ?? 'guest',
    };
  }

  /** Restaurant or hotel flags a dispute — its own admin or super admin. */
  async dispute(id: string, user: JwtPayload): Promise<Payment> {
    const payment = await this.loadPayment(id);
    const target = payment.hotelBookingId
      ? await this.disputeHotelPayment(payment, user)
      : await this.disputeRestaurantPayment(payment, user);
    if (payment.status === 'disputed') {
      throw new ConflictException('This payment is already disputed');
    }
    if (payment.status === 'refunded') {
      throw new ConflictException('A refunded payment cannot be disputed');
    }
    payment.status = 'disputed';
    const saved = await this.payments.save(payment);
    this.events.emitEvent({
      type: 'payment_disputed',
      userId: target.customerId,
      channel: 'push',
      template: 'payment_disputed',
      vars: { id: target.bookingId },
      relatedBookingId: target.bookingId,
      relatedPaymentId: saved.id,
    });
    return saved;
  }

  private async disputeHotelPayment(
    payment: Payment,
    user: JwtPayload,
  ): Promise<{ customerId: string; bookingId: string }> {
    const booking = await this.loadHotelBooking(payment.hotelBookingId as string);
    await this.assertHotelOwnership(booking, user);
    return { customerId: booking.customerId, bookingId: booking.id };
  }

  private async disputeRestaurantPayment(
    payment: Payment,
    user: JwtPayload,
  ): Promise<{ customerId: string; bookingId: string }> {
    const booking = await this.loadBooking(payment.bookingId as string);
    await this.assertRestaurantOwnership(booking, user);
    return { customerId: booking.customerId, bookingId: booking.id };
  }

  private summarize(booking: Booking, payments: Payment[]): PaymentSummary {
    return this.summarizeBill(booking.bookedPrice ?? null, payments);
  }

  /** Hotel bill summary — the bill is the booking's frozen totalPrice. */
  private summarizeHotel(booking: HotelBooking, payments: Payment[]): PaymentSummary {
    return this.summarizeBill(booking.totalPrice ?? null, payments);
  }

  private summarizeBill(billAmount: number | null, payments: Payment[]): PaymentSummary {
    const totalRecorded = payments.reduce((sum, p) => sum + p.amount, 0);
    const totalConfirmed = payments
      .filter((p) => p.status === 'confirmed')
      .reduce((sum, p) => sum + p.amount, 0);
    const totalPending = payments
      .filter((p) => p.status === 'pending')
      .reduce((sum, p) => sum + p.amount, 0);
    const totalDisputed = payments
      .filter((p) => p.status === 'disputed')
      .reduce((sum, p) => sum + p.amount, 0);
    const remaining = billAmount === null ? null : Math.max(0, billAmount - totalConfirmed);
    return {
      billAmount,
      totalRecorded,
      totalConfirmed,
      totalPending,
      totalDisputed,
      remaining,
      billFullyConfirmed: billAmount !== null && totalConfirmed >= billAmount,
    };
  }

  private async loadBooking(id: string): Promise<Booking> {
    const booking = await this.bookings.findOne({ where: { id } });
    if (!booking) throw new NotFoundException(`Booking ${id} not found`);
    return booking;
  }

  private async loadHotelBooking(id: string): Promise<HotelBooking> {
    const booking = await this.hotelBookings.findOne({ where: { id } });
    if (!booking) throw new NotFoundException(`Hotel booking ${id} not found`);
    return booking;
  }

  private async loadPayment(id: string): Promise<Payment> {
    const payment = await this.payments.findOne({ where: { id } });
    if (!payment) throw new NotFoundException(`Payment ${id} not found`);
    return payment;
  }

  /**
   * The booking's customer, the restaurant's own admin, or super admin may
   * record / view payments (the restaurant partner may also submit proof,
   * blueprint §6 step 4).
   */
  private async assertPaymentAccess(booking: Booking, user: JwtPayload): Promise<void> {
    if (user.role === 'super_admin') return;
    if (booking.customerId === user.sub) return;
    if (user.role === 'restaurant_admin') {
      const restaurant = await this.restaurants.findOne({ where: { id: booking.restaurantId } });
      if (restaurant?.adminUserId === user.sub) return;
    }
    throw new ForbiddenException('This booking is not yours');
  }

  /** Confirm / dispute: restaurant admin of that restaurant, or super admin. */
  private async assertRestaurantOwnership(booking: Booking, user: JwtPayload): Promise<void> {
    if (user.role === 'super_admin') return;
    if (user.role !== 'restaurant_admin') {
      throw new ForbiddenException(`Role '${user.role}' cannot change this payment`);
    }
    const restaurant = await this.restaurants.findOne({ where: { id: booking.restaurantId } });
    if (!restaurant || restaurant.adminUserId !== user.sub) {
      throw new ForbiddenException('This restaurant is not yours');
    }
  }

  /**
   * The hotel booking's customer, the hotel's own admin, or super admin
   * may record / view hotel payments.
   */
  private async assertHotelPaymentAccess(booking: HotelBooking, user: JwtPayload): Promise<void> {
    if (user.role === 'super_admin') return;
    if (booking.customerId === user.sub) return;
    if (user.role === 'hotel_admin') {
      const hotel = await this.hotels.findOne({ where: { id: booking.hotelId } });
      if (hotel?.adminUserId === user.sub) return;
    }
    throw new ForbiddenException('This booking is not yours');
  }

  /** Confirm / dispute a hotel payment: hotel admin of that hotel, or super admin. */
  private async assertHotelOwnership(booking: HotelBooking, user: JwtPayload): Promise<void> {
    if (user.role === 'super_admin') return;
    if (user.role !== 'hotel_admin') {
      throw new ForbiddenException(`Role '${user.role}' cannot change this payment`);
    }
    const hotel = await this.hotels.findOne({ where: { id: booking.hotelId } });
    if (!hotel || hotel.adminUserId !== user.sub) {
      throw new ForbiddenException('This hotel is not yours');
    }
  }
}
