import { Column, CreateDateColumn, Entity, PrimaryGeneratedColumn } from 'typeorm';

/** walkins table — blueprint Section 11. */
@Entity({ name: 'walkins' })
export class Walkin {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'customer_id', nullable: true })
  customerId?: string;

  @Column({ name: 'restaurant_id' })
  restaurantId: string;

  @Column({ name: 'party_size' })
  partySize: number;

  /** Guest name given at the door (walk-ins are anonymous by default). */
  @Column({ length: 120, name: 'guest_name', nullable: true })
  guestName?: string;

  /** Guest phone given at the door, so the restaurant can call the party. */
  @Column({ length: 15, name: 'guest_phone', nullable: true })
  guestPhone?: string;

  @Column({ name: 'waitlist_number' })
  waitlistNumber: number;

  @Column({ name: 'estimated_wait_minutes', nullable: true })
  estimatedWaitMinutes?: number;

  @Column({
    type: 'enum',
    enum: ['waiting', 'called', 'ready', 'seated', 'left', 'expired'],
    name: 'status',
    default: () => "'waiting'",
  })
  status: string;

  @CreateDateColumn({ name: 'joined_at' })
  joinedAt: Date;

  @Column({ name: 'called_at', nullable: true })
  calledAt?: Date;

  @Column({ name: 'seated_at', nullable: true })
  seatedAt?: Date;
}
