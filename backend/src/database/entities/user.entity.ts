import {
  Column,
  CreateDateColumn,
  Entity,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

/** users table — blueprint Section 11. */
@Entity({ name: 'users' })
export class User {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ length: 120, name: 'name', nullable: true })
  name?: string;

  @Column({ length: 15, name: 'phone', nullable: true, unique: true })
  phone?: string;

  @Column({ length: 255, name: 'email', nullable: true, unique: true })
  email?: string;

  @Column({ length: 255, name: 'password_hash', nullable: true })
  passwordHash?: string;

  @Column({
    type: 'enum',
    enum: [
      'customer',
      'restaurant_admin',
      'hotel_admin',
      'driver',
      'guide',
      'super_admin',
      'company',
    ],
    name: 'role',
  })
  role: string;

  @Column({ name: 'opt_in_whatsapp', default: () => 'true' })
  optInWhatsapp: boolean;

  @Column({ name: 'opt_in_sms', default: () => 'true' })
  optInSms: boolean;

  @Column({ name: 'opt_in_push', default: () => 'true' })
  optInPush: boolean;

  @Column({ name: 'opt_in_email', default: () => 'true' })
  optInEmail: boolean;

  @Column({ name: 'opt_in_marketing', default: () => 'false' })
  optInMarketing: boolean;

  @Column({
    type: 'enum',
    enum: ['active', 'suspended', 'blocked'],
    name: 'status',
    default: () => "'active'",
  })
  status: string;

  @Column({ name: 'aadhaar_verified', default: () => 'false' })
  aadhaarVerified: boolean;

  /** Call-recording consent (blueprint §5, two-party consent standard). */
  @Column({ name: 'call_recording_consent', default: () => 'false' })
  callRecordingConsent: boolean;

  /** When call-recording consent was last granted. */
  @Column({ name: 'call_recording_consent_at', nullable: true })
  callRecordingConsentAt?: Date;

  @Column({ length: 64, name: 'totp_secret', nullable: true })
  totpSecret?: string;

  @Column({ name: 'totp_enabled', default: () => 'false' })
  totpEnabled: boolean;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}
