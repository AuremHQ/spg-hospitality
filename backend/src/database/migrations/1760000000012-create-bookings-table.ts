import { MigrationInterface, QueryRunner, Table, TableIndex } from 'typeorm';

export class CreateBooking1760000000012 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('CREATE EXTENSION IF NOT EXISTS "uuid-ossp"');
    await queryRunner.createTable(
      new Table({
        name: 'bookings',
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
          { name: 'restaurant_id', type: 'uuid', isNullable: false },
          { name: 'table_id', type: 'uuid', isNullable: true },
          { name: 'date', type: 'date', isNullable: false },
          { name: 'time_slot', type: 'varchar', length: '20', isNullable: false },
          { name: 'party_size', type: 'integer', isNullable: false },
          { name: 'area_preference', type: 'varchar', length: '50', isNullable: true },
          { name: 'special_requests', type: 'text', isNullable: true },
          {
            name: 'status',
            type: 'varchar',
            length: '40',
            isNullable: false,
            default: "'pending'",
          },
          { name: 'source', type: 'varchar', length: '40', isNullable: false, default: "'app'" },
          {
            name: 'booking_channel',
            type: 'varchar',
            length: '40',
            isNullable: false,
            default: "'direct'",
          },
          {
            name: 'booking_type',
            type: 'varchar',
            length: '40',
            isNullable: false,
            default: "'FIT'",
          },
          { name: 'group_contact_person', type: 'varchar', length: '120', isNullable: true },
          { name: 'group_size', type: 'integer', isNullable: true },
          { name: 'group_rate', type: 'integer', isNullable: true },
          { name: 'deposit_amount', type: 'integer', isNullable: true },
          { name: 'deposit_status', type: 'varchar', length: '40', isNullable: true },
          { name: 'approval_needed', type: 'boolean', isNullable: false, default: 'false' },
          { name: 'driver_id', type: 'uuid', isNullable: true },
          { name: 'guide_id', type: 'uuid', isNullable: true },
          { name: 'company_id', type: 'uuid', isNullable: true },
          { name: 'guest_name', type: 'varchar', length: '120', isNullable: true },
          { name: 'guest_phone', type: 'varchar', length: '15', isNullable: true },
          { name: 'booked_price', type: 'integer', isNullable: true },
          { name: 'call_id', type: 'uuid', isNullable: true },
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
            columnNames: ['restaurant_id'],
            referencedTableName: 'restaurants',
            referencedColumnNames: ['id'],
            onDelete: 'SET NULL',
          },
          {
            columnNames: ['table_id'],
            referencedTableName: 'tables',
            referencedColumnNames: ['id'],
            onDelete: 'SET NULL',
          },
          {
            columnNames: ['driver_id'],
            referencedTableName: 'drivers',
            referencedColumnNames: ['id'],
            onDelete: 'SET NULL',
          },
          {
            columnNames: ['guide_id'],
            referencedTableName: 'guides',
            referencedColumnNames: ['id'],
            onDelete: 'SET NULL',
          },
          {
            columnNames: ['company_id'],
            referencedTableName: 'companies',
            referencedColumnNames: ['id'],
            onDelete: 'SET NULL',
          },
        ],
      }),
      true,
    );
    await queryRunner.createIndex(
      'bookings',
      new TableIndex({
        name: 'idx_bookings_no_double_book',
        columnNames: ['table_id', 'date', 'time_slot'],
        isUnique: true,
        where: "status IN ('pending','confirmed')",
      }),
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.dropTable('bookings', true);
  }
}
