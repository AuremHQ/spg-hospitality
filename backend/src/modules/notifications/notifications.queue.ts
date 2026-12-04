import { Injectable, Logger } from '@nestjs/common';
import { Queue } from 'bullmq';
import Redis from 'ioredis';
import type { NotificationEvent } from './notifications.event-bus';

export interface QueuedJob {
  event: NotificationEvent;
  attempts: number;
}

export const MAX_NOTIFICATION_ATTEMPTS = 3;

/**
 * Notification queue. BullMQ + Redis in production; in-memory inline
 * processing when Redis is unavailable (tests / local dev without Redis).
 * Failed sends retry 3 times, then go to the dead-letter list for a human.
 */
@Injectable()
export class NotificationsQueue {
  private readonly logger = new Logger(NotificationsQueue.name);
  private readonly bullQueue: Queue<QueuedJob> | null;
  private readonly deadLetter: QueuedJob[] = [];
  private processJob: (job: QueuedJob) => Promise<boolean> = async () => false;

  constructor(redis: Redis | null) {
    this.bullQueue =
      redis !== null ? new Queue<QueuedJob>('notifications', { connection: redis }) : null;
  }

  /** Called by NotificationsService on startup (avoids a circular inject). */
  setProcessor(fn: (job: QueuedJob) => Promise<boolean>): void {
    this.processJob = fn;
  }

  async enqueue(event: NotificationEvent): Promise<void> {
    const job: QueuedJob = { event, attempts: 0 };
    if (this.bullQueue) {
      await this.bullQueue.add('send', job, {
        attempts: MAX_NOTIFICATION_ATTEMPTS,
        backoff: { type: 'exponential', delay: 1000 },
      });
      return;
    }
    await this.runInline(job);
  }

  /** Inline path (no Redis): retry 3x with backoff, then dead-letter. */
  private async runInline(job: QueuedJob): Promise<void> {
    for (let attempt = 1; attempt <= MAX_NOTIFICATION_ATTEMPTS; attempt++) {
      const delivered = await this.processJob({ ...job, attempts: attempt });
      if (delivered) return;
      if (attempt < MAX_NOTIFICATION_ATTEMPTS) {
        await new Promise((resolve) => setTimeout(resolve, 500 * attempt));
      }
    }
    this.deadLetter.push({ ...job, attempts: MAX_NOTIFICATION_ATTEMPTS });
    this.logger.error(
      `Notification dead-lettered after ${MAX_NOTIFICATION_ATTEMPTS} attempts: ${job.event.type} user=${job.event.userId}`,
    );
  }

  deadLetterJobs(): QueuedJob[] {
    return [...this.deadLetter];
  }

  /**
   * Worker retry job (blueprint §20.1 notification_retry, every 60 s):
   * give failed sends another chance — 3 attempts total, then they stay
   * dead-lettered for a human to review.
   *
   * - Redis path: BullMQ failed jobs with attempts left are re-queued
   *   with job.retry(); jobs that already used all 3 attempts stay in the
   *   failed set (dead-lettered) and are counted, not retried.
   * - No-Redis path: dead-lettered jobs are re-run through the processor
   *   once; successes leave the list, failures stay dead-lettered.
   */
  async retryFailed(): Promise<{ retried: number; deadLettered: number }> {
    if (this.bullQueue) {
      const failed = await this.bullQueue.getFailed(0, 100);
      let retried = 0;
      for (const job of failed) {
        if ((job.attemptsMade ?? 0) >= MAX_NOTIFICATION_ATTEMPTS) continue;
        await job.retry();
        retried++;
      }
      return { retried, deadLettered: failed.length - retried };
    }
    const pending = [...this.deadLetter];
    this.deadLetter.length = 0;
    let retried = 0;
    let deadLettered = 0;
    for (const job of pending) {
      const delivered = await this.processJob({ ...job, attempts: MAX_NOTIFICATION_ATTEMPTS + 1 });
      if (delivered) {
        retried++;
      } else {
        this.deadLetter.push(job);
        deadLettered++;
      }
    }
    return { retried, deadLettered };
  }
}
