import {
  Column,
  CreateDateColumn,
  Entity,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import { dateStringTransformer } from '../../common/utils/date.util';

/** bookings table — blueprint Section 11. */
@Entity({ name: 'bookings' })
export class Booking {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'customer_id' })
  customerId: string;

  @Column({ name: 'restaurant_id' })
  restaurantId: string;

  @Column({ name: 'table_id', nullable: true })
  tableId?: string;

  @Column({ name: 'date', transformer: dateStringTransformer })
  date: string;

  @Column({ length: 20, name: 'time_slot' })
  timeSlot: string;

  @Column({ name: 'party_size' })
  partySize: number;

  @Column({ length: 50, name: 'area_preference', nullable: true })
  areaPreference?: string;

  @Column({ name: 'special_requests', nullable: true })
  specialRequests?: string;

  @Column({
    type: 'enum',
    enum: ['pending', 'confirmed', 'cancelled', 'no-show', 'completed'],
    name: 'status',
    default: () => "'pending'",
  })
  status: string;

  @Column({
    type: 'enum',
    enum: ['app', 'call', 'walk-in'],
    name: 'source',
    default: () => "'app'",
  })
  source: string;

  @Column({
    type: 'enum',
    enum: ['direct', 'with_driver', 'with_guide', 'company'],
    name: 'booking_channel',
    default: () => "'direct'",
  })
  bookingChannel: string;

  @Column({ type: 'enum', enum: ['GROUP', 'FIT'], name: 'booking_type', default: () => "'FIT'" })
  bookingType: string;

  @Column({ length: 120, name: 'group_contact_person', nullable: true })
  groupContactPerson?: string;

  @Column({ name: 'group_size', nullable: true })
  groupSize?: number;

  @Column({ name: 'group_rate', nullable: true })
  groupRate?: number;

  @Column({ name: 'deposit_amount', nullable: true })
  depositAmount?: number;

  @Column({
    type: 'enum',
    enum: ['pending', 'paid', 'refunded'],
    name: 'deposit_status',
    nullable: true,
  })
  depositStatus?: string;

  @Column({ name: 'approval_needed', default: () => 'false' })
  approvalNeeded: boolean;

  @Column({ name: 'driver_id', nullable: true })
  driverId?: string;

  @Column({ name: 'guide_id', nullable: true })
  guideId?: string;

  @Column({ name: 'company_id', nullable: true })
  companyId?: string;

  @Column({ length: 120, name: 'guest_name', nullable: true })
  guestName?: string;

  @Column({ length: 15, name: 'guest_phone', nullable: true })
  guestPhone?: string;

  @Column({ name: 'booked_price', nullable: true })
  bookedPrice?: number;

  @Column({ name: 'call_id', nullable: true })
  callId?: string;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}
