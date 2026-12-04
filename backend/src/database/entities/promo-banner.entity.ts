import { Column, Entity, PrimaryGeneratedColumn } from 'typeorm';

/** promo_banners table — blueprint Section 11. */
@Entity({ name: 'promo_banners' })
export class PromoBanner {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'enum', enum: ['home', 'restaurant'], name: 'slot' })
  slot: string;

  @Column({ length: 512, name: 'image_url' })
  imageUrl: string;

  @Column({ length: 512, name: 'link_url', nullable: true })
  linkUrl?: string;

  @Column({ name: 'active_from' })
  activeFrom: Date;

  @Column({ name: 'active_to' })
  activeTo: Date;

  @Column({ name: 'priority', default: () => '0' })
  priority: number;

  @Column({ type: 'enum', enum: ['active', 'inactive'], name: 'status', default: () => "'active'" })
  status: string;
}
