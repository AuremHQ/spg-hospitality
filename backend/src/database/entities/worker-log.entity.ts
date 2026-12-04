import { Column, CreateDateColumn, Entity, PrimaryGeneratedColumn } from 'typeorm';

/**
 * worker_logs table — blueprint §20.1. Every background job writes a log
 * row (job, trigger, action, outcome) so super admin can see what the
 * worker did. Outcome is the blueprint log token for the job
 * (waitlist_release, reminder_sent, no_show_flagged, recording_purged,
 * screenshot_purged, licence_suspended, notif_retry, price_frozen).
 */
@Entity({ name: 'worker_logs' })
export class WorkerLog {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ length: 80, name: 'job' })
  job: string;

  @Column({ length: 80, name: 'trigger' })
  trigger: string;

  @Column({ name: 'action' })
  action: string;

  @Column({ length: 80, name: 'outcome' })
  outcome: string;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;
}
