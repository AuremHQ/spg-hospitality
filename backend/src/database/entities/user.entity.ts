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
    enum: ['active', 'suspended', 'blocked', 'pending_approval'],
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

  // ---- Per-role profile fields (blueprint §4, §11; Item 2, Dec 5 2026).
  // Onboarding collects these on the role card; PATCH /users/me stores
  // them here. Only the fields for the user's own role are used.

  /** Guide: languages spoken (e.g. English, Hindi, French). */
  @Column({ type: 'jsonb', name: 'languages', default: () => "'[]'" })
  languages: string[];

  /** Guide: operating area (e.g. Connaught Place, Mehrauli). */
  @Column({ length: 120, name: 'area', nullable: true })
  area?: string;

  /** Driver: vehicle registration number. */
  @Column({ length: 20, name: 'vehicle_reg', nullable: true })
  vehicleReg?: string;

  /** Driver: vehicle category (Sedan, SUV, Tempo Traveller, Luxury Coach). */
  @Column({ length: 40, name: 'vehicle_category', nullable: true })
  vehicleCategory?: string;

  /** Company: registered company name. */
  @Column({ length: 160, name: 'company_name', nullable: true })
  companyName?: string;

  /** Company: manager / primary contact name. */
  @Column({ length: 120, name: 'manager_name', nullable: true })
  managerName?: string;

  /** Company: contact phone. */
  @Column({ length: 15, name: 'contact_phone', nullable: true })
  contactPhone?: string;

  /** Company: country of origin. */
  @Column({ length: 80, name: 'country', nullable: true })
  country?: string;

  @Column({ length: 64, name: 'totp_secret', nullable: true })
  totpSecret?: string;

  @Column({ name: 'totp_enabled', default: () => 'false' })
  totpEnabled: boolean;

  // ---- PIN login (Item 4, Dec 5 2026; blueprint §12, §13). The PIN
  // is 4–6 digits, stored ONLY as a bcrypt hash (12 rounds, same as
  // admin passwords). Never plaintext, never logged.

  /** Bcrypt hash of the 4–6 digit login PIN. Null until the user sets one. */
  @Column({ length: 255, name: 'pin_hash', nullable: true })
  pinHash?: string;

  /** Wrong-PIN counter; 5 wrong tries locks the account for 30 minutes. */
  @Column({ name: 'pin_failed_attempts', default: () => '0' })
  pinFailedAttempts: number;

  /** When the PIN lock expires; null when the account is not locked. */
  @Column({ type: 'timestamptz', name: 'pin_locked_until', nullable: true })
  pinLockedUntil: Date | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}
