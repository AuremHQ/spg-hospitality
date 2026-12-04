import {
  Column,
  CreateDateColumn,
  Entity,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

/** pooled_numbers table — blueprint Section 5. One pooled number per restaurant. */
@Entity({ name: 'pooled_numbers' })
export class PooledNumber {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ length: 15, name: 'number', unique: true })
  number: string;

  @Column({ name: 'restaurant_id', nullable: true })
  restaurantId?: string;

  @Column({
    type: 'enum',
    enum: ['booking', 'support'],
    name: 'type',
    default: () => "'booking'",
  })
  type: string;

  @Column({
    type: 'enum',
    enum: ['available', 'assigned', 'inactive'],
    name: 'status',
    default: () => "'available'",
  })
  status: string;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}
