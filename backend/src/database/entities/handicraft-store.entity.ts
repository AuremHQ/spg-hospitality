import {
  Column,
  CreateDateColumn,
  Entity,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

/**
 * handicraft_stores table — blueprint §4, §11 (Phase 6, Lane 2).
 * A store listing is approved by a super admin before it is public.
 * `ownerContact` is stored for SPG follow-up and is NEVER returned by
 * any API response (phone numbers are hidden across roles, §5).
 */
@Entity({ name: 'handicraft_stores' })
export class HandicraftStore {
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

  @Column({ type: 'jsonb', name: 'photos', default: () => "'[]'" })
  photos: Record<string, unknown>[] | Record<string, unknown>;

  /** Owner contact — hidden, never serialized in API responses. */
  @Column({ length: 15, name: 'owner_contact', nullable: true })
  ownerContact?: string;

  @Column({
    type: 'varchar',
    length: 20,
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
