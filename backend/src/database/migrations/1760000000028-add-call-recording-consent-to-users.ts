import { MigrationInterface, QueryRunner, TableColumn } from 'typeorm';

/**
 * Phase 3: call-recording consent on users (blueprint §5 — two-party
 * consent is the safe standard, so consent is taken in the app before any
 * call connects). call_recording_consent_at records when consent was last
 * granted; it is left untouched when consent is withdrawn.
 */
export class AddCallRecordingConsent1760000000028 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.addColumn(
      'users',
      new TableColumn({
        name: 'call_recording_consent',
        type: 'boolean',
        isNullable: false,
        default: false,
      }),
    );
    await queryRunner.addColumn(
      'users',
      new TableColumn({
        name: 'call_recording_consent_at',
        type: 'timestamptz',
        isNullable: true,
      }),
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.dropColumn('users', 'call_recording_consent_at');
    await queryRunner.dropColumn('users', 'call_recording_consent');
  }
}
