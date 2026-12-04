import { MigrationInterface, QueryRunner, Table } from 'typeorm';

export class CreateRestaurantTable1760000000006 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('CREATE EXTENSION IF NOT EXISTS "uuid-ossp"');
    await queryRunner.createTable(
      new Table({
        name: 'tables',
        columns: [
          {
            name: 'id',
            type: 'uuid',
            isPrimary: true,
            generationStrategy: 'uuid',
            default: 'uuid_generate_v4()',
            isNullable: false,
          },
          { name: 'restaurant_id', type: 'uuid', isNullable: false },
          { name: 'area', type: 'varchar', length: '40', isNullable: false },
          { name: 'seats', type: 'integer', isNullable: false },
          { name: 'status', type: 'varchar', length: '40', isNullable: false, default: "'free'" },
          { name: 'walkin_hold', type: 'boolean', isNullable: false, default: 'false' },
        ],
        foreignKeys: [
          {
            columnNames: ['restaurant_id'],
            referencedTableName: 'restaurants',
            referencedColumnNames: ['id'],
            onDelete: 'SET NULL',
          },
        ],
      }),
      true,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.dropTable('tables', true);
  }
}
