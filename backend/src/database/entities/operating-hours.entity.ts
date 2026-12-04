import { Column, Entity, PrimaryGeneratedColumn } from 'typeorm';

/** operating_hours table — blueprint Section 11. */
@Entity({ name: 'operating_hours' })
export class OperatingHours {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'restaurant_id' })
  restaurantId: string;

  @Column({ name: 'day_of_week' })
  dayOfWeek: number;

  @Column({ name: 'open_time', nullable: true })
  openTime?: string;

  @Column({ name: 'close_time', nullable: true })
  closeTime?: string;

  @Column({ name: 'is_closed', default: () => 'false' })
  isClosed: boolean;
}
