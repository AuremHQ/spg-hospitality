import { Column, CreateDateColumn, Entity, PrimaryGeneratedColumn } from 'typeorm';

/**
 * trip_locations table — blueprint §7 live location sharing.
 * Points are stored minimally (trip, lat, lng, when) and only while a
 * trip is live; there is no tracking-history export.
 */
@Entity({ name: 'trip_locations' })
export class TripLocation {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'trip_id' })
  tripId: string;

  @Column({ type: 'decimal', precision: 10, scale: 7, name: 'lat' })
  lat: string;

  @Column({ type: 'decimal', precision: 10, scale: 7, name: 'lng' })
  lng: string;

  @CreateDateColumn({ name: 'recorded_at' })
  recordedAt: Date;
}
