import { MigrationInterface, QueryRunner, Table, TableIndex } from 'typeorm';

/**
 * Phase 6 Lane 2: handicraft stores/items, partner discounts, referrals.
 * Status/type columns are plain varchar with CHECK constraints (no
 * Postgres enum types to keep in sync); services validate the values.
 */
export class CreateLane2HandicraftsReferrals1760000000040 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.createTable(
      new Table({
        name: 'handicraft_stores',
        columns: [
          { name: 'id', type: 'uuid', isPrimary: true, default: 'gen_random_uuid()' },
          { name: 'name', type: 'varchar', length: '200', isNullable: false },
          { name: 'address', type: 'text', isNullable: false },
          { name: 'latitude', type: 'decimal', precision: 10, scale: 7, isNullable: true },
          { name: 'longitude', type: 'decimal', precision: 10, scale: 7, isNullable: true },
          { name: 'photos', type: 'jsonb', default: "'[]'" },
          { name: 'owner_contact', type: 'varchar', length: '15', isNullable: true },
          { name: 'status', type: 'varchar', length: '20', default: "'pending'" },
          { name: 'admin_user_id', type: 'uuid', isNullable: true },
          { name: 'created_at', type: 'timestamptz', default: 'now()' },
          { name: 'updated_at', type: 'timestamptz', default: 'now()' },
        ],
        checks: [
          {
            name: 'chk_handicraft_stores_status',
            expression: `"status" IN ('pending', 'approved', 'rejected')`,
          },
        ],
      }),
    );
    await queryRunner.createTable(
      new Table({
        name: 'handicraft_items',
        columns: [
          { name: 'id', type: 'uuid', isPrimary: true, default: 'gen_random_uuid()' },
          { name: 'store_id', type: 'uuid', isNullable: false },
          { name: 'name', type: 'varchar', length: '200', isNullable: false },
          { name: 'description', type: 'text', isNullable: true },
          { name: 'price', type: 'double precision', isNullable: false },
          { name: 'photo', type: 'varchar', length: '512', isNullable: true },
          { name: 'stock', type: 'int', default: '0' },
          { name: 'available', type: 'boolean', default: 'true' },
          { name: 'created_at', type: 'timestamptz', default: 'now()' },
          { name: 'updated_at', type: 'timestamptz', default: 'now()' },
        ],
      }),
    );
    await queryRunner.createIndex(
      'handicraft_items',
      new TableIndex({ name: 'idx_handicraft_items_store_id', columnNames: ['store_id'] }),
    );
    await queryRunner.createTable(
      new Table({
        name: 'partner_discounts',
        columns: [
          { name: 'id', type: 'uuid', isPrimary: true, default: 'gen_random_uuid()' },
          { name: 'store_id', type: 'uuid', isNullable: false },
          { name: 'type', type: 'varchar', length: '20', isNullable: false },
          { name: 'value', type: 'decimal', precision: 10, scale: 2, isNullable: false },
          { name: 'terms', type: 'text', isNullable: true },
          { name: 'valid_from', type: 'timestamptz', isNullable: false },
          { name: 'valid_to', type: 'timestamptz', isNullable: false },
          { name: 'redemptions', type: 'int', default: '0' },
          { name: 'status', type: 'varchar', length: '20', default: "'active'" },
          { name: 'created_at', type: 'timestamptz', default: 'now()' },
          { name: 'updated_at', type: 'timestamptz', default: 'now()' },
        ],
        checks: [
          {
            name: 'chk_partner_discounts_type',
            expression: `"type" IN ('flat_pct', 'flat_amt')`,
          },
          {
            name: 'chk_partner_discounts_status',
            expression: `"status" IN ('active', 'inactive')`,
          },
        ],
      }),
    );
    await queryRunner.createIndex(
      'partner_discounts',
      new TableIndex({ name: 'idx_partner_discounts_store_id', columnNames: ['store_id'] }),
    );
    await queryRunner.createTable(
      new Table({
        name: 'referrals',
        columns: [
          { name: 'id', type: 'uuid', isPrimary: true, default: 'gen_random_uuid()' },
          { name: 'referrer_user_id', type: 'uuid', isNullable: false },
          { name: 'referred_user_id', type: 'uuid', isNullable: true },
          { name: 'code', type: 'varchar', length: '20', isNullable: false, isUnique: true },
          { name: 'status', type: 'varchar', length: '20', default: "'pending'" },
          { name: 'reward_offer_id', type: 'uuid', isNullable: true },
          { name: 'created_at', type: 'timestamptz', default: 'now()' },
        ],
        checks: [
          {
            name: 'chk_referrals_status',
            expression: `"status" IN ('pending', 'rewarded')`,
          },
        ],
      }),
    );
    await queryRunner.createIndex(
      'referrals',
      new TableIndex({ name: 'idx_referrals_referrer', columnNames: ['referrer_user_id'] }),
    );
    await queryRunner.createIndex(
      'referrals',
      new TableIndex({ name: 'idx_referrals_referred', columnNames: ['referred_user_id'] }),
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.dropTable('referrals');
    await queryRunner.dropTable('partner_discounts');
    await queryRunner.dropTable('handicraft_items');
    await queryRunner.dropTable('handicraft_stores');
  }
}
