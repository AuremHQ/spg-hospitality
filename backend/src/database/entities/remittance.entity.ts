import {
  Column,
  CreateDateColumn,
  Entity,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

/** remittances table — blueprint Section 11. */
@Entity({ name: 'remittances' })
export class Remittance {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'commission_id' })
  commissionId: string;

  @Column({ name: 'amount' })
  amount: number;

  @Column({ length: 100, name: 'bank_ref', nullable: true })
  bankRef?: string;

  @Column({
    type: 'enum',
    enum: ['due', 'approved', 'received'],
    name: 'status',
    default: () => "'due'",
  })
  status: string;

  @Column({ name: 'remitted_at', nullable: true })
  remittedAt?: Date;

  @Column({ name: 'approved_at', nullable: true })
  approvedAt?: Date;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}
