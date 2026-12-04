import { MigrationInterface, QueryRunner, Table } from 'typeorm';

export class CreatePayment1760000000014 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('CREATE EXTENSION IF NOT EXISTS "uuid-ossp"');
    await queryRunner.createTable(
      new Table({
        name: 'payments',
        columns: [
          {
            name: 'id',
            type: 'uuid',
            isPrimary: true,
            generationStrategy: 'uuid',
            default: 'uuid_generate_v4()',
            isNullable: false,
          },
          { name: 'booking_id', type: 'uuid', isNullable: false },
          { name: 'restaurant_id', type: 'uuid', isNullable: false },
          { name: 'customer_id', type: 'uuid', isNullable: false },
          { name: 'amount', type: 'integer', isNullable: false },
          { name: 'gross_amount', type: 'integer', isNullable: true },
          { name: 'method', type: 'varchar', length: '40', isNullable: false, default: "'UPI'" },
          { name: 'utr', type: 'varchar', length: '12', isNullable: true },
          { name: 'screenshot_url', type: 'varchar', length: '512', isNullable: true },
          {
            name: 'status',
            type: 'varchar',
            length: '40',
            isNullable: false,
            default: "'pending'",
          },
          {
            name: 'settlement_status',
            type: 'varchar',
            length: '40',
            isNullable: false,
            default: "'PENDING'",
          },
          { name: 'recorded_at', type: 'timestamptz', isNullable: false },
          { name: 'confirmed_at', type: 'timestamptz', isNullable: true },
        ],
        foreignKeys: [
          {
            columnNames: ['booking_id'],
            referencedTableName: 'bookings',
            referencedColumnNames: ['id'],
            onDelete: 'SET NULL',
          },
          {
            columnNames: ['restaurant_id'],
            referencedTableName: 'restaurants',
            referencedColumnNames: ['id'],
            onDelete: 'SET NULL',
          },
          {
            columnNames: ['customer_id'],
            referencedTableName: 'users',
            referencedColumnNames: ['id'],
            onDelete: 'SET NULL',
          },
        ],
      }),
      true,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.dropTable('payments', true);
  }
}
