import { MigrationInterface, QueryRunner, Table } from 'typeorm';

export class CreatePooledNumbers1760000000027 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('CREATE EXTENSION IF NOT EXISTS "uuid-ossp"');
    await queryRunner.createTable(
      new Table({
        name: 'pooled_numbers',
        columns: [
          {
            name: 'id',
            type: 'uuid',
            isPrimary: true,
            generationStrategy: 'uuid',
            default: 'uuid_generate_v4()',
            isNullable: false,
          },
          { name: 'number', type: 'varchar', length: '15', isNullable: false, isUnique: true },
          { name: 'restaurant_id', type: 'uuid', isNullable: true },
          {
            name: 'type',
            type: 'varchar',
            length: '40',
            isNullable: false,
            default: "'booking'",
          },
          {
            name: 'status',
            type: 'varchar',
            length: '40',
            isNullable: false,
            default: "'available'",
          },
          { name: 'created_at', type: 'timestamptz', isNullable: false },
          { name: 'updated_at', type: 'timestamptz', isNullable: false },
        ],
        foreignKeys: [
          {
            columnNames: ['restaurant_id'],
            referencedTableName: 'restaurants',
            referencedColumnNames: ['id'],
            onDelete: 'SET NULL',
          },
        ],
      }),
      true,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.dropTable('pooled_numbers', true);
  }
}
