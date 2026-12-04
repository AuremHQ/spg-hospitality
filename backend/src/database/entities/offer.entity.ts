import { Column, Entity, PrimaryGeneratedColumn } from 'typeorm';

/** offers table — blueprint Section 11. */
@Entity({ name: 'offers' })
export class Offer {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'restaurant_id' })
  restaurantId: string;

  @Column({ type: 'enum', enum: ['flat_pct', 'flat_amt', 'happy_hour', 'prebook'], name: 'type' })
  type: string;

  @Column({ type: 'decimal', precision: 10, scale: 2, name: 'value' })
  value: string;

  @Column({ name: 'valid_from' })
  validFrom: Date;

  @Column({ name: 'valid_to' })
  validTo: Date;

  @Column({ name: 'terms', nullable: true })
  terms?: string;

  @Column({ type: 'enum', enum: ['active', 'inactive'], name: 'status', default: () => "'active'" })
  status: string;

  /**
   * Repeat-customer offer (blueprint §14 item 12, Phase 6 Lane 2).
   * A repeat-customer offer is an ordinary Offers row flagged here;
   * no separate loyalty currency exists.
   */
  @Column({ name: 'repeat_customer', default: () => 'false' })
  repeatCustomer: boolean;
}
