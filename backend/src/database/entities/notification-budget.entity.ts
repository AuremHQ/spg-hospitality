import { Column, Entity, PrimaryColumn, UpdateDateColumn } from 'typeorm';

/**
 * notification_budgets — monthly spend cap (₹) per channel
 * (blueprint §10). No row = no cap. "Used this month" is computed
 * live from the notifications table, never stored.
 */
@Entity({ name: 'notification_budgets' })
export class NotificationBudget {
  @PrimaryColumn({ length: 20, name: 'channel' })
  channel: string;

  @Column({ name: 'monthly_cap_inr' })
  monthlyCapInr: number;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}
