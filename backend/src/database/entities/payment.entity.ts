import { Column, CreateDateColumn, Entity, PrimaryGeneratedColumn } from 'typeorm';

/** payments table — blueprint Section 11. */
@Entity({ name: 'payments' })
export class Payment {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  /** Restaurant booking this payment belongs to (null for hotel payments). */
  @Column({ name: 'booking_id', nullable: true })
  bookingId?: string;

  /** Restaurant this payment belongs to (null for hotel payments). */
  @Column({ name: 'restaurant_id', nullable: true })
  restaurantId?: string;

  /** Hotel booking this payment belongs to (null for restaurant payments). */
  @Column({ name: 'hotel_booking_id', nullable: true })
  hotelBookingId?: string;

  /** Hotel this payment belongs to (null for restaurant payments). */
  @Column({ name: 'hotel_id', nullable: true })
  hotelId?: string;

  @Column({ name: 'customer_id' })
  customerId: string;

  @Column({ name: 'amount' })
  amount: number;

  @Column({ name: 'gross_amount', nullable: true })
  grossAmount?: number;

  @Column({ type: 'enum', enum: ['UPI'], name: 'method', default: () => "'UPI'" })
  method: string;

  @Column({ length: 12, name: 'utr', nullable: true })
  utr?: string;

  @Column({ length: 512, name: 'screenshot_url', nullable: true })
  screenshotUrl?: string;

  @Column({
    type: 'enum',
    enum: ['pending', 'confirmed', 'disputed', 'refunded'],
    name: 'status',
    default: () => "'pending'",
  })
  status: string;

  @Column({
    type: 'enum',
    enum: ['PENDING', 'CONFIRMED', 'RECONCILED'],
    name: 'settlement_status',
    default: () => "'PENDING'",
  })
  settlementStatus: string;

  @CreateDateColumn({ name: 'recorded_at' })
  recordedAt: Date;

  @Column({ name: 'confirmed_at', nullable: true })
  confirmedAt?: Date;

  /**
   * Dispute resolution (blueprint §6/§10, Phase 6 Lane 2). The app
   * NEVER decides who is right — these fields only record the
   * super admin's resolution note. The payment `status` is left
   * untouched ('disputed') so the money trail never changes.
   */
  @Column({ name: 'resolution_note', nullable: true })
  resolutionNote?: string;

  @Column({ name: 'resolved_at', nullable: true })
  resolvedAt?: Date;

  @Column({ name: 'resolved_by', nullable: true })
  resolvedBy?: string;
}
