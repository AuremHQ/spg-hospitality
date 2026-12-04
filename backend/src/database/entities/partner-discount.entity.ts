import {
  Column,
  CreateDateColumn,
  Entity,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

/**
 * partner_discounts table — blueprint §11 (Phase 6, Lane 2).
 * A discount a handicraft store offers SPG customers. `redemptions`
 * counts how many times the discount was applied via the apply
 * endpoint. There is no handicraft cart or payment flow in scope.
 */
@Entity({ name: 'partner_discounts' })
export class PartnerDiscount {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'store_id' })
  storeId: string;

  @Column({ type: 'varchar', length: 20, name: 'type' })
  type: string;

  @Column({ type: 'decimal', precision: 10, scale: 2, name: 'value' })
  value: string;

  @Column({ name: 'terms', nullable: true })
  terms?: string;

  @Column({ name: 'valid_from' })
  validFrom: Date;

  @Column({ name: 'valid_to' })
  validTo: Date;

  @Column({ name: 'redemptions', default: () => '0' })
  redemptions: number;

  @Column({
    type: 'varchar',
    length: 20,
    name: 'status',
    default: () => "'active'",
  })
  status: string;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}
