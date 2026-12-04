import {
  Column,
  CreateDateColumn,
  Entity,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

/** menus table — blueprint Section 11. */
@Entity({ name: 'menus' })
export class Menu {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'restaurant_id' })
  restaurantId: string;

  @Column({ type: 'enum', enum: ['fixed_price', 'a_la_carte'], name: 'type' })
  type: string;

  @Column({ type: 'enum', enum: ['food', 'bar', 'beverages', 'dessert'], name: 'category' })
  category: string;

  @Column({ length: 200, name: 'name' })
  name: string;

  @Column({ name: 'description', nullable: true })
  description?: string;

  @Column({ name: 'price', nullable: true })
  price?: number;

  @Column({ name: 'veg', nullable: true })
  veg?: boolean;

  @Column({ name: 'available', default: () => 'true' })
  available: boolean;

  @Column({ length: 100, name: 'timings', nullable: true })
  timings?: string;

  @Column({ length: 512, name: 'photo_url', nullable: true })
  photoUrl?: string;

  /** Phase 1: admin approval — new menus start 'pending' (migration 1760000000026). */
  @Column({
    type: 'enum',
    enum: ['pending', 'approved', 'rejected'],
    name: 'status',
    default: () => "'pending'",
  })
  status: string;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}
