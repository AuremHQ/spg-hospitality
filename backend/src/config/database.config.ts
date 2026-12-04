import { registerAs } from '@nestjs/config';

export default registerAs('database', () => ({
  url: process.env.DATABASE_URL ?? '',
  ssl: process.env.DATABASE_SSL === 'true',
  maxPool: parseInt(process.env.DATABASE_POOL_MAX ?? '10', 10),
}));
