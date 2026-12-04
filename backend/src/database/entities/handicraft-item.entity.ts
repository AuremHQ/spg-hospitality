import {
  Column,
  CreateDateColumn,
  Entity,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

/** handicraft_items table — blueprint §4, §11 (Phase 6, Lane 2). */
@Entity({ name: 'handicraft_items' })
export class HandicraftItem {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'store_id' })
  storeId: string;

  @Column({ length: 200, name: 'name' })
  name: string;

  @Column({ name: 'description', nullable: true })
  description?: string;

  @Column({ name: 'price' })
  price: number;

  @Column({ length: 512, name: 'photo', nullable: true })
  photo?: string;

  @Column({ name: 'stock', default: () => '0' })
  stock: number;

  @Column({ name: 'available', default: () => 'true' })
  available: boolean;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}
