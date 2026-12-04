import {
  Column,
  CreateDateColumn,
  Entity,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

/** corporate_bookings table — blueprint Section 11. */
@Entity({ name: 'corporate_bookings' })
export class CorporateBooking {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'company_id' })
  companyId: string;

  @Column({ name: 'booking_id' })
  bookingId: string;

  @Column({ length: 120, name: 'package_applied', nullable: true })
  packageApplied?: string;

  @Column({
    type: 'enum',
    enum: ['active', 'cancelled', 'completed'],
    name: 'status',
    default: () => "'active'",
  })
  status: string;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}
