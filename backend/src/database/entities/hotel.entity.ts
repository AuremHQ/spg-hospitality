import {
  Column,
  CreateDateColumn,
  Entity,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

/** hotels table — blueprint Section 11. */
@Entity({ name: 'hotels' })
export class Hotel {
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

  @Column({ name: 'star_rating', nullable: true })
  starRating?: number;

  @Column({ name: 'check_in_time', nullable: true })
  checkInTime?: string;

  @Column({ name: 'check_out_time', nullable: true })
  checkOutTime?: string;

  @Column({ type: 'jsonb', name: 'amenities', default: () => "'[]'" })
  amenities: Record<string, unknown>[] | Record<string, unknown>;

  @Column({ type: 'jsonb', name: 'policies', nullable: true })
  policies?: Record<string, unknown>[] | Record<string, unknown>;

  @Column({ type: 'jsonb', name: 'photos', default: () => "'[]'" })
  photos: Record<string, unknown>[] | Record<string, unknown>;

  @Column({
    type: 'enum',
    enum: ['pending', 'approved', 'rejected'],
    name: 'status',
    default: () => "'pending'",
  })
  status: string;

  @Column({ name: 'admin_user_id', nullable: true })
  adminUserId?: string;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}
