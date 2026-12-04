import { Injectable, Logger } from '@nestjs/common';
import { Queue } from 'bullmq';
import Redis from 'ioredis';

export const WORKER_QUEUE_NAME = 'spg-worker';

export interface RepeatableJobDef {
  name: string;
  repeat: { every: number } | { pattern: string };
}

/**
 * Repeatable jobs — blueprint §20.1 triggers. Time-of-day jobs use cron
 * patterns; the scan jobs run on a fixed interval and compute what is due
 * themselves (booking_reminder / no_show_sweep are per-booking times, so
 * they cannot be one repeatable job per booking).
 * price_change_check is event-driven (on menu save), not scheduled.
 */
export const REPEATABLE_JOBS: RepeatableJobDef[] = [
  { name: 'waitlist_release', repeat: { every: 30_000 } },
  { name: 'booking_reminder', repeat: { every: 60_000 } },
  { name: 'no_show_sweep', repeat: { every: 60_000 } },
  { name: 'notification_retry', repeat: { every: 60_000 } },
  { name: 'hotel_checkin_reminder', repeat: { every: 60_000 } },
  { name: 'hotel_checkout_reminder', repeat: { every: 60_000 } },
  { name: 'licence_expiry', repeat: { pattern: '0 2 * * *' } },
  { name: 'recording_retention', repeat: { pattern: '0 3 * * *' } },
  { name: 'screenshot_retention', repeat: { pattern: '0 3 * * *' } },
];

/**
 * BullMQ queue for the worker. Null Redis (tests / local dev without
 * Redis) means the queue is disabled: registerRepeatableJobs() is a no-op
 * and nothing is scheduled — `npm test` never needs a live Redis.
 */
@Injectable()
export class WorkerQueue {
  private readonly logger = new Logger(WorkerQueue.name);
  private readonly queue: Queue | null;

  constructor(redis: Redis | null) {
    this.queue = redis !== null ? new Queue(WORKER_QUEUE_NAME, { connection: redis }) : null;
  }

  get enabled(): boolean {
    return this.queue !== null;
  }

  async registerRepeatableJobs(): Promise<void> {
    if (!this.queue) return;
    for (const def of REPEATABLE_JOBS) {
      await this.queue.add(def.name, {}, { repeat: def.repeat, jobId: `repeat:${def.name}` });
    }
    this.logger.log(`Registered ${REPEATABLE_JOBS.length} repeatable worker jobs`);
  }

  async close(): Promise<void> {
    await this.queue?.close();
  }
}
