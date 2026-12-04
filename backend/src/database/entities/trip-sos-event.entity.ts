import { Column, CreateDateColumn, Entity, PrimaryGeneratedColumn } from 'typeorm';

/**
 * trip_sos_events table — blueprint §7 in-trip SOS. The event is
 * recorded durably and emitted on the notification bus; the bus (not
 * this table) does the alerting.
 */
@Entity({ name: 'trip_sos_events' })
export class TripSosEvent {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'trip_id' })
  tripId: string;

  /** User id of whoever raised it (customer or driver/guide). */
  @Column({ name: 'raised_by' })
  raisedBy: string;

  @Column({ type: 'decimal', precision: 10, scale: 7, name: 'lat', nullable: true })
  lat?: string;

  @Column({ type: 'decimal', precision: 10, scale: 7, name: 'lng', nullable: true })
  lng?: string;

  @Column({
    type: 'enum',
    enum: ['raised', 'resolved'],
    name: 'status',
    default: () => "'raised'",
  })
  status: string;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @Column({ name: 'resolved_at', nullable: true })
  resolvedAt?: Date;
}
