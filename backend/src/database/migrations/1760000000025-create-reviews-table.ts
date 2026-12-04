import { MigrationInterface, QueryRunner, Table } from 'typeorm';

export class CreateReview1760000000025 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('CREATE EXTENSION IF NOT EXISTS "uuid-ossp"');
    await queryRunner.createTable(
      new Table({
        name: 'reviews',
        columns: [
          {
            name: 'id',
            type: 'uuid',
            isPrimary: true,
            generationStrategy: 'uuid',
            default: 'uuid_generate_v4()',
            isNullable: false,
          },
          { name: 'customer_id', type: 'uuid', isNullable: false },
          { name: 'restaurant_id', type: 'uuid', isNullable: true },
          { name: 'hotel_id', type: 'uuid', isNullable: true },
          { name: 'driver_id', type: 'uuid', isNullable: true },
          { name: 'guide_id', type: 'uuid', isNullable: true },
          { name: 'rating', type: 'integer', isNullable: false },
          { name: 'text', type: 'text', isNullable: true },
          { name: 'photos', type: 'jsonb', isNullable: false, default: "'[]'" },
          { name: 'reply', type: 'text', isNullable: true },
          { name: 'created_at', type: 'timestamptz', isNullable: false },
        ],
        foreignKeys: [
          {
            columnNames: ['customer_id'],
            referencedTableName: 'users',
            referencedColumnNames: ['id'],
            onDelete: 'SET NULL',
          },
          {
            columnNames: ['restaurant_id'],
            referencedTableName: 'restaurants',
            referencedColumnNames: ['id'],
            onDelete: 'SET NULL',
          },
          {
            columnNames: ['hotel_id'],
            referencedTableName: 'hotels',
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
    await queryRunner.dropTable('reviews', true);
  }
}
