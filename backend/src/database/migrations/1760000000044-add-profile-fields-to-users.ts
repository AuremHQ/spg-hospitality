import { MigrationInterface, QueryRunner, TableColumn } from 'typeorm';

/**
 * Item 2 (Dec 5, 2026): per-role profile fields on users (blueprint §4,
 * §11). Onboarding collects these on the role card and PATCH /users/me
 * stores them: Guide languages + area, Driver vehicle registration +
 * category, Company name + manager/contact name + phone + country of
 * origin. All nullable — a Guest leaves them empty and existing rows
 * are unaffected.
 */
export class AddProfileFieldsToUsers1760000000044 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.addColumn(
      'users',
      new TableColumn({
        name: 'languages',
        type: 'jsonb',
        isNullable: false,
        default: "'[]'",
      }),
    );
    await queryRunner.addColumn(
      'users',
      new TableColumn({
        name: 'area',
        type: 'varchar',
        length: '120',
        isNullable: true,
      }),
    );
    await queryRunner.addColumn(
      'users',
      new TableColumn({
        name: 'vehicle_reg',
        type: 'varchar',
        length: '20',
        isNullable: true,
      }),
    );
    await queryRunner.addColumn(
      'users',
      new TableColumn({
        name: 'vehicle_category',
        type: 'varchar',
        length: '40',
        isNullable: true,
      }),
    );
    await queryRunner.addColumn(
      'users',
      new TableColumn({
        name: 'company_name',
        type: 'varchar',
        length: '160',
        isNullable: true,
      }),
    );
    await queryRunner.addColumn(
      'users',
      new TableColumn({
        name: 'manager_name',
        type: 'varchar',
        length: '120',
        isNullable: true,
      }),
    );
    await queryRunner.addColumn(
      'users',
      new TableColumn({
        name: 'contact_phone',
        type: 'varchar',
        length: '15',
        isNullable: true,
      }),
    );
    await queryRunner.addColumn(
      'users',
      new TableColumn({
        name: 'country',
        type: 'varchar',
        length: '80',
        isNullable: true,
      }),
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.dropColumn('users', 'country');
    await queryRunner.dropColumn('users', 'contact_phone');
    await queryRunner.dropColumn('users', 'manager_name');
    await queryRunner.dropColumn('users', 'company_name');
    await queryRunner.dropColumn('users', 'vehicle_category');
    await queryRunner.dropColumn('users', 'vehicle_reg');
    await queryRunner.dropColumn('users', 'area');
    await queryRunner.dropColumn('users', 'languages');
  }
}
