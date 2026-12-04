import { Column, CreateDateColumn, Entity, PrimaryGeneratedColumn } from 'typeorm';

/** notifications table — blueprint Section 11. */
@Entity({ name: 'notifications' })
export class Notification {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'user_id' })
  userId: string;

  @Column({ length: 80, name: 'event_type' })
  eventType: string;

  @Column({ type: 'enum', enum: ['push', 'whatsapp', 'sms', 'email'], name: 'channel' })
  channel: string;

  @Column({ length: 80, name: 'template', nullable: true })
  template?: string;

  @Column({ name: 'message' })
  message: string;

  @Column({
    type: 'enum',
    enum: ['queued', 'sent', 'delivered', 'read', 'failed'],
    name: 'status',
    default: () => "'queued'",
  })
  status: string;

  @Column({ name: 'related_booking_id', nullable: true })
  relatedBookingId?: string;

  @Column({ name: 'related_payment_id', nullable: true })
  relatedPaymentId?: string;

  @Column({ name: 'related_trip_id', nullable: true })
  relatedTripId?: string;

  @Column({ name: 'sent_at', nullable: true })
  sentAt?: Date;

  @Column({ name: 'delivered_at', nullable: true })
  deliveredAt?: Date;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;
}
