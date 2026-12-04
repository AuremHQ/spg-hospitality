import { MigrationInterface, QueryRunner, Table } from 'typeorm';

export class CreateUser1760000000001 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('CREATE EXTENSION IF NOT EXISTS "uuid-ossp"');
    await queryRunner.createTable(
      new Table({
        name: 'users',
        columns: [
          {
            name: 'id',
            type: 'uuid',
            isPrimary: true,
            generationStrategy: 'uuid',
            default: 'uuid_generate_v4()',
            isNullable: false,
          },
          { name: 'name', type: 'varchar', length: '120', isNullable: true },
          { name: 'phone', type: 'varchar', length: '15', isNullable: true },
          { name: 'email', type: 'varchar', length: '255', isNullable: true },
          { name: 'password_hash', type: 'varchar', length: '255', isNullable: true },
          { name: 'role', type: 'varchar', length: '40', isNullable: false },
          { name: 'opt_in_whatsapp', type: 'boolean', isNullable: false, default: 'true' },
          { name: 'opt_in_sms', type: 'boolean', isNullable: false, default: 'true' },
          { name: 'opt_in_push', type: 'boolean', isNullable: false, default: 'true' },
          { name: 'opt_in_email', type: 'boolean', isNullable: false, default: 'true' },
          { name: 'opt_in_marketing', type: 'boolean', isNullable: false, default: 'false' },
          { name: 'status', type: 'varchar', length: '40', isNullable: false, default: "'active'" },
          { name: 'aadhaar_verified', type: 'boolean', isNullable: false, default: 'false' },
          { name: 'totp_secret', type: 'varchar', length: '64', isNullable: true },
          { name: 'totp_enabled', type: 'boolean', isNullable: false, default: 'false' },
          { name: 'created_at', type: 'timestamptz', isNullable: false },
          { name: 'updated_at', type: 'timestamptz', isNullable: false },
        ],
      }),
      true,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.dropTable('users', true);
  }
}
