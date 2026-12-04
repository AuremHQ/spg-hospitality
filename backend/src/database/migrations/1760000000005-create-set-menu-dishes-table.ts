import { MigrationInterface, QueryRunner, Table } from 'typeorm';

export class CreateSetMenuDish1760000000005 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('CREATE EXTENSION IF NOT EXISTS "uuid-ossp"');
    await queryRunner.createTable(
      new Table({
        name: 'set_menu_dishes',
        columns: [
          {
            name: 'id',
            type: 'uuid',
            isPrimary: true,
            generationStrategy: 'uuid',
            default: 'uuid_generate_v4()',
            isNullable: false,
          },
          { name: 'set_menu_id', type: 'uuid', isNullable: false },
          { name: 'dish_name', type: 'varchar', length: '200', isNullable: false },
          { name: 'description', type: 'text', isNullable: true },
          { name: 'dish_order', type: 'integer', isNullable: false, default: '0' },
        ],
        foreignKeys: [
          {
            columnNames: ['set_menu_id'],
            referencedTableName: 'menus',
            referencedColumnNames: ['id'],
            onDelete: 'SET NULL',
          },
        ],
      }),
      true,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.dropTable('set_menu_dishes', true);
  }
}
