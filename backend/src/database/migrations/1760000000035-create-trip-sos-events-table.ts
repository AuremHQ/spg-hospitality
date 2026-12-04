import { MigrationInterface, QueryRunner, Table, TableIndex } from 'typeorm';

/**
 * Phase 6 Lane 1: in-trip SOS events (blueprint §7). The row is the
 * durable record; alerting goes through the notification bus.
 */
export class CreateTripSosEventsTable1760000000035 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.createTable(
      new Table({
        name: 'trip_sos_events',
        columns: [
          { name: 'id', type: 'uuid', isPrimary: true, default: 'gen_random_uuid()' },
          { name: 'trip_id', type: 'uuid', isNullable: false },
          { name: 'raised_by', type: 'uuid', isNullable: false },
          { name: 'lat', type: 'decimal', precision: 10, scale: 7, isNullable: true },
          { name: 'lng', type: 'decimal', precision: 10, scale: 7, isNullable: true },
          {
            name: 'status',
            type: 'varchar',
            length: '20',
            default: "'raised'",
            isNullable: false,
          },
          {
            name: 'created_at',
            type: 'timestamptz',
            default: 'now()',
            isNullable: false,
          },
          { name: 'resolved_at', type: 'timestamptz', isNullable: true },
        ],
      }),
      true,
    );
    await queryRunner.createIndex(
      'trip_sos_events',
      new TableIndex({ name: 'idx_trip_sos_events_trip', columnNames: ['trip_id'] }),
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.dropIndex('trip_sos_events', 'idx_trip_sos_events_trip');
    await queryRunner.dropTable('trip_sos_events');
  }
}
