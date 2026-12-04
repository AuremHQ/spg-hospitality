import { registerAs } from '@nestjs/config';

export default registerAs('redis', () => ({
  url: process.env.REDIS_URL ?? '',
  queueDriver: process.env.NOTIFICATION_QUEUE_DRIVER ?? 'bullmq',
}));
