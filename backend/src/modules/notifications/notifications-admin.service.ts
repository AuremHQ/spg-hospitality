import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Between, In, Repository } from 'typeorm';
import { Notification } from '../../database/entities/notification.entity';
import { NotificationBudget } from '../../database/entities/notification-budget.entity';
import { NotificationTemplateOverride } from '../../database/entities/notification-template-override.entity';
import { TEMPLATES } from './notifications.templates';

export interface TemplateView {
  key: string;
  /** Effective text: the super-admin override when one exists, else the base text in code. */
  text: string;
  updatedAt: string | null;
}

export interface BudgetsView {
  whatsappMonthly: number | null;
  smsMonthly: number | null;
  pushMonthly: number | null;
  emailMonthly: number | null;
  whatsappUsed: number;
  smsUsed: number;
  pushUsed: number;
  emailUsed: number;
}

export type BudgetChannel = 'push' | 'whatsapp' | 'sms' | 'email';

const BUDGET_CHANNELS: BudgetChannel[] = ['push', 'whatsapp', 'sms', 'email'];

/**
 * Notification templates + budgets admin — blueprint §10.
 *
 * Templates live in code (notifications.templates.ts); a super admin
 * edits the TEXT only, stored as an override row — deleting the row
 * restores the base text. Every sent message renders through
 * effectiveText, so an edited template takes effect at once.
 *
 * Budgets are monthly spend caps (₹) per channel. "Used" is counted
 * live from the notifications table (sent/delivered/read this month),
 * never stored.
 */
@Injectable()
export class NotificationsAdminService {
  constructor(
    @InjectRepository(NotificationTemplateOverride)
    private readonly overrides: Repository<NotificationTemplateOverride>,
    @InjectRepository(NotificationBudget)
    private readonly budgets: Repository<NotificationBudget>,
    @InjectRepository(Notification)
    private readonly notifications: Repository<Notification>,
  ) {}

  // ---- Templates ----

  async listTemplates(): Promise<TemplateView[]> {
    const rows = await this.overrides.find();
    const byKey = new Map(rows.map((r) => [r.key, r]));
    return Object.keys(TEMPLATES).map((key) => {
      const override = byKey.get(key);
      return {
        key,
        text: override?.text ?? TEMPLATES[key].text,
        updatedAt: override?.updatedAt ? override.updatedAt.toISOString() : null,
      };
    });
  }

  async updateTemplate(key: string, text: string): Promise<TemplateView> {
    if (!TEMPLATES[key]) throw new NotFoundException(`Unknown notification template: ${key}`);
    let row = await this.overrides.findOne({ where: { key } });
    if (!row) row = this.overrides.create({ key, text });
    else row.text = text;
    const saved = await this.overrides.save(row);
    return {
      key,
      text: saved.text,
      updatedAt: saved.updatedAt ? saved.updatedAt.toISOString() : null,
    };
  }

  /**
   * The text a sent message renders from: the override when one
   * exists, else the base template. Unknown keys still throw (a
   * typo'd template name is a bug, not a silent empty message).
   */
  async effectiveText(key: string, vars: Record<string, string | number>): Promise<string> {
    if (!TEMPLATES[key]) throw new Error(`Unknown notification template: ${key}`);
    const override = await this.overrides.findOne({ where: { key } });
    const text = override?.text ?? TEMPLATES[key].text;
    return text.replace(/\{(\w+)\}/g, (_match, name: string) =>
      name in vars ? String(vars[name]) : `{${name}}`,
    );
  }

  // ---- Budgets ----

  async getBudgets(now: Date = new Date()): Promise<BudgetsView> {
    const rows = await this.budgets.find();
    const cap = new Map(rows.map((r) => [r.channel, r.monthlyCapInr]));
    const used = await this.usedThisMonth(now);
    return {
      whatsappMonthly: cap.get('whatsapp') ?? null,
      smsMonthly: cap.get('sms') ?? null,
      pushMonthly: cap.get('push') ?? null,
      emailMonthly: cap.get('email') ?? null,
      whatsappUsed: used.whatsapp,
      smsUsed: used.sms,
      pushUsed: used.push,
      emailUsed: used.email,
    };
  }

  async updateBudgets(input: {
    whatsappMonthly?: number;
    smsMonthly?: number;
    pushMonthly?: number;
    emailMonthly?: number;
  }): Promise<BudgetsView> {
    const byChannel: Partial<Record<BudgetChannel, number>> = {
      whatsapp: input.whatsappMonthly,
      sms: input.smsMonthly,
      push: input.pushMonthly,
      email: input.emailMonthly,
    };
    for (const channel of BUDGET_CHANNELS) {
      const cap = byChannel[channel];
      if (cap === undefined) continue;
      let row = await this.budgets.findOne({ where: { channel } });
      if (!row) row = this.budgets.create({ channel, monthlyCapInr: cap });
      else row.monthlyCapInr = cap;
      await this.budgets.save(row);
    }
    return this.getBudgets();
  }

  /** Messages actually sent this calendar month (UTC), per channel. */
  private async usedThisMonth(now: Date): Promise<Record<BudgetChannel, number>> {
    const start = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
    const rows = await this.notifications.find({
      where: {
        status: In(['sent', 'delivered', 'read']),
        createdAt: Between(start, now),
      },
      select: ['channel'],
    });
    const used: Record<BudgetChannel, number> = { push: 0, whatsapp: 0, sms: 0, email: 0 };
    for (const row of rows) {
      if (row.channel in used) used[row.channel as BudgetChannel] += 1;
    }
    return used;
  }
}
