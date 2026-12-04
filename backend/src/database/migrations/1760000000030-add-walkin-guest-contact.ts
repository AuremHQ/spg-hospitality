import { MigrationInterface, QueryRunner, TableColumn } from 'typeorm';

/**
 * Phase 4 (Lane 1): the waitlist join takes a guest name + phone at the
 * door so the restaurant can call the party — the walkins table had no
 * columns for them (customer_id is optional; walk-ins are anonymous).
 */
export class AddWalkinGuestContact1760000000030 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.addColumn(
      'walkins',
      new TableColumn({
        name: 'guest_name',
        type: 'varchar',
        length: '120',
        isNullable: true,
      }),
    );
    await queryRunner.addColumn(
      'walkins',
      new TableColumn({
        name: 'guest_phone',
        type: 'varchar',
        length: '15',
        isNullable: true,
      }),
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.dropColumn('walkins', 'guest_phone');
    await queryRunner.dropColumn('walkins', 'guest_name');
  }
}
