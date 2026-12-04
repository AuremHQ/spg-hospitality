import {
  Column,
  CreateDateColumn,
  Entity,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

/** hotel_bookings table — blueprint Section 11. */
@Entity({ name: 'hotel_bookings' })
export class HotelBooking {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'customer_id' })
  customerId: string;

  @Column({ name: 'hotel_id' })
  hotelId: string;

  @Column({ name: 'room_id' })
  roomId: string;

  @Column({ name: 'check_in' })
  checkIn: string;

  @Column({ name: 'check_out' })
  checkOut: string;

  @Column({ name: 'guests' })
  guests: number;

  @Column({ name: 'rooms' })
  rooms: number;

  @Column({ name: 'total_price' })
  totalPrice: number;

  @Column({
    type: 'enum',
    enum: ['pending', 'confirmed', 'cancelled', 'completed', 'no-show'],
    name: 'status',
    default: () => "'pending'",
  })
  status: string;

  @Column({ length: 50, name: 'payment_route', nullable: true })
  paymentRoute?: string;

  /** Which of the 4 booking channels this came through (blueprint §3). */
  @Column({ length: 20, name: 'booking_channel', nullable: true })
  bookingChannel?: string;

  /** Book-for-guest: the driver who booked for their guest. */
  @Column({ name: 'driver_id', nullable: true })
  driverId?: string;

  /** Book-for-guest: the guide who booked for their guest. */
  @Column({ name: 'guide_id', nullable: true })
  guideId?: string;

  /** Book-for-guest: the guest's name. */
  @Column({ length: 120, name: 'guest_name', nullable: true })
  guestName?: string;

  /** Book-for-guest: the guest's phone, masked in every response. */
  @Column({ length: 15, name: 'guest_phone', nullable: true })
  guestPhone?: string;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}
