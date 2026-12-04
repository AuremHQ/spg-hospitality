import { MigrationInterface, QueryRunner, TableColumn } from 'typeorm';

/**
 * Phase 1: admin approval for menus (blueprint §10/§19). New/changed menus
 * start 'pending' until a super admin approves them; the seed import sets
 * the seeded menus to 'approved' explicitly.
 */
export class AddMenuStatus1760000000026 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.addColumn(
      'menus',
      new TableColumn({
        name: 'status',
        type: 'varchar',
        length: '40',
        isNullable: false,
        default: "'pending'",
      }),
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.dropColumn('menus', 'status');
  }
}
