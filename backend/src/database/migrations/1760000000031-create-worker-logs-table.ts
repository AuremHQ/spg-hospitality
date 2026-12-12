import { MigrationInterface, QueryRunner, Table } from 'typeorm';

export class CreateWorkerLogs1760000000031 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.createTable(
      new Table({
        name: 'worker_logs',
        columns: [
          {
            name: 'id',
            type: 'uuid',
            isPrimary: true,
            generationStrategy: 'uuid',
            default: 'gen_random_uuid()',
            isNullable: false,
          },
          { name: 'job', type: 'varchar', length: '80', isNullable: false },
          { name: 'trigger', type: 'varchar', length: '80', isNullable: false },
          { name: 'action', type: 'text', isNullable: false },
          { name: 'outcome', type: 'varchar', length: '80', isNullable: false },
          { name: 'created_at', type: 'timestamptz', default: 'now()', isNullable: false },
        ],
      }),
      true,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.dropTable('worker_logs', true);
  }
}
