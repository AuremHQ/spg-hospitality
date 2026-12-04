import { MigrationInterface, QueryRunner, TableColumn } from 'typeorm';

/**
 * Phase 6 Lane 2: dispute-resolution record on payments. Evidence only —
 * the API never decides who is right and never changes payment status.
 */
export class AddDisputeResolutionToPayments1760000000042 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.addColumn(
      'payments',
      new TableColumn({ name: 'resolution_note', type: 'text', isNullable: true }),
    );
    await queryRunner.addColumn(
      'payments',
      new TableColumn({ name: 'resolved_at', type: 'timestamptz', isNullable: true }),
    );
    await queryRunner.addColumn(
      'payments',
      new TableColumn({ name: 'resolved_by', type: 'uuid', isNullable: true }),
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.dropColumn('payments', 'resolved_by');
    await queryRunner.dropColumn('payments', 'resolved_at');
    await queryRunner.dropColumn('payments', 'resolution_note');
  }
}
