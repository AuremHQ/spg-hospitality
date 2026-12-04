import { MigrationInterface, QueryRunner, TableColumn } from 'typeorm';

/**
 * Phase 6 Lane 1 (drivers/guides):
 * - drivers: verification document references (govt ID, licence, vehicle
 *   papers — the files themselves live in storage, only the URLs are
 *   recorded here) + cancels_count (repeated cancels flag the profile
 *   for super-admin suspension, blueprint §7).
 * - guides: govt ID reference + cancels_count.
 * - driver_guide_bookings: who cancelled + why.
 */
export class AddDriverGuideVerificationAndCancelFields1760000000033 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.addColumn(
      'drivers',
      new TableColumn({ name: 'govt_id_url', type: 'varchar', length: '512', isNullable: true }),
    );
    await queryRunner.addColumn(
      'drivers',
      new TableColumn({
        name: 'licence_doc_url',
        type: 'varchar',
        length: '512',
        isNullable: true,
      }),
    );
    await queryRunner.addColumn(
      'drivers',
      new TableColumn({
        name: 'vehicle_papers_url',
        type: 'varchar',
        length: '512',
        isNullable: true,
      }),
    );
    await queryRunner.addColumn(
      'drivers',
      new TableColumn({ name: 'cancels_count', type: 'int', default: 0 }),
    );
    await queryRunner.addColumn(
      'guides',
      new TableColumn({ name: 'govt_id_url', type: 'varchar', length: '512', isNullable: true }),
    );
    await queryRunner.addColumn(
      'guides',
      new TableColumn({ name: 'cancels_count', type: 'int', default: 0 }),
    );
    await queryRunner.addColumn(
      'driver_guide_bookings',
      new TableColumn({ name: 'cancelled_by', type: 'varchar', length: '20', isNullable: true }),
    );
    await queryRunner.addColumn(
      'driver_guide_bookings',
      new TableColumn({ name: 'cancel_reason', type: 'varchar', length: '500', isNullable: true }),
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.dropColumn('driver_guide_bookings', 'cancel_reason');
    await queryRunner.dropColumn('driver_guide_bookings', 'cancelled_by');
    await queryRunner.dropColumn('guides', 'cancels_count');
    await queryRunner.dropColumn('guides', 'govt_id_url');
    await queryRunner.dropColumn('drivers', 'cancels_count');
    await queryRunner.dropColumn('drivers', 'vehicle_papers_url');
    await queryRunner.dropColumn('drivers', 'licence_doc_url');
    await queryRunner.dropColumn('drivers', 'govt_id_url');
  }
}
