import 'dotenv/config';
import { DataSource } from 'typeorm';
import * as entities from './entities';

/**
 * TypeORM data source for migrations + seeds.
 * Never edit a run migration — add a new one (blueprint §18).
 */
export const AppDataSource = new DataSource({
  type: 'postgres',
  url: process.env.DATABASE_URL,
  ssl: process.env.DATABASE_SSL === 'true' ? { rejectUnauthorized: false } : false,
  entities: Object.values(entities),
  migrations: [`${__dirname}/migrations/*.ts`],
  synchronize: false,
  logging: false,
});

export default AppDataSource;
