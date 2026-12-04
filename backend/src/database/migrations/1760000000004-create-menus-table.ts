import { MigrationInterface, QueryRunner, Table } from 'typeorm';

export class CreateMenu1760000000004 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('CREATE EXTENSION IF NOT EXISTS "uuid-ossp"');
    await queryRunner.createTable(
      new Table({
        name: 'menus',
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
          { name: 'type', type: 'varchar', length: '40', isNullable: false },
          { name: 'category', type: 'varchar', length: '40', isNullable: false },
          { name: 'name', type: 'varchar', length: '200', isNullable: false },
          { name: 'description', type: 'text', isNullable: true },
          { name: 'price', type: 'integer', isNullable: true },
          { name: 'veg', type: 'boolean', isNullable: true },
          { name: 'available', type: 'boolean', isNullable: false, default: 'true' },
          { name: 'timings', type: 'varchar', length: '100', isNullable: true },
          { name: 'photo_url', type: 'varchar', length: '512', isNullable: true },
          { name: 'created_at', type: 'timestamptz', isNullable: false },
          { name: 'updated_at', type: 'timestamptz', isNullable: false },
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
    await queryRunner.dropTable('menus', true);
  }
}
