import {
  Inject,
  Injectable,
  Logger,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common';
import { Worker } from 'bullmq';
import Redis from 'ioredis';
import { REDIS_CLIENT } from '../auth/tokens';
import { WORKER_QUEUE_NAME, WorkerQueue } from './worker.queue';
import { WorkerService } from './worker.service';

/**
 * Registers the repeatable jobs on startup — only when Redis is
 * configured. Without Redis the scheduler logs once and does nothing,
 * so local dev and `npm test` keep working with no worker running.
 */
@Injectable()
export class WorkerScheduler implements OnModuleInit {
  private readonly logger = new Logger(WorkerScheduler.name);

  constructor(private readonly queue: WorkerQueue) {}

  async onModuleInit(): Promise<void> {
    if (!this.queue.enabled) {
      this.logger.log('Worker scheduler disabled — no Redis configured');
      return;
    }
    await this.queue.registerRepeatableJobs();
  }
}

/**
 * BullMQ processor: runs each queued job through WorkerService. Only
 * created when Redis is configured; otherwise the worker never starts.
 */
@Injectable()
export class WorkerProcessor implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(WorkerProcessor.name);
  private worker: Worker | null = null;

  constructor(
    @Inject(REDIS_CLIENT) private readonly redis: Redis | null,
    private readonly service: WorkerService,
  ) {}

  onModuleInit(): void {
    if (!this.redis) {
      this.logger.log('Worker processor disabled — no Redis configured');
      return;
    }
    this.worker = new Worker(
      WORKER_QUEUE_NAME,
      async (job) => {
        await this.service.run(job.name, `bullmq:${job.id ?? 'manual'}`);
      },
      { connection: this.redis },
    );
    this.logger.log('Worker processor started');
  }

  async onModuleDestroy(): Promise<void> {
    await this.worker?.close();
  }
}
