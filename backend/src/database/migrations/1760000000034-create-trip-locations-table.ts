import { MigrationInterface, QueryRunner, Table, TableIndex } from 'typeorm';

/**
 * Phase 6 Lane 1: live-location points for a trip (blueprint §7).
 * Stored minimally — trip, lat, lng, when — and only while a trip is
 * live. No tracking-history export exists.
 */
export class CreateTripLocationsTable1760000000034 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.createTable(
      new Table({
        name: 'trip_locations',
        columns: [
          { name: 'id', type: 'uuid', isPrimary: true, default: 'gen_random_uuid()' },
          { name: 'trip_id', type: 'uuid', isNullable: false },
          { name: 'lat', type: 'decimal', precision: 10, scale: 7, isNullable: false },
          { name: 'lng', type: 'decimal', precision: 10, scale: 7, isNullable: false },
          {
            name: 'recorded_at',
            type: 'timestamptz',
            default: 'now()',
            isNullable: false,
          },
        ],
      }),
      true,
    );
    await queryRunner.createIndex(
      'trip_locations',
      new TableIndex({ name: 'idx_trip_locations_trip', columnNames: ['trip_id', 'recorded_at'] }),
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.dropIndex('trip_locations', 'idx_trip_locations_trip');
    await queryRunner.dropTable('trip_locations');
  }
}
