import 'dotenv/config';
import { readFileSync } from 'fs';
import { join } from 'path';
import { In } from 'typeorm';
import { AppDataSource } from '../data-source';
import { Hotel } from '../entities/hotel.entity';
import { Room } from '../entities/room.entity';
import { RoomAvailability } from '../entities/room-availability.entity';
import { availabilityRowsFor, mapHotel, mapRoom } from './seed-hotels-mapping';
import type { SeedHotel, SeedRoom } from './seed-hotels-mapping';

/**
 * Phase 5 hotel seed import — 3 PLACEHOLDER Delhi hotels with rooms and
 * 60 days of availability (blueprint §8; the blueprint gives no hotel
 * data, so every name, address and rate here is made up for testing).
 *
 * Refuses to run twice: if any of the 3 seed hotels already exists, it
 * stops unless --force is passed (which deletes the previously seeded
 * rows for those hotels first and re-imports).
 *
 *   npm run seed:hotels [-- --force]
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
  const hotelsSeed = loadSeed<SeedHotel[]>('hotels.json');
  const roomsSeed = loadSeed<{ rooms: SeedRoom[] }>('rooms.json');

  await AppDataSource.initialize();
  const hotelRepo = AppDataSource.getRepository(Hotel);
  const roomRepo = AppDataSource.getRepository(Room);
  const availabilityRepo = AppDataSource.getRepository(RoomAvailability);

  try {
    const names = hotelsSeed.map((h) => h.name);
    const existing = await hotelRepo.find({ where: { name: In(names) } });
    if (existing.length > 0 && !force) {
      console.error(
        `Refusing to seed twice: ${existing.length} seed hotel(s) already exist ` +
          `(${existing.map((h) => h.name).join(', ')}). Re-run with --force to delete and re-import.`,
      );
      process.exit(1);
    }
    if (existing.length > 0 && force) {
      const ids = existing.map((h) => h.id);
      console.log(`--force: deleting previously seeded rows for ${existing.length} hotel(s)…`);
      const rooms = await roomRepo.find({ where: { hotelId: In(ids) } });
      if (rooms.length > 0) {
        await availabilityRepo.delete({ roomId: In(rooms.map((r) => r.id)) });
        await roomRepo.delete({ id: In(rooms.map((r) => r.id)) });
      }
      await hotelRepo.delete({ id: In(ids) });
    }

    // Hotels first — rooms resolve FKs through this map.
    const uuidBySeedId = new Map<string, string>();
    for (const row of hotelsSeed) {
      const saved = await hotelRepo.save(hotelRepo.create(mapHotel(row)));
      uuidBySeedId.set(row.hotel_id, saved.id);
      console.log(`Hotel "${row.name}" → ${saved.id} (status ${saved.status})`);
    }

    const roomUuidBySeedId = new Map<string, string>();
    for (const row of roomsSeed.rooms) {
      const saved = await roomRepo.save(
        roomRepo.create(mapRoom(row, resolveUuid(uuidBySeedId, row.hotel_id))),
      );
      roomUuidBySeedId.set(row.room_id, saved.id);
      console.log(
        `Room "${row.room_type}" at ${row.hotel_id} → ${saved.id} ` +
          `(PLACEHOLDER ₹${row.price_per_night}/night)`,
      );
    }

    let availabilityRows = 0;
    for (const row of roomsSeed.rooms) {
      const roomUuid = resolveUuid(roomUuidBySeedId, row.room_id);
      const values = availabilityRowsFor(roomUuid);
      await availabilityRepo.save(availabilityRepo.create(values));
      availabilityRows += values.length;
    }
    console.log(
      `Availability: ${availabilityRows} rows (5 rooms free per room type, next 60 days, base price)`,
    );
    console.log(
      'Hotel seed import done. PLACEHOLDER data — replace with real hotels before launch.',
    );
  } finally {
    await AppDataSource.destroy();
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
