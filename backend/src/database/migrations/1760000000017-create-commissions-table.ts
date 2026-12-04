import { MigrationInterface, QueryRunner, Table } from 'typeorm';

export class CreateCommission1760000000017 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('CREATE EXTENSION IF NOT EXISTS "uuid-ossp"');
    await queryRunner.createTable(
      new Table({
        name: 'commissions',
        columns: [
          {
            name: 'id',
            type: 'uuid',
            isPrimary: true,
            generationStrategy: 'uuid',
            default: 'uuid_generate_v4()',
            isNullable: false,
          },
          { name: 'trip_id', type: 'uuid', isNullable: false },
          { name: 'driver_id', type: 'uuid', isNullable: true },
          { name: 'guide_id', type: 'uuid', isNullable: true },
          { name: 'fee', type: 'integer', isNullable: false },
          { name: 'commission_rate', type: 'decimal', precision: 5, scale: 2, isNullable: false },
          { name: 'commission_due', type: 'integer', isNullable: false },
          { name: 'status', type: 'varchar', length: '40', isNullable: false, default: "'due'" },
          { name: 'created_at', type: 'timestamptz', isNullable: false },
          { name: 'updated_at', type: 'timestamptz', isNullable: false },
        ],
        foreignKeys: [
          {
            columnNames: ['trip_id'],
            referencedTableName: 'driver_guide_bookings',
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
    await queryRunner.dropTable('commissions', true);
  }
}
