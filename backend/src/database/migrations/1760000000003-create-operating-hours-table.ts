import { MigrationInterface, QueryRunner, Table } from 'typeorm';

export class CreateOperatingHours1760000000003 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('CREATE EXTENSION IF NOT EXISTS "uuid-ossp"');
    await queryRunner.createTable(
      new Table({
        name: 'operating_hours',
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
          { name: 'day_of_week', type: 'integer', isNullable: false },
          { name: 'open_time', type: 'time', isNullable: true },
          { name: 'close_time', type: 'time', isNullable: true },
          { name: 'is_closed', type: 'boolean', isNullable: false, default: 'false' },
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
    await queryRunner.dropTable('operating_hours', true);
  }
}
