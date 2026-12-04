import {
  Column,
  CreateDateColumn,
  Entity,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

/** companies table — blueprint Section 11. */
@Entity({ name: 'companies' })
export class Company {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ length: 200, name: 'name' })
  name: string;

  @Column({ length: 20, name: 'gstin', nullable: true })
  gstin?: string;

  @Column({ length: 120, name: 'contact_name', nullable: true })
  contactName?: string;

  @Column({ length: 15, name: 'contact_phone', nullable: true })
  contactPhone?: string;

  @Column({ length: 255, name: 'contact_email', nullable: true })
  contactEmail?: string;

  @Column({ length: 120, name: 'package', nullable: true })
  package?: string;

  @Column({
    type: 'enum',
    enum: ['active', 'suspended'],
    name: 'status',
    default: () => "'active'",
  })
  status: string;

  @Column({ name: 'admin_user_id', nullable: true })
  adminUserId?: string;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}
