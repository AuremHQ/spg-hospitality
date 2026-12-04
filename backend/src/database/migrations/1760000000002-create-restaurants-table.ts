import { MigrationInterface, QueryRunner, Table } from 'typeorm';

export class CreateRestaurant1760000000002 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('CREATE EXTENSION IF NOT EXISTS "uuid-ossp"');
    await queryRunner.createTable(
      new Table({
        name: 'restaurants',
        columns: [
          {
            name: 'id',
            type: 'uuid',
            isPrimary: true,
            generationStrategy: 'uuid',
            default: 'uuid_generate_v4()',
            isNullable: false,
          },
          { name: 'name', type: 'varchar', length: '200', isNullable: false },
          { name: 'address', type: 'text', isNullable: false },
          { name: 'latitude', type: 'decimal', precision: 10, scale: 7, isNullable: true },
          { name: 'longitude', type: 'decimal', precision: 10, scale: 7, isNullable: true },
          { name: 'cuisine', type: 'varchar', length: '255', isNullable: true },
          { name: 'price_for_two', type: 'integer', isNullable: true },
          { name: 'rating', type: 'decimal', precision: 3, scale: 2, isNullable: true },
          { name: 'phone', type: 'varchar', length: '15', isNullable: true },
          { name: 'pooled_number', type: 'varchar', length: '15', isNullable: true },
          { name: 'qr_image_url', type: 'varchar', length: '512', isNullable: true },
          { name: 'photos', type: 'jsonb', isNullable: false, default: "'[]'" },
          { name: 'amenities', type: 'jsonb', isNullable: false, default: "'[]'" },
          {
            name: 'status',
            type: 'varchar',
            length: '40',
            isNullable: false,
            default: "'pending'",
          },
          { name: 'admin_user_id', type: 'uuid', isNullable: true },
          { name: 'fssai_licence_no', type: 'varchar', length: '50', isNullable: true },
          { name: 'fssai_expiry', type: 'date', isNullable: true },
          { name: 'liquor_licence_no', type: 'varchar', length: '50', isNullable: true },
          { name: 'liquor_expiry', type: 'date', isNullable: true },
          { name: 'created_at', type: 'timestamptz', isNullable: false },
          { name: 'updated_at', type: 'timestamptz', isNullable: false },
        ],
        foreignKeys: [
          {
            columnNames: ['admin_user_id'],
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
    await queryRunner.dropTable('restaurants', true);
  }
}
