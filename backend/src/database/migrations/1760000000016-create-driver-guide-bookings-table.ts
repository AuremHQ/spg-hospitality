import { MigrationInterface, QueryRunner, Table } from 'typeorm';

export class CreateDriverGuideBooking1760000000016 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.createTable(
      new Table({
        name: 'driver_guide_bookings',
        columns: [
          {
            name: 'id',
            type: 'uuid',
            isPrimary: true,
            generationStrategy: 'uuid',
            default: 'gen_random_uuid()',
            isNullable: false,
          },
          { name: 'customer_id', type: 'uuid', isNullable: false },
          { name: 'driver_id', type: 'uuid', isNullable: true },
          { name: 'guide_id', type: 'uuid', isNullable: true },
          { name: 'type', type: 'varchar', length: '40', isNullable: false },
          { name: 'date', type: 'date', isNullable: false },
          { name: 'time_slot', type: 'varchar', length: '20', isNullable: true },
          { name: 'pickup_point', type: 'varchar', length: '255', isNullable: true },
          { name: 'drop_point', type: 'varchar', length: '255', isNullable: true },
          { name: 'area', type: 'varchar', length: '120', isNullable: true },
          { name: 'duration_minutes', type: 'integer', isNullable: true },
          { name: 'price', type: 'integer', isNullable: true },
          { name: 'commission_amount', type: 'integer', isNullable: true },
          {
            name: 'status',
            type: 'varchar',
            length: '40',
            isNullable: false,
            default: "'pending'",
          },
          { name: 'created_at', type: 'timestamptz', default: 'now()', isNullable: false },
          { name: 'updated_at', type: 'timestamptz', default: 'now()', isNullable: false },
        ],
        foreignKeys: [
          {
            columnNames: ['customer_id'],
            referencedTableName: 'users',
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
        ],
      }),
      true,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.dropTable('driver_guide_bookings', true);
  }
}
