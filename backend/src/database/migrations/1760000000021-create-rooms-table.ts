import { MigrationInterface, QueryRunner, Table } from 'typeorm';

export class CreateRoom1760000000021 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('CREATE EXTENSION IF NOT EXISTS "uuid-ossp"');
    await queryRunner.createTable(
      new Table({
        name: 'rooms',
        columns: [
          {
            name: 'id',
            type: 'uuid',
            isPrimary: true,
            generationStrategy: 'uuid',
            default: 'uuid_generate_v4()',
            isNullable: false,
          },
          { name: 'hotel_id', type: 'uuid', isNullable: false },
          { name: 'room_type', type: 'varchar', length: '120', isNullable: false },
          { name: 'size_sqft', type: 'integer', isNullable: true },
          { name: 'bed_type', type: 'varchar', length: '80', isNullable: true },
          { name: 'max_guests', type: 'integer', isNullable: false },
          { name: 'price_per_night', type: 'integer', isNullable: false },
          { name: 'photos', type: 'jsonb', isNullable: false, default: "'[]'" },
          { name: 'created_at', type: 'timestamptz', isNullable: false },
          { name: 'updated_at', type: 'timestamptz', isNullable: false },
        ],
        foreignKeys: [
          {
            columnNames: ['hotel_id'],
            referencedTableName: 'hotels',
            referencedColumnNames: ['id'],
            onDelete: 'SET NULL',
          },
        ],
      }),
      true,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.dropTable('rooms', true);
  }
}
