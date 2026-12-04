import { MigrationInterface, QueryRunner, Table } from 'typeorm';

/**
 * Phase 6 merge fix (coordinator, Dec 4 2026) — notification
 * templates + budgets admin (blueprint §10, §14 item 11). The admin
 * panel (Lane 4) was built against these endpoints, but no Phase 6
 * lane owned the backend for them: templates were code constants and
 * no budget existed at all.
 *
 * - notification_template_overrides: super-admin edits to a template's
 *   text (the base text stays in code — notifications.templates.ts).
 *   The effective text is override ?? base.
 * - notification_budgets: monthly spend cap (₹) per channel. "Used"
 *   is computed live from the notifications table, never stored.
 */
export class NotificationAdmin1760000000043 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.createTable(
      new Table({
        name: 'notification_template_overrides',
        columns: [
          { name: 'key', type: 'varchar', length: '80', isPrimary: true },
          { name: 'text', type: 'text', isNullable: false },
          {
            name: 'updated_at',
            type: 'timestamp',
            default: 'now()',
          },
        ],
      }),
    );
    await queryRunner.createTable(
      new Table({
        name: 'notification_budgets',
        columns: [
          { name: 'channel', type: 'varchar', length: '20', isPrimary: true },
          { name: 'monthly_cap_inr', type: 'int', isNullable: false },
          {
            name: 'updated_at',
            type: 'timestamp',
            default: 'now()',
          },
        ],
      }),
    );
    // Budgets start unset — the table is empty until a super admin sets
    // a cap. No seed rows.
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.dropTable('notification_budgets');
    await queryRunner.dropTable('notification_template_overrides');
  }
}
