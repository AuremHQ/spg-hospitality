import { BadRequestException, ForbiddenException, Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { parsePagination } from '../../common/utils/pagination.util';
import { resolveRestaurantId } from '../../common/helpers/resolve-restaurant';
import { Payment } from '../../database/entities/payment.entity';
import { Restaurant } from '../../database/entities/restaurant.entity';
import type { JwtPayload } from '../auth/jwt.strategy';
import {
  paginateItems,
  parseDateParam,
  round2,
  utcDateString,
} from '../offers/helpers/lane2-helpers';

export interface ReportsQuery {
  restaurantId?: string;
  from?: string;
  to?: string;
  page?: string;
  limit?: string;
}

interface ScopedPayments {
  restaurantId: string | null;
  from: string | undefined;
  to: string | undefined;
  payments: Payment[];
}

/**
 * Tabular reports — blueprint §14 item 11 / §10. Read-only, paginated,
 * JSON only (no CSV/PDF generation — the admin copies the JSON).
 * All amounts are INR; every payment method in the data is UPI, and
 * the method split reports what is actually there rather than
 * assuming it.
 */
@Injectable()
export class ReportsService {
  constructor(
    @InjectRepository(Payment) private readonly payments: Repository<Payment>,
    @InjectRepository(Restaurant) private readonly restaurants: Repository<Restaurant>,
  ) {}

  private async scopedPayments(query: ReportsQuery, user: JwtPayload): Promise<ScopedPayments> {
    const from = parseDateParam(query.from, 'from');
    const to = parseDateParam(query.to, 'to');
    if (from && to && to < from) throw new BadRequestException('to must be on or after from');
    let restaurantId: string | null = null;
    if (query.restaurantId) {
      restaurantId = await resolveRestaurantId(this.restaurants, query.restaurantId, user);
    } else if (user.role !== 'super_admin') {
      throw new ForbiddenException('Pass restaurantId (or "me") to scope this report');
    }
    let payments = await this.payments.find();
    if (restaurantId) payments = payments.filter((p) => p.restaurantId === restaurantId);
    payments = payments.filter((p) => {
      const d = utcDateString(p.recordedAt);
      return (!from || d >= from) && (!to || d <= to);
    });
    return { restaurantId, from, to, payments };
  }

  /** Payments per restaurant per day. */
  async paymentsPerDay(query: ReportsQuery, user: JwtPayload): Promise<{
    items: Array<{ date: string; restaurantId: string | null; count: number; totalAmount: number; confirmedAmount: number; disputedCount: number }>;
    meta: { total: number; page: number; limit: number };
  }> {
    const { payments } = await this.scopedPayments(query, user);
    const { page, limit } = parsePagination({ page: query.page, limit: query.limit });
    const groups = new Map<string, { date: string; restaurantId: string | null; count: number; totalAmount: number; confirmedAmount: number; disputedCount: number }>();
    for (const p of payments) {
      const date = utcDateString(p.recordedAt);
      const key = date + '|' + (p.restaurantId ?? '');
      let row = groups.get(key);
      if (!row) {
        row = { date, restaurantId: p.restaurantId ?? null, count: 0, totalAmount: 0, confirmedAmount: 0, disputedCount: 0 };
        groups.set(key, row);
      }
      row.count += 1;
      row.totalAmount = round2(row.totalAmount + p.amount);
      if (p.status === 'confirmed') row.confirmedAmount = round2(row.confirmedAmount + p.amount);
      if (p.status === 'disputed') row.disputedCount += 1;
    }
    const rows = [...groups.values()].sort((a, b) =>
      a.date === b.date
        ? String(a.restaurantId ?? '').localeCompare(String(b.restaurantId ?? ''))
        : a.date.localeCompare(b.date),
    );
    return paginateItems(rows, page, limit);
  }

  /** Average bill per restaurant (confirmed payments only). */
  async averageBill(query: ReportsQuery, user: JwtPayload): Promise<{
    items: Array<{ restaurantId: string | null; payments: number; totalAmount: number; averageBill: number }>;
    meta: { total: number; page: number; limit: number };
  }> {
    const { payments } = await this.scopedPayments(query, user);
    const { page, limit } = parsePagination({ page: query.page, limit: query.limit });
    const groups = new Map<string, { restaurantId: string | null; payments: number; totalAmount: number }>();
    for (const p of payments.filter((x) => x.status === 'confirmed')) {
      const key = p.restaurantId ?? '';
      let row = groups.get(key);
      if (!row) {
        row = { restaurantId: p.restaurantId ?? null, payments: 0, totalAmount: 0 };
        groups.set(key, row);
      }
      row.payments += 1;
      row.totalAmount = round2(row.totalAmount + p.amount);
    }
    const rows = [...groups.values()]
      .map((r) => ({ ...r, averageBill: r.payments === 0 ? 0 : round2(r.totalAmount / r.payments) }))
      .sort((a, b) => String(a.restaurantId ?? '').localeCompare(String(b.restaurantId ?? '')));
    return paginateItems(rows, page, limit);
  }

  /** Payment-method split (count + amount per method). */
  async paymentMethods(query: ReportsQuery, user: JwtPayload): Promise<Array<{ method: string; count: number; totalAmount: number }>> {
    const { payments } = await this.scopedPayments(query, user);
    const groups = new Map<string, { method: string; count: number; totalAmount: number }>();
    for (const p of payments) {
      let row = groups.get(p.method);
      if (!row) {
        row = { method: p.method, count: 0, totalAmount: 0 };
        groups.set(p.method, row);
      }
      row.count += 1;
      row.totalAmount = round2(row.totalAmount + p.amount);
    }
    return [...groups.values()].sort((a, b) => b.totalAmount - a.totalAmount);
  }

  /** Disputed payments list, newest first. */
  async disputedPayments(query: ReportsQuery, user: JwtPayload): Promise<{
    items: Payment[];
    meta: { total: number; page: number; limit: number };
  }> {
    const { payments } = await this.scopedPayments(query, user);
    const { page, limit } = parsePagination({ page: query.page, limit: query.limit });
    const rows = payments
      .filter((p) => p.status === 'disputed')
      .sort((a, b) => new Date(b.recordedAt).getTime() - new Date(a.recordedAt).getTime());
    return paginateItems(rows, page, limit);
  }
}
