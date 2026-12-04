import { Column, CreateDateColumn, Entity, PrimaryGeneratedColumn } from 'typeorm';

/** reviews table — blueprint Section 11. */
@Entity({ name: 'reviews' })
export class Review {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'customer_id' })
  customerId: string;

  @Column({ name: 'restaurant_id', nullable: true })
  restaurantId?: string;

  @Column({ name: 'hotel_id', nullable: true })
  hotelId?: string;

  @Column({ name: 'driver_id', nullable: true })
  driverId?: string;

  @Column({ name: 'guide_id', nullable: true })
  guideId?: string;

  /** Completed hotel stay this review is about (one review per booking, §8). */
  @Column({ name: 'trip_id', nullable: true })
  tripId?: string;

  @Column({ name: 'hotel_booking_id', nullable: true })
  hotelBookingId?: string;

  @Column({ name: 'rating' })
  rating: number;

  @Column({ name: 'text', nullable: true })
  text?: string;

  @Column({ type: 'jsonb', name: 'photos', default: () => "'[]'" })
  photos: Record<string, unknown>[] | Record<string, unknown>;

  @Column({ name: 'reply', nullable: true })
  reply?: string;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;
}
