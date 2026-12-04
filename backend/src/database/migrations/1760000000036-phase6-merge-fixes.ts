import { MigrationInterface, QueryRunner, TableColumn } from 'typeorm';

/**
 * Phase 6 merge fixes (coordinator, Dec 4 2026) — columns the lanes
 * assumed but never created, found by field-by-field wire checks:
 *
 * - drivers: `rate` (the driver sets their own fee, blueprint §7 —
 *   guides already had it) and `verification_note` (the reason a
 *   super admin rejects a profile, shown in the verification queue).
 * - guides: `verification_note` (same).
 * - driver_guide_bookings: `guest_name` / `guest_phone` (book-for-guest,
 *   blueprint §3 — the app sends them, and the global ValidationPipe
 *   rejects unknown fields, so they must exist on the DTO + entity).
 * - reviews: `trip_id` (one review per trip, enforced in rateTrip).
 * - hotel_bookings: `booking_channel` / `driver_id` / `guide_id` /
 *   `guest_name` / `guest_phone` (book-for-guest for hotels — the
 *   blueprint says every booking has one channel; restaurant bookings
 *   already stored it, hotel bookings did not).
 */
export class Phase6MergeFixes1760000000036 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.addColumn(
      'drivers',
      new TableColumn({ name: 'rate', type: 'int', isNullable: true }),
    );
    await queryRunner.addColumn(
      'drivers',
      new TableColumn({ name: 'upi_id', type: 'varchar', length: '100', isNullable: true }),
    );
    await queryRunner.addColumn(
      'drivers',
      new TableColumn({
        name: 'verification_note',
        type: 'varchar',
        length: '500',
        isNullable: true,
      }),
    );
    await queryRunner.addColumn(
      'guides',
      new TableColumn({ name: 'upi_id', type: 'varchar', length: '100', isNullable: true }),
    );
    await queryRunner.addColumn(
      'guides',
      new TableColumn({
        name: 'verification_note',
        type: 'varchar',
        length: '500',
        isNullable: true,
      }),
    );
    await queryRunner.addColumn(
      'driver_guide_bookings',
      new TableColumn({ name: 'guest_name', type: 'varchar', length: '120', isNullable: true }),
    );
    await queryRunner.addColumn(
      'driver_guide_bookings',
      new TableColumn({ name: 'guest_phone', type: 'varchar', length: '15', isNullable: true }),
    );
    await queryRunner.addColumn(
      'reviews',
      new TableColumn({ name: 'trip_id', type: 'uuid', isNullable: true }),
    );
    await queryRunner.addColumn(
      'hotel_bookings',
      new TableColumn({ name: 'booking_channel', type: 'varchar', length: '20', isNullable: true }),
    );
    await queryRunner.addColumn(
      'hotel_bookings',
      new TableColumn({ name: 'driver_id', type: 'uuid', isNullable: true }),
    );
    await queryRunner.addColumn(
      'hotel_bookings',
      new TableColumn({ name: 'guide_id', type: 'uuid', isNullable: true }),
    );
    await queryRunner.addColumn(
      'hotel_bookings',
      new TableColumn({ name: 'guest_name', type: 'varchar', length: '120', isNullable: true }),
    );
    await queryRunner.addColumn(
      'hotel_bookings',
      new TableColumn({ name: 'guest_phone', type: 'varchar', length: '15', isNullable: true }),
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.dropColumn('hotel_bookings', 'guest_phone');
    await queryRunner.dropColumn('hotel_bookings', 'guest_name');
    await queryRunner.dropColumn('hotel_bookings', 'guide_id');
    await queryRunner.dropColumn('hotel_bookings', 'driver_id');
    await queryRunner.dropColumn('hotel_bookings', 'booking_channel');
    await queryRunner.dropColumn('reviews', 'trip_id');
    await queryRunner.dropColumn('driver_guide_bookings', 'guest_phone');
    await queryRunner.dropColumn('driver_guide_bookings', 'guest_name');
    await queryRunner.dropColumn('guides', 'verification_note');
    await queryRunner.dropColumn('guides', 'upi_id');
    await queryRunner.dropColumn('drivers', 'verification_note');
    await queryRunner.dropColumn('drivers', 'upi_id');
    await queryRunner.dropColumn('drivers', 'rate');
  }
}
