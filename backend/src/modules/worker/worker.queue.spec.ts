import { REPEATABLE_JOBS, WorkerQueue } from './worker.queue';
import { WorkerProcessor, WorkerScheduler } from './worker.processor';

describe('WorkerQueue (no Redis)', () => {
  it('is disabled without Redis and registers nothing', async () => {
    const queue = new WorkerQueue(null);
    expect(queue.enabled).toBe(false);
    await expect(queue.registerRepeatableJobs()).resolves.toBeUndefined();
    await expect(queue.close()).resolves.toBeUndefined();
  });

  it('schedules the §20.1 jobs, but not price_change_check or driver_doc_expiry', () => {
    const names = REPEATABLE_JOBS.map((j) => j.name);
    expect(names).toEqual([
      'waitlist_release',
      'booking_reminder',
      'no_show_sweep',
      'notification_retry',
      'hotel_checkin_reminder',
      'hotel_checkout_reminder',
      'licence_expiry',
      'recording_retention',
      'screenshot_retention',
    ]);
    expect(names).not.toContain('price_change_check');
    expect(names).not.toContain('driver_doc_expiry');
  });
});

describe('WorkerScheduler / WorkerProcessor (no Redis)', () => {
  it('scheduler does nothing without Redis', async () => {
    const scheduler = new WorkerScheduler(new WorkerQueue(null));
    await expect(scheduler.onModuleInit()).resolves.toBeUndefined();
  });

  it('processor does not start without Redis', () => {
    const service = { run: jest.fn() } as never;
    const processor = new WorkerProcessor(null, service);
    expect(() => processor.onModuleInit()).not.toThrow();
  });
});
