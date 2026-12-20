import { MigrationInterface, QueryRunner, Table } from 'typeorm';

export class CreateHotel1760000000020 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.createTable(
      new Table({
        name: 'hotels',
        columns: [
          {
            name: 'id',
            type: 'uuid',
            isPrimary: true,
            generationStrategy: 'uuid',
            default: 'gen_random_uuid()',
            isNullable: false,
          },
          { name: 'name', type: 'varchar', length: '200', isNullable: false },
          { name: 'address', type: 'text', isNullable: false },
          { name: 'latitude', type: 'decimal', precision: 10, scale: 7, isNullable: true },
          { name: 'longitude', type: 'decimal', precision: 10, scale: 7, isNullable: true },
          { name: 'star_rating', type: 'integer', isNullable: true },
          { name: 'check_in_time', type: 'time', isNullable: true },
          { name: 'check_out_time', type: 'time', isNullable: true },
          { name: 'amenities', type: 'jsonb', isNullable: false, default: "'[]'" },
          { name: 'policies', type: 'jsonb', isNullable: true },
          { name: 'photos', type: 'jsonb', isNullable: false, default: "'[]'" },
          {
            name: 'status',
            type: 'varchar',
            length: '40',
            isNullable: false,
            default: "'pending'",
          },
          { name: 'admin_user_id', type: 'uuid', isNullable: true },
          { name: 'created_at', type: 'timestamptz', default: 'now()', isNullable: false },
          { name: 'updated_at', type: 'timestamptz', default: 'now()', isNullable: false },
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
    await queryRunner.dropTable('hotels', true);
  }
}
