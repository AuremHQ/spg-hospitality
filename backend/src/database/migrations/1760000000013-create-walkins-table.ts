import { MigrationInterface, QueryRunner, Table } from 'typeorm';

export class CreateWalkin1760000000013 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.createTable(
      new Table({
        name: 'walkins',
        columns: [
          {
            name: 'id',
            type: 'uuid',
            isPrimary: true,
            generationStrategy: 'uuid',
            default: 'gen_random_uuid()',
            isNullable: false,
          },
          { name: 'customer_id', type: 'uuid', isNullable: true },
          { name: 'restaurant_id', type: 'uuid', isNullable: false },
          { name: 'party_size', type: 'integer', isNullable: false },
          { name: 'waitlist_number', type: 'integer', isNullable: false },
          { name: 'estimated_wait_minutes', type: 'integer', isNullable: true },
          {
            name: 'status',
            type: 'varchar',
            length: '40',
            isNullable: false,
            default: "'waiting'",
          },
          { name: 'joined_at', type: 'timestamptz', isNullable: false },
          { name: 'called_at', type: 'timestamptz', isNullable: true },
          { name: 'seated_at', type: 'timestamptz', isNullable: true },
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
        ],
      }),
      true,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.dropTable('walkins', true);
  }
}
