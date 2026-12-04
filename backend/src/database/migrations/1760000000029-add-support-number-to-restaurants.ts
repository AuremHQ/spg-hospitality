import { MigrationInterface, QueryRunner, TableColumn } from 'typeorm';

/**
 * Phase 3 (Lane 3 alignment): the support number needs a home on the
 * restaurant itself. Phase 2 has only `pooled_number` (the booking number);
 * booking and support calls use SEPARATE numbers (blueprint §5), so the
 * support number lives in its own column. The pooled_numbers table still
 * holds both numbers as the assignment record.
 */
export class AddSupportNumber1760000000029 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.addColumn(
      'restaurants',
      new TableColumn({
        name: 'support_number',
        type: 'varchar',
        length: '15',
        isNullable: true,
      }),
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.dropColumn('restaurants', 'support_number');
  }
}
