import { MigrationInterface, QueryRunner, Table } from 'typeorm';

export class CreatePromoBanner1760000000008 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.createTable(
      new Table({
        name: 'promo_banners',
        columns: [
          {
            name: 'id',
            type: 'uuid',
            isPrimary: true,
            generationStrategy: 'uuid',
            default: 'gen_random_uuid()',
            isNullable: false,
          },
          { name: 'slot', type: 'varchar', length: '40', isNullable: false },
          { name: 'image_url', type: 'varchar', length: '512', isNullable: false },
          { name: 'link_url', type: 'varchar', length: '512', isNullable: true },
          { name: 'active_from', type: 'timestamptz', isNullable: false },
          { name: 'active_to', type: 'timestamptz', isNullable: false },
          { name: 'priority', type: 'integer', isNullable: false, default: '0' },
          { name: 'status', type: 'varchar', length: '40', isNullable: false, default: "'active'" },
        ],
      }),
      true,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.dropTable('promo_banners', true);
  }
}
