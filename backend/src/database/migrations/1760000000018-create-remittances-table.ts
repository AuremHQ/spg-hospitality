import { MigrationInterface, QueryRunner, Table } from 'typeorm';

export class CreateRemittance1760000000018 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('CREATE EXTENSION IF NOT EXISTS "uuid-ossp"');
    await queryRunner.createTable(
      new Table({
        name: 'remittances',
        columns: [
          {
            name: 'id',
            type: 'uuid',
            isPrimary: true,
            generationStrategy: 'uuid',
            default: 'uuid_generate_v4()',
            isNullable: false,
          },
          { name: 'commission_id', type: 'uuid', isNullable: false },
          { name: 'amount', type: 'integer', isNullable: false },
          { name: 'bank_ref', type: 'varchar', length: '100', isNullable: true },
          { name: 'status', type: 'varchar', length: '40', isNullable: false, default: "'due'" },
          { name: 'remitted_at', type: 'timestamptz', isNullable: true },
          { name: 'approved_at', type: 'timestamptz', isNullable: true },
          { name: 'created_at', type: 'timestamptz', isNullable: false },
          { name: 'updated_at', type: 'timestamptz', isNullable: false },
        ],
        foreignKeys: [
          {
            columnNames: ['commission_id'],
            referencedTableName: 'commissions',
            referencedColumnNames: ['id'],
            onDelete: 'SET NULL',
          },
        ],
      }),
      true,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.dropTable('remittances', true);
  }
}
