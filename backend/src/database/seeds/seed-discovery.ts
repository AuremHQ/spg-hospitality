import 'dotenv/config';
import { readFileSync } from 'fs';
import { join } from 'path';
import { In } from 'typeorm';
import { AppDataSource } from '../data-source';
import { Menu } from '../entities/menu.entity';
import { Offer } from '../entities/offer.entity';
import { OperatingHours } from '../entities/operating-hours.entity';
import { Restaurant } from '../entities/restaurant.entity';
import { SetMenuDish } from '../entities/set-menu-dish.entity';
import { RestaurantTable } from '../entities/table.entity';
import {
  mapOffer,
  mapOperatingHoursRow,
  mapRestaurant,
  mapSeedMenu,
  mapTable,
} from './seed-discovery-mapping';
import type {
  SeedMenu,
  SeedOffer,
  SeedOperatingHoursRow,
  SeedRestaurant,
  SeedTable,
} from './seed-discovery-mapping';

/**
 * Phase 1 discovery seed import — the 3 verified restaurants from
 * blueprint §2 (Moets, Dramz, Brewtally) with hours, menus, tables, offers.
 *
 * Every mapping rule lives in seed-discovery-mapping.ts (schema-mapping.md).
 * Seed string ids are resolved through an in-memory seed-id → uuid map and
 * are NEVER written to a uuid column. All dish names and all prices are
 * PLACEHOLDER with null prices.
 *
 * Refuses to run twice: if any of the 3 seed restaurants already exists,
 * it stops unless --force is passed (which deletes the previously seeded
 * rows for those restaurants first and re-imports).
 *
 *   npm run seed:discovery [-- --force]
 */
function loadSeed<T>(file: string): T {
  const path = join(__dirname, '..', '..', '..', 'seed', file);
  return JSON.parse(readFileSync(path, 'utf8')) as T;
}

function resolveUuid(map: Map<string, string>, seedId: string): string {
  const uuid = map.get(seedId);
  if (!uuid) throw new Error(`No uuid mapped for seed id "${seedId}" — import order bug`);
  return uuid;
}

async function main(): Promise<void> {
  const force = process.argv.includes('--force');
  const restaurantsSeed = loadSeed<SeedRestaurant[]>('restaurants.json');
  const hoursSeed = loadSeed<{ rows: SeedOperatingHoursRow[] }>('operating-hours.json');
  const menusSeed = loadSeed<{ menus: SeedMenu[] }>('menus.json');
  const tablesSeed = loadSeed<{ tables: SeedTable[] }>('tables.json');
  const offersSeed = loadSeed<{ offers: SeedOffer[] }>('offers.json');

  await AppDataSource.initialize();
  const restaurantRepo = AppDataSource.getRepository(Restaurant);
  const hoursRepo = AppDataSource.getRepository(OperatingHours);
  const menuRepo = AppDataSource.getRepository(Menu);
  const dishRepo = AppDataSource.getRepository(SetMenuDish);
  const tableRepo = AppDataSource.getRepository(RestaurantTable);
  const offerRepo = AppDataSource.getRepository(Offer);

  try {
    const names = restaurantsSeed.map((r) => r.name);
    const existing = await restaurantRepo.find({ where: { name: In(names) } });
    if (existing.length > 0 && !force) {
      console.error(
        `Refusing to seed twice: ${existing.length} seed restaurant(s) already exist ` +
          `(${existing.map((r) => r.name).join(', ')}). Re-run with --force to delete and re-import.`,
      );
      process.exit(1);
    }
    if (existing.length > 0 && force) {
      const ids = existing.map((r) => r.id);
      console.log(`--force: deleting previously seeded rows for ${existing.length} restaurant(s)…`);
      const menus = await menuRepo.find({ where: { restaurantId: In(ids) } });
      if (menus.length > 0) {
        await dishRepo.delete({ setMenuId: In(menus.map((m) => m.id)) });
        await menuRepo.delete({ id: In(menus.map((m) => m.id)) });
      }
      await offerRepo.delete({ restaurantId: In(ids) });
      await hoursRepo.delete({ restaurantId: In(ids) });
      await tableRepo.delete({ restaurantId: In(ids) });
      await restaurantRepo.delete({ id: In(ids) });
    }

    // Restaurants first — everything else resolves FKs through this map.
    const uuidBySeedId = new Map<string, string>();
    for (const row of restaurantsSeed) {
      const mapped = mapRestaurant(row);
      const saved = await restaurantRepo.save(restaurantRepo.create(mapped.values));
      uuidBySeedId.set(row.restaurant_id, saved.id);
      console.log(`Restaurant "${row.name}" → ${saved.id} (status ${saved.status})`);
      for (const note of mapped.notes) console.log(`  - ${note}`);
    }

    const hoursValues = hoursSeed.rows.map((row) =>
      mapOperatingHoursRow(row, resolveUuid(uuidBySeedId, row.restaurant_id)),
    );
    await hoursRepo.save(hoursRepo.create(hoursValues));
    console.log(`Operating hours: ${hoursValues.length} rows (cross-midnight rows kept as-is)`);

    let menuRows = 0;
    let dishRows = 0;
    for (const menu of menusSeed.menus) {
      const restaurantUuid = resolveUuid(uuidBySeedId, menu.restaurant_id);
      const mapped = mapSeedMenu(menu, restaurantUuid);
      for (const note of mapped.notes) console.log(`Menu "${menu.name}": ${note}`);
      for (const menuValues of mapped.menus) {
        const saved = await menuRepo.save(menuRepo.create(menuValues));
        menuRows += 1;
        if (menuValues.type === 'fixed_price') {
          const dishes = mapped.dishes.map((d) => ({
            setMenuId: saved.id,
            dishName: d.dishName,
            dishOrder: d.dishOrder,
          }));
          await dishRepo.save(dishRepo.create(dishes));
          dishRows += dishes.length;
        }
      }
    }
    console.log(
      `Menus: ${menuRows} rows from ${menusSeed.menus.length} seed menus (all status 'approved', all prices null/PLACEHOLDER), ${dishRows} set-menu dishes`,
    );

    const tableValues = tablesSeed.tables.map((row) => {
      const mapped = mapTable(row, resolveUuid(uuidBySeedId, row.restaurant_id));
      for (const note of mapped.notes) console.log(`Table ${row.table_id}: ${note}`);
      return mapped.values;
    });
    await tableRepo.save(tableRepo.create(tableValues));
    console.log(`Tables: ${tableValues.length} rows`);

    const offerValues = offersSeed.offers.map((row) => {
      const mapped = mapOffer(row, resolveUuid(uuidBySeedId, row.restaurant_id));
      for (const note of mapped.notes) console.log(`Offer ${row.offer_id}: ${note}`);
      return mapped.values;
    });
    await offerRepo.save(offerRepo.create(offerValues));
    console.log(`Offers: ${offerValues.length} rows`);

    console.log('Discovery seed import done.');
  } finally {
    await AppDataSource.destroy();
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
