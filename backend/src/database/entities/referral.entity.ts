import { Column, CreateDateColumn, Entity, PrimaryGeneratedColumn } from 'typeorm';

/**
 * referrals table — blueprint §14 item 12 (Phase 6, Lane 2).
 * Referral only — the blueprint specifies NO loyalty-points currency.
 * A row with `referredUserId` NULL is the referrer's own code-holder
 * row (where their code lives); a row with a referred user is one
 * recorded referral. Reward = an `offers` row, linked by
 * `rewardOfferId`; status flips pending -> rewarded when it is made.
 */
@Entity({ name: 'referrals' })
export class Referral {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'referrer_user_id' })
  referrerUserId: string;

  @Column({ name: 'referred_user_id', nullable: true })
  referredUserId?: string;

  @Column({ length: 20, name: 'code', unique: true })
  code: string;

  @Column({
    type: 'varchar',
    length: 20,
    name: 'status',
    default: () => "'pending'",
  })
  status: string;

  @Column({ name: 'reward_offer_id', nullable: true })
  rewardOfferId?: string;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;
}
