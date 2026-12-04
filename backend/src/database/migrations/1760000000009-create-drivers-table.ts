import { MigrationInterface, QueryRunner, Table } from 'typeorm';

export class CreateDriver1760000000009 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('CREATE EXTENSION IF NOT EXISTS "uuid-ossp"');
    await queryRunner.createTable(
      new Table({
        name: 'drivers',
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
          { name: 'name', type: 'varchar', length: '120', isNullable: false },
          { name: 'photo_url', type: 'varchar', length: '512', isNullable: true },
          { name: 'phone', type: 'varchar', length: '15', isNullable: true },
          { name: 'vehicle_make', type: 'varchar', length: '80', isNullable: true },
          { name: 'vehicle_model', type: 'varchar', length: '80', isNullable: true },
          { name: 'vehicle_number', type: 'varchar', length: '20', isNullable: true },
          { name: 'licence_number', type: 'varchar', length: '50', isNullable: true },
          { name: 'licence_expiry', type: 'date', isNullable: true },
          { name: 'insurance_expiry', type: 'date', isNullable: true },
          { name: 'id_verified', type: 'boolean', isNullable: false, default: 'false' },
          {
            name: 'background_check',
            type: 'varchar',
            length: '40',
            isNullable: false,
            default: "'pending'",
          },
          { name: 'rating', type: 'decimal', precision: 3, scale: 2, isNullable: true },
          { name: 'trips_completed', type: 'integer', isNullable: false, default: '0' },
          { name: 'status', type: 'varchar', length: '40', isNullable: false, default: "'active'" },
          { name: 'created_at', type: 'timestamptz', isNullable: false },
          { name: 'updated_at', type: 'timestamptz', isNullable: false },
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
    await queryRunner.dropTable('drivers', true);
  }
}
