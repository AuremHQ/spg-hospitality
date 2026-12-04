import { MigrationInterface, QueryRunner, Table } from 'typeorm';

export class CreateCompany1760000000011 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('CREATE EXTENSION IF NOT EXISTS "uuid-ossp"');
    await queryRunner.createTable(
      new Table({
        name: 'companies',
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
          { name: 'gstin', type: 'varchar', length: '20', isNullable: true },
          { name: 'contact_name', type: 'varchar', length: '120', isNullable: true },
          { name: 'contact_phone', type: 'varchar', length: '15', isNullable: true },
          { name: 'contact_email', type: 'varchar', length: '255', isNullable: true },
          { name: 'package', type: 'varchar', length: '120', isNullable: true },
          { name: 'status', type: 'varchar', length: '40', isNullable: false, default: "'active'" },
          { name: 'admin_user_id', type: 'uuid', isNullable: true },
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
    await queryRunner.dropTable('companies', true);
  }
}
