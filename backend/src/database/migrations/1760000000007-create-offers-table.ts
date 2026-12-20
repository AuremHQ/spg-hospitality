import { MigrationInterface, QueryRunner, Table } from 'typeorm';

export class CreateOffer1760000000007 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.createTable(
      new Table({
        name: 'offers',
        columns: [
          {
            name: 'id',
            type: 'uuid',
            isPrimary: true,
            generationStrategy: 'uuid',
            default: 'gen_random_uuid()',
            isNullable: false,
          },
          { name: 'restaurant_id', type: 'uuid', isNullable: false },
          { name: 'type', type: 'varchar', length: '40', isNullable: false },
          { name: 'value', type: 'decimal', precision: 10, scale: 2, isNullable: false },
          { name: 'valid_from', type: 'timestamptz', isNullable: false },
          { name: 'valid_to', type: 'timestamptz', isNullable: false },
          { name: 'terms', type: 'text', isNullable: true },
          { name: 'status', type: 'varchar', length: '40', isNullable: false, default: "'active'" },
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
    await queryRunner.dropTable('offers', true);
  }
}
