import { Column, Entity, PrimaryGeneratedColumn } from 'typeorm';

/** set_menu_dishes table — blueprint Section 11. */
@Entity({ name: 'set_menu_dishes' })
export class SetMenuDish {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'set_menu_id' })
  setMenuId: string;

  @Column({ length: 200, name: 'dish_name' })
  dishName: string;

  @Column({ name: 'description', nullable: true })
  description?: string;

  @Column({ name: 'dish_order', default: () => '0' })
  dishOrder: number;
}
