import {
  Column,
  CreateDateColumn,
  Entity,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

/** restaurants table — blueprint Section 11. */
@Entity({ name: 'restaurants' })
export class Restaurant {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ length: 200, name: 'name' })
  name: string;

  @Column({ name: 'address' })
  address: string;

  @Column({ type: 'decimal', precision: 10, scale: 7, name: 'latitude', nullable: true })
  latitude?: string;

  @Column({ type: 'decimal', precision: 10, scale: 7, name: 'longitude', nullable: true })
  longitude?: string;

  @Column({ length: 255, name: 'cuisine', nullable: true })
  cuisine?: string;

  @Column({ name: 'price_for_two', nullable: true })
  priceForTwo?: number;

  @Column({ type: 'decimal', precision: 3, scale: 2, name: 'rating', nullable: true })
  rating?: string;

  @Column({ length: 15, name: 'phone', nullable: true })
  phone?: string;

  @Column({ length: 15, name: 'pooled_number', nullable: true })
  pooledNumber?: string;

  /** Separate support number (blueprint §5 — never mixed with booking). */
  @Column({ length: 15, name: 'support_number', nullable: true })
  supportNumber?: string;

  @Column({ length: 512, name: 'qr_image_url', nullable: true })
  qrImageUrl?: string;

  @Column({ type: 'jsonb', name: 'photos', default: () => "'[]'" })
  photos: Record<string, unknown>[] | Record<string, unknown>;

  @Column({ type: 'jsonb', name: 'amenities', default: () => "'[]'" })
  amenities: Record<string, unknown>[] | Record<string, unknown>;

  @Column({
    type: 'enum',
    // 'suspended' is set by the licence_expiry worker job (Phase 4) when
    // the FSSAI or liquor licence has expired; the listing stays suspended
    // until the licence is renewed. The column is varchar in the DB, so
    // no migration is needed for the new value.
    enum: ['pending', 'approved', 'rejected', 'suspended'],
    name: 'status',
    default: () => "'pending'",
  })
  status: string;

  @Column({ name: 'admin_user_id', nullable: true })
  adminUserId?: string;

  @Column({ length: 50, name: 'fssai_licence_no', nullable: true })
  fssaiLicenceNo?: string;

  @Column({ name: 'fssai_expiry', nullable: true })
  fssaiExpiry?: string;

  @Column({ length: 50, name: 'liquor_licence_no', nullable: true })
  liquorLicenceNo?: string;

  @Column({ name: 'liquor_expiry', nullable: true })
  liquorExpiry?: string;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}
