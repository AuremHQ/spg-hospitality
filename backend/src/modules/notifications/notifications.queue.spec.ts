import { MAX_NOTIFICATION_ATTEMPTS, NotificationsQueue } from './notifications.queue';
import type { NotificationEvent } from './notifications.event-bus';

function event(): NotificationEvent {
  return {
    type: 'test_notification',
    userId: 'user-1',
    channel: 'push',
    template: 'test_notification',
    vars: { message: 'hello' },
  };
}

describe('NotificationsQueue (retry 3x, then dead-letter)', () => {
  it('delivers on the first attempt when the processor succeeds', async () => {
    const queue = new NotificationsQueue(null);
    const processJob = jest.fn().mockResolvedValue(true);
    queue.setProcessor(processJob);
    await queue.enqueue(event());
    expect(processJob).toHaveBeenCalledTimes(1);
    expect(queue.deadLetterJobs()).toHaveLength(0);
  });

  it('retries a failing send 3 times, then dead-letters it', async () => {
    const queue = new NotificationsQueue(null);
    const processJob = jest.fn().mockResolvedValue(false);
    queue.setProcessor(processJob);
    await queue.enqueue(event());
    expect(processJob).toHaveBeenCalledTimes(MAX_NOTIFICATION_ATTEMPTS);
    expect(queue.deadLetterJobs()).toHaveLength(1);
    expect(queue.deadLetterJobs()[0].attempts).toBe(MAX_NOTIFICATION_ATTEMPTS);
  });

  it('stops retrying once a later attempt succeeds', async () => {
    const queue = new NotificationsQueue(null);
    const processJob = jest.fn().mockResolvedValueOnce(false).mockResolvedValueOnce(true);
    queue.setProcessor(processJob);
    await queue.enqueue(event());
    expect(processJob).toHaveBeenCalledTimes(2);
    expect(queue.deadLetterJobs()).toHaveLength(0);
  });
});

describe('NotificationsQueue.retryFailed (worker notification_retry)', () => {
  it('re-runs dead-lettered jobs and clears the ones that now deliver', async () => {
    const queue = new NotificationsQueue(null);
    const processJob = jest.fn().mockResolvedValue(false);
    queue.setProcessor(processJob);
    await queue.enqueue(event());
    expect(queue.deadLetterJobs()).toHaveLength(1);

    processJob.mockResolvedValue(true);
    const result = await queue.retryFailed();

    expect(result).toEqual({ retried: 1, deadLettered: 0 });
    expect(queue.deadLetterJobs()).toHaveLength(0);
  });

  it('keeps a still-failing send dead-lettered for a human to review', async () => {
    const queue = new NotificationsQueue(null);
    const processJob = jest.fn().mockResolvedValue(false);
    queue.setProcessor(processJob);
    await queue.enqueue(event());
    expect(queue.deadLetterJobs()).toHaveLength(1);

    const result = await queue.retryFailed();

    expect(result).toEqual({ retried: 0, deadLettered: 1 });
    expect(queue.deadLetterJobs()).toHaveLength(1);
  });

  it('does nothing when nothing is dead-lettered', async () => {
    const queue = new NotificationsQueue(null);
    await expect(queue.retryFailed()).resolves.toEqual({ retried: 0, deadLettered: 0 });
  });
});
