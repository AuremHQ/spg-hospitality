import {
  Column,
  CreateDateColumn,
  Entity,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

/** drivers table — blueprint Section 11. */
@Entity({ name: 'drivers' })
export class Driver {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'user_id' })
  userId: string;

  @Column({ length: 120, name: 'name' })
  name: string;

  @Column({ length: 512, name: 'photo_url', nullable: true })
  photoUrl?: string;

  @Column({ length: 15, name: 'phone', nullable: true })
  phone?: string;

  @Column({ length: 80, name: 'vehicle_make', nullable: true })
  vehicleMake?: string;

  @Column({ length: 80, name: 'vehicle_model', nullable: true })
  vehicleModel?: string;

  @Column({ length: 20, name: 'vehicle_number', nullable: true })
  vehicleNumber?: string;

  @Column({ length: 512, name: 'govt_id_url', nullable: true })
  govtIdUrl?: string;

  @Column({ length: 512, name: 'licence_doc_url', nullable: true })
  licenceDocUrl?: string;

  @Column({ length: 512, name: 'vehicle_papers_url', nullable: true })
  vehiclePapersUrl?: string;

  @Column({ name: 'licence_number', length: 50, nullable: true })
  licenceNumber?: string;

  @Column({ name: 'licence_expiry', nullable: true })
  licenceExpiry?: string;

  @Column({ name: 'insurance_expiry', nullable: true })
  insuranceExpiry?: string;

  /** The driver's own fee in ₹ (blueprint §7 — the driver sets it; a trip's price derives from this when the app sends none). */
  @Column({ name: 'rate', nullable: true })
  rate?: number;

  /** The driver's own UPI id — the primary way a customer pays the driver/guide fee (blueprint §7). */
  @Column({ length: 100, name: 'upi_id', nullable: true })
  upiId?: string;

  /** Super-admin rejection note (verification queue) — why the profile was rejected. */
  @Column({ length: 500, name: 'verification_note', nullable: true })
  verificationNote?: string;

  @Column({ name: 'id_verified', default: () => 'false' })
  idVerified: boolean;

  @Column({
    type: 'enum',
    enum: ['yes', 'no', 'pending'],
    name: 'background_check',
    default: () => "'pending'",
  })
  backgroundCheck: string;

  @Column({ type: 'decimal', precision: 3, scale: 2, name: 'rating', nullable: true })
  rating?: string;

  @Column({ name: 'trips_completed', default: () => '0' })
  tripsCompleted: number;

  /** Driver/guide cancellations, counted — repeated cancels flag the profile for super-admin suspension (§7). */
  @Column({ name: 'cancels_count', default: () => '0' })
  cancelsCount: number;

  @Column({
    type: 'enum',
    enum: ['active', 'suspended'],
    name: 'status',
    default: () => "'active'",
  })
  status: string;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}
