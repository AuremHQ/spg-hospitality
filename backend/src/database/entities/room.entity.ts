import {
  Column,
  CreateDateColumn,
  Entity,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

/** rooms table — blueprint Section 11. */
@Entity({ name: 'rooms' })
export class Room {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'hotel_id' })
  hotelId: string;

  @Column({ length: 120, name: 'room_type' })
  roomType: string;

  @Column({ name: 'size_sqft', nullable: true })
  sizeSqft?: number;

  @Column({ length: 80, name: 'bed_type', nullable: true })
  bedType?: string;

  @Column({ name: 'max_guests' })
  maxGuests: number;

  @Column({ name: 'price_per_night' })
  pricePerNight: number;

  @Column({ type: 'jsonb', name: 'photos', default: () => "'[]'" })
  photos: Record<string, unknown>[] | Record<string, unknown>;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}
