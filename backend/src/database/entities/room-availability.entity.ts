import { Column, Entity, PrimaryGeneratedColumn } from 'typeorm';
import { dateStringTransformer } from '../../common/utils/date.util';

/** room_availability table — blueprint Section 11. */
@Entity({ name: 'room_availability' })
export class RoomAvailability {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'room_id' })
  roomId: string;

  @Column({ name: 'date', transformer: dateStringTransformer })
  date: string;

  @Column({ name: 'rooms_free' })
  roomsFree: number;

  @Column({ name: 'price_for_date', nullable: true })
  priceForDate?: number;
}
