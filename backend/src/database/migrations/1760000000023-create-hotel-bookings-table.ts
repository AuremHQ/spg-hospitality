import { MigrationInterface, QueryRunner, Table } from 'typeorm';

export class CreateHotelBooking1760000000023 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('CREATE EXTENSION IF NOT EXISTS "uuid-ossp"');
    await queryRunner.createTable(
      new Table({
        name: 'hotel_bookings',
        columns: [
          {
            name: 'id',
            type: 'uuid',
            isPrimary: true,
            generationStrategy: 'uuid',
            default: 'uuid_generate_v4()',
            isNullable: false,
          },
          { name: 'customer_id', type: 'uuid', isNullable: false },
          { name: 'hotel_id', type: 'uuid', isNullable: false },
          { name: 'room_id', type: 'uuid', isNullable: false },
          { name: 'check_in', type: 'date', isNullable: false },
          { name: 'check_out', type: 'date', isNullable: false },
          { name: 'guests', type: 'integer', isNullable: false },
          { name: 'rooms', type: 'integer', isNullable: false },
          { name: 'total_price', type: 'integer', isNullable: false },
          {
            name: 'status',
            type: 'varchar',
            length: '40',
            isNullable: false,
            default: "'pending'",
          },
          { name: 'payment_route', type: 'varchar', length: '50', isNullable: true },
          { name: 'created_at', type: 'timestamptz', isNullable: false },
          { name: 'updated_at', type: 'timestamptz', isNullable: false },
        ],
        foreignKeys: [
          {
            columnNames: ['customer_id'],
            referencedTableName: 'users',
            referencedColumnNames: ['id'],
            onDelete: 'SET NULL',
          },
          {
            columnNames: ['hotel_id'],
            referencedTableName: 'hotels',
            referencedColumnNames: ['id'],
            onDelete: 'SET NULL',
          },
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
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.dropTable('hotel_bookings', true);
  }
}
