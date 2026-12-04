import { Column, Entity, PrimaryColumn, UpdateDateColumn } from 'typeorm';

/**
 * notification_template_overrides — super-admin edits to a
 * notification template's text (blueprint §10). The base text stays
 * in code (notifications.templates.ts); the effective text is
 * override ?? base, so deleting the row restores the base text.
 */
@Entity({ name: 'notification_template_overrides' })
export class NotificationTemplateOverride {
  @PrimaryColumn({ length: 80, name: 'key' })
  key: string;

  @Column({ type: 'text', name: 'text' })
  text: string;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}
