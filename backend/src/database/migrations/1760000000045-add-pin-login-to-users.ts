import { MigrationInterface, QueryRunner, TableColumn } from 'typeorm';

/**
 * Item 4 (Dec 5, 2026): PIN login replaces OTP login (blueprint §12,
 * §13; Teji GO Dec 5, 2026). SMS OTP needs DLT registration, which
 * needs PAN/GST, and Teji will not share PAN/GST — so OTP is dropped
 * as the login method and a 4–6 digit PIN takes its place.
 *
 * - `pin_hash`: bcrypt hash of the PIN (12 rounds, same as admin
 *   passwords). Never plaintext, never logged.
 * - `pin_failed_attempts`: wrong-PIN counter; 5 wrong tries locks the
 *   account for 30 minutes (same rule the OTP policy had).
 * - `pin_locked_until`: when the lock expires; null when not locked.
 *
 * Partner approval needs no new column: users.status is a plain
 * varchar, so the new 'pending_approval' value is stored there
 * (see user.entity.ts) — partners register as pending_approval and
 * become 'active' only when super admin approves them.
 *
 * The OTP module stays in the code, unused by any login path.
 */
export class AddPinLoginToUsers1760000000045 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.addColumn(
      'users',
      new TableColumn({
        name: 'pin_hash',
        type: 'varchar',
        length: '255',
        isNullable: true,
      }),
    );
    await queryRunner.addColumn(
      'users',
      new TableColumn({
        name: 'pin_failed_attempts',
        type: 'int',
        isNullable: false,
        default: 0,
      }),
    );
    await queryRunner.addColumn(
      'users',
      new TableColumn({
        name: 'pin_locked_until',
        type: 'timestamptz',
        isNullable: true,
      }),
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.dropColumn('users', 'pin_locked_until');
    await queryRunner.dropColumn('users', 'pin_failed_attempts');
    await queryRunner.dropColumn('users', 'pin_hash');
  }
}
