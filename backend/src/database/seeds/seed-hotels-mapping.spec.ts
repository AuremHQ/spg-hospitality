import {
  SEED_AVAILABILITY_DAYS,
  SEED_ROOMS_FREE,
  availabilityRowsFor,
  mapHotel,
  mapRoom,
} from './seed-hotels-mapping';

describe('seed-hotels-mapping', () => {
  it('maps a seed hotel to hotel values', () => {
    const values = mapHotel({
      hotel_id: 'seed-hotel-cp',
      name: 'PLACEHOLDER Hotel — Connaught Place',
      address: 'Connaught Place, New Delhi 110001',
      latitude: null,
      longitude: null,
      star_rating: 4,
      check_in_time: '14:00',
      check_out_time: '11:00',
      amenities: { wifi: true },
      policies: { cancellation: { freeUntilDaysBefore: 2 } },
      photos: [],
      status: 'approved',
    });
    expect(values.name).toBe('PLACEHOLDER Hotel — Connaught Place');
    expect(values.starRating).toBe(4);
    expect(values.latitude).toBeUndefined();
    expect(values.status).toBe('approved');
  });

  it('maps a seed room to room values with the resolved hotel uuid', () => {
    const values = mapRoom(
      {
        room_id: 'seed-room-cp-standard',
        hotel_id: 'seed-hotel-cp',
        room_type: 'Standard',
        size_sqft: 280,
        bed_type: 'Queen',
        max_guests: 2,
        price_per_night: 4999,
        photos: [],
      },
      'uuid-hotel-cp',
    );
    expect(values.hotelId).toBe('uuid-hotel-cp');
    expect(values.pricePerNight).toBe(4999);
    expect(values.maxGuests).toBe(2);
  });

  it('generates 60 days of availability, 5 rooms free, base price', () => {
    const rows = availabilityRowsFor('uuid-room', new Date('2027-01-01T00:00:00Z'));
    expect(rows).toHaveLength(SEED_AVAILABILITY_DAYS);
    expect(rows[0]).toEqual({
      roomId: 'uuid-room',
      date: '2027-01-01',
      roomsFree: SEED_ROOMS_FREE,
    });
    expect(rows[59].date).toBe('2027-03-01');
    expect(rows.every((r) => r.priceForDate === undefined)).toBe(true);
  });
});
