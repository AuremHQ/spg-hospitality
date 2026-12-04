import {
  Column,
  CreateDateColumn,
  Entity,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

/** driver_guide_bookings table — blueprint Section 11. */
@Entity({ name: 'driver_guide_bookings' })
export class DriverGuideBooking {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'customer_id' })
  customerId: string;

  @Column({ name: 'driver_id', nullable: true })
  driverId?: string;

  @Column({ name: 'guide_id', nullable: true })
  guideId?: string;

  @Column({ type: 'enum', enum: ['driver', 'guide'], name: 'type' })
  type: string;

  @Column({ name: 'date' })
  date: string;

  @Column({ length: 20, name: 'time_slot', nullable: true })
  timeSlot?: string;

  @Column({ length: 255, name: 'pickup_point', nullable: true })
  pickupPoint?: string;

  @Column({ length: 255, name: 'drop_point', nullable: true })
  dropPoint?: string;

  @Column({ length: 120, name: 'area', nullable: true })
  area?: string;

  @Column({ name: 'duration_minutes', nullable: true })
  durationMinutes?: number;

  @Column({ name: 'price', nullable: true })
  price?: number;

  /** Book-for-guest: the guest's name (the booking is under the driver/guide's account, blueprint §3). */
  @Column({ length: 120, name: 'guest_name', nullable: true })
  guestName?: string;

  /** Book-for-guest: the guest's phone, masked in every response (blueprint §9). */
  @Column({ length: 15, name: 'guest_phone', nullable: true })
  guestPhone?: string;

  @Column({ name: 'commission_amount', nullable: true })
  commissionAmount?: number;

  /** Who cancelled: 'customer' | 'driver' | 'guide' | 'super_admin'. */
  @Column({ length: 20, name: 'cancelled_by', nullable: true })
  cancelledBy?: string;

  @Column({ length: 500, name: 'cancel_reason', nullable: true })
  cancelReason?: string;

  @Column({
    type: 'enum',
    enum: ['pending', 'assigned', 'en_route', 'arrived', 'completed', 'cancelled'],
    name: 'status',
    default: () => "'pending'",
  })
  status: string;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;

  /**
   * NOT columns — joined in at read time by TripsService.enrichTrip.
   * The trip row stores profile ids only; the app reads these names.
   */
  driverName?: string;
  guideName?: string;
}
