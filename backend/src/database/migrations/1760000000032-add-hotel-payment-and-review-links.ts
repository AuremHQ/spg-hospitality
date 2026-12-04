import { MigrationInterface, QueryRunner, TableColumn, TableIndex } from 'typeorm';

/**
 * Phase 5 (Lane 1 — hotels): link payments and reviews to hotel bookings.
 *
 * - payments: a hotel payment (QR-direct, same I-paid + hotel-confirm
 *   flow as restaurants, blueprint §6/§8) records hotel_booking_id +
 *   hotel_id instead of booking_id + restaurant_id, so those two
 *   columns become nullable. A payment row is either a restaurant
 *   payment (booking_id + restaurant_id set) or a hotel payment
 *   (hotel_booking_id + hotel_id set) — never both, enforced in the
 *   payments service, not by a CHECK (keeps the migration reversible).
 * - reviews: hotel_booking_id links a hotel review to the completed
 *   stay it is about; the unique index enforces one review per booking
 *   (blueprint §8: one review per booking, hotel can reply once).
 */
export class AddHotelPaymentAndReviewLinks1760000000032 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.addColumn(
      'payments',
      new TableColumn({ name: 'hotel_booking_id', type: 'uuid', isNullable: true }),
    );
    await queryRunner.addColumn(
      'payments',
      new TableColumn({ name: 'hotel_id', type: 'uuid', isNullable: true }),
    );
    await queryRunner.query('ALTER TABLE "payments" ALTER COLUMN "booking_id" DROP NOT NULL');
    await queryRunner.query('ALTER TABLE "payments" ALTER COLUMN "restaurant_id" DROP NOT NULL');

    await queryRunner.addColumn(
      'reviews',
      new TableColumn({ name: 'hotel_booking_id', type: 'uuid', isNullable: true }),
    );
    // Postgres unique indexes treat NULL as distinct, so several reviews
    // with no hotel_booking_id (restaurant reviews) are still allowed.
    await queryRunner.createIndex(
      'reviews',
      new TableIndex({
        name: 'uq_reviews_hotel_booking_id',
        columnNames: ['hotel_booking_id'],
        isUnique: true,
      }),
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.dropIndex('reviews', 'uq_reviews_hotel_booking_id');
    await queryRunner.dropColumn('reviews', 'hotel_booking_id');
    await queryRunner.query('ALTER TABLE "payments" ALTER COLUMN "restaurant_id" SET NOT NULL');
    await queryRunner.query('ALTER TABLE "payments" ALTER COLUMN "booking_id" SET NOT NULL');
    await queryRunner.dropColumn('payments', 'hotel_id');
    await queryRunner.dropColumn('payments', 'hotel_booking_id');
  }
}
