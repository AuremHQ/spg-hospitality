import { MigrationInterface, QueryRunner, Table } from 'typeorm';

export class CreateCall1760000000015 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('CREATE EXTENSION IF NOT EXISTS "uuid-ossp"');
    await queryRunner.createTable(
      new Table({
        name: 'calls',
        columns: [
          {
            name: 'id',
            type: 'uuid',
            isPrimary: true,
            generationStrategy: 'uuid',
            default: 'uuid_generate_v4()',
            isNullable: false,
          },
          { name: 'caller_phone_masked', type: 'varchar', length: '20', isNullable: true },
          { name: 'restaurant_id', type: 'uuid', isNullable: false },
          { name: 'booking_id', type: 'uuid', isNullable: true },
          { name: 'pooled_number_used', type: 'varchar', length: '15', isNullable: true },
          { name: 'start_time', type: 'timestamptz', isNullable: true },
          { name: 'duration_seconds', type: 'integer', isNullable: true },
          { name: 'recording_url', type: 'varchar', length: '512', isNullable: true },
          {
            name: 'outcome',
            type: 'varchar',
            length: '40',
            isNullable: false,
            default: "'connected'",
          },
          { name: 'created_at', type: 'timestamptz', isNullable: false },
        ],
        foreignKeys: [
          {
            columnNames: ['restaurant_id'],
            referencedTableName: 'restaurants',
            referencedColumnNames: ['id'],
            onDelete: 'SET NULL',
          },
          {
            columnNames: ['booking_id'],
            referencedTableName: 'bookings',
            referencedColumnNames: ['id'],
            onDelete: 'SET NULL',
          },
        ],
      }),
      true,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.dropTable('calls', true);
  }
}
