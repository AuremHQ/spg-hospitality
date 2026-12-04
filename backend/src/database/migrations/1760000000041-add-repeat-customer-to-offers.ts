import { MigrationInterface, QueryRunner, TableColumn } from 'typeorm';

/** Phase 6 Lane 2: repeat-customer flag on the existing Offers table. */
export class AddRepeatCustomerToOffers1760000000041 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.addColumn(
      'offers',
      new TableColumn({ name: 'repeat_customer', type: 'boolean', default: 'false' }),
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.dropColumn('offers', 'repeat_customer');
  }
}
