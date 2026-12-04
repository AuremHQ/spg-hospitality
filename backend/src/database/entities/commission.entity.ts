import {
  Column,
  CreateDateColumn,
  Entity,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

/** commissions table — blueprint Section 11. */
@Entity({ name: 'commissions' })
export class Commission {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'trip_id' })
  tripId: string;

  @Column({ name: 'driver_id', nullable: true })
  driverId?: string;

  @Column({ name: 'guide_id', nullable: true })
  guideId?: string;

  @Column({ name: 'fee' })
  fee: number;

  @Column({ type: 'decimal', precision: 5, scale: 2, name: 'commission_rate' })
  commissionRate: string;

  @Column({ name: 'commission_due' })
  commissionDue: number;

  @Column({
    type: 'enum',
    enum: ['due', 'received', 'waived'],
    name: 'status',
    default: () => "'due'",
  })
  status: string;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}
