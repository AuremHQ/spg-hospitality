import { MigrationInterface, QueryRunner, Table, TableIndex } from 'typeorm';

export class CreateRoomAvailability1760000000022 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('CREATE EXTENSION IF NOT EXISTS "uuid-ossp"');
    await queryRunner.createTable(
      new Table({
        name: 'room_availability',
        columns: [
          {
            name: 'id',
            type: 'uuid',
            isPrimary: true,
            generationStrategy: 'uuid',
            default: 'uuid_generate_v4()',
            isNullable: false,
          },
          { name: 'room_id', type: 'uuid', isNullable: false },
          { name: 'date', type: 'date', isNullable: false },
          { name: 'rooms_free', type: 'integer', isNullable: false },
          { name: 'price_for_date', type: 'integer', isNullable: true },
        ],
        foreignKeys: [
          {
            columnNames: ['room_id'],
            referencedTableName: 'rooms',
            referencedColumnNames: ['id'],
            onDelete: 'SET NULL',
          },
        ],
      }),
      true,
    );
    await queryRunner.createIndex(
      'room_availability',
      new TableIndex({
        name: 'uq_room_availability_room_date',
        columnNames: ['room_id', 'date'],
        isUnique: true,
      }),
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.dropTable('room_availability', true);
  }
}
