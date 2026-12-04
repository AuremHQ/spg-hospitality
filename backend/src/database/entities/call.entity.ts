import { Column, CreateDateColumn, Entity, PrimaryGeneratedColumn } from 'typeorm';

/** calls table — blueprint Section 11. */
@Entity({ name: 'calls' })
export class Call {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ length: 20, name: 'caller_phone_masked', nullable: true })
  callerPhoneMasked?: string;

  @Column({ name: 'restaurant_id' })
  restaurantId: string;

  @Column({ name: 'booking_id', nullable: true })
  bookingId?: string;

  @Column({ length: 15, name: 'pooled_number_used', nullable: true })
  pooledNumberUsed?: string;

  @Column({ name: 'start_time', nullable: true })
  startTime?: Date;

  @Column({ name: 'duration_seconds', nullable: true })
  durationSeconds?: number;

  @Column({ length: 512, name: 'recording_url', nullable: true })
  recordingUrl?: string;

  @Column({
    type: 'enum',
    enum: ['connected', 'missed', 'voicemail'],
    name: 'outcome',
    default: () => "'connected'",
  })
  outcome: string;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;
}
