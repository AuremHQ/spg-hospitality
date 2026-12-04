import { MigrationInterface, QueryRunner, Table } from 'typeorm';

export class CreateNotification1760000000024 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('CREATE EXTENSION IF NOT EXISTS "uuid-ossp"');
    await queryRunner.createTable(
      new Table({
        name: 'notifications',
        columns: [
          {
            name: 'id',
            type: 'uuid',
            isPrimary: true,
            generationStrategy: 'uuid',
            default: 'uuid_generate_v4()',
            isNullable: false,
          },
          { name: 'user_id', type: 'uuid', isNullable: false },
          { name: 'event_type', type: 'varchar', length: '80', isNullable: false },
          { name: 'channel', type: 'varchar', length: '40', isNullable: false },
          { name: 'template', type: 'varchar', length: '80', isNullable: true },
          { name: 'message', type: 'text', isNullable: false },
          { name: 'status', type: 'varchar', length: '40', isNullable: false, default: "'queued'" },
          { name: 'related_booking_id', type: 'uuid', isNullable: true },
          { name: 'related_payment_id', type: 'uuid', isNullable: true },
          { name: 'related_trip_id', type: 'uuid', isNullable: true },
          { name: 'sent_at', type: 'timestamptz', isNullable: true },
          { name: 'delivered_at', type: 'timestamptz', isNullable: true },
          { name: 'created_at', type: 'timestamptz', isNullable: false },
        ],
        foreignKeys: [
          {
            columnNames: ['user_id'],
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
    await queryRunner.dropTable('notifications', true);
  }
}
