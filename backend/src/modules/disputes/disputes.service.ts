import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Booking } from '../../database/entities/booking.entity';
import { HotelBooking } from '../../database/entities/hotel-booking.entity';
import { Payment } from '../../database/entities/payment.entity';
import { Restaurant } from '../../database/entities/restaurant.entity';
import type { JwtPayload } from '../auth/jwt.strategy';
import { requireSuperAdmin } from '../offers/helpers/lane2-helpers';
import { resolveRestaurantId } from '../../common/helpers/resolve-restaurant';
import type { ResolveDisputeDto } from './dto/dispute.dto';

export interface DisputeView {
  payment: Payment;
  /** Evidence only: UTR + screenshot + the payment record + the booking. */
  evidence: { utr: string | null; screenshotUrl: string | null };
  booking: Booking | HotelBooking | null;
  bookingKind: 'restaurant' | 'hotel' | null;
  resolution: { note: string | null; resolvedAt: Date | null; resolvedBy: string | null };
}

/**
 * Disputes view — blueprint §6/§10. The API shows evidence only; it
 * NEVER decides who is right. Resolving records the super admin's
 * note (resolution_note/resolved_at/resolved_by) and leaves the
 * payment status 'disputed' so the money trail never changes.
 */
@Injectable()
export class DisputesService {
  constructor(
    @InjectRepository(Payment) private readonly payments: Repository<Payment>,
    @InjectRepository(Booking) private readonly bookings: Repository<Booking>,
    @InjectRepository(HotelBooking) private readonly hotelBookings: Repository<HotelBooking>,
    @InjectRepository(Restaurant) private readonly restaurants: Repository<Restaurant>,
  ) {}

  private async toView(payment: Payment): Promise<DisputeView> {
    let booking: Booking | HotelBooking | null = null;
    let bookingKind: DisputeView['bookingKind'] = null;
    if (payment.bookingId) {
      booking = await this.bookings.findOne({ where: { id: payment.bookingId } });
      bookingKind = booking ? 'restaurant' : null;
    } else if (payment.hotelBookingId) {
      booking = await this.hotelBookings.findOne({ where: { id: payment.hotelBookingId } });
      bookingKind = booking ? 'hotel' : null;
    }
    return {
      payment,
      evidence: { utr: payment.utr ?? null, screenshotUrl: payment.screenshotUrl ?? null },
      booking,
      bookingKind,
      resolution: {
        note: payment.resolutionNote ?? null,
        resolvedAt: payment.resolvedAt ?? null,
        resolvedBy: payment.resolvedBy ?? null,
      },
    };
  }

  private async checkScope(payment: Payment, user: JwtPayload): Promise<void> {
    if (user.role === 'super_admin') return;
    if (user.role !== 'restaurant_admin') {
      throw new ForbiddenException('Only admins can view disputes');
    }
    if (!payment.restaurantId) {
      throw new ForbiddenException('This dispute is not for your restaurant');
    }
    const restaurant = await this.restaurants.findOne({ where: { id: payment.restaurantId } });
    if (!restaurant || restaurant.adminUserId !== user.sub) {
      throw new ForbiddenException('This dispute is not for your restaurant');
    }
  }

  /** Disputed payments — bare array (admin list wire rule). */
  async listDisputes(
    user: JwtPayload,
    filter: { restaurantId?: string; resolved?: string } = {},
  ): Promise<DisputeView[]> {
    let payments = await this.payments.find({ where: { status: 'disputed' } });
    if (filter.restaurantId) {
      // The admin panel passes the literal 'me' for a restaurant
      // admin's own restaurant (Phase 4 convention) — resolve it
      // before filtering, or the list comes back empty.
      const restaurantId = await resolveRestaurantId(this.restaurants, filter.restaurantId, user);
      payments = payments.filter((p) => p.restaurantId === restaurantId);
    }
    if (filter.resolved === 'true') payments = payments.filter((p) => Boolean(p.resolvedAt));
    if (filter.resolved === 'false') payments = payments.filter((p) => !p.resolvedAt);
    const views: DisputeView[] = [];
    for (const p of payments) {
      await this.checkScope(p, user);
      views.push(await this.toView(p));
    }
    return views;
  }

  async getDispute(id: string, user: JwtPayload): Promise<DisputeView> {
    const payment = await this.payments.findOne({ where: { id, status: 'disputed' } });
    if (!payment) throw new NotFoundException('Dispute ' + id + ' not found');
    await this.checkScope(payment, user);
    return this.toView(payment);
  }

  /** Record a resolution note — super admin only, evidence only. */
  async resolveDispute(id: string, dto: ResolveDisputeDto, user: JwtPayload): Promise<DisputeView> {
    requireSuperAdmin(user);
    const payment = await this.payments.findOne({ where: { id, status: 'disputed' } });
    if (!payment) throw new NotFoundException('Dispute ' + id + ' not found');
    payment.resolutionNote = dto.resolutionNote;
    payment.resolvedAt = new Date();
    payment.resolvedBy = user.sub;
    const saved = await this.payments.save(payment);
    return this.toView(saved);
  }
}
