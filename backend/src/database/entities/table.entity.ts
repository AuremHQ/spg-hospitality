import { Column, Entity, PrimaryGeneratedColumn } from 'typeorm';

/** tables table — blueprint Section 11. */
@Entity({ name: 'tables' })
export class RestaurantTable {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'restaurant_id' })
  restaurantId: string;

  @Column({ type: 'enum', enum: ['indoor', 'rooftop', 'bar'], name: 'area' })
  area: string;

  @Column({ name: 'seats' })
  seats: number;

  @Column({
    type: 'enum',
    enum: ['free', 'held', 'booked'],
    name: 'status',
    default: () => "'free'",
  })
  status: string;

  @Column({ name: 'walkin_hold', default: () => 'false' })
  walkinHold: boolean;
}
