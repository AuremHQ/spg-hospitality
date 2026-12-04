/**
 * Rooms manager (blueprint §8, §11, §19 hotel admin screens 2 and 3).
 * Room types CRUD — type, size, bed, max guests, price per night,
 * photos — plus availability per date (rooms free + price for that
 * date, one date or a date range; rooms free 0 blocks the date).
 *
 * Roles: hotel admin sees ONLY their own hotel — the panel calls
 * GET /hotels/me/rooms and the backend resolves "me" from the JWT
 * to that admin's hotel (see api.ts). Super admin picks a hotel
 * from the approved list, exactly like the bookings queue's
 * restaurant picker.
 *
 * The availability list shows the next 30 days for the selected
 * room type; dates with no row yet have no availability set — the
 * panel says so, never invents a rooms-free count.
 */
import { useCallback, useEffect, useState } from 'react';
import type { ReactElement } from 'react';
import {
  ApiError,
  createRoom,
  deleteRoom,
  listHotels,
  listRoomAvailability,
  listRooms,
  setRoomAvailability,
  setRoomAvailabilityRange,
  updateRoom,
} from '../api';
import type { CreateRoomInput, Hotel, Room, RoomAvailability, UpdateRoomInput } from '../types';
import {
  addDaysIso,
  formatDateLong,
  formatPrice,
  formatRoomsFree,
  parsePhotoUrls,
  sortAvailability,
  todayIsoDate,
} from '../format';
import { styles } from '../styles';

const AVAILABILITY_DAYS = 30;

export default function RoomsManager({ isSuperAdmin }: { isSuperAdmin: boolean }): ReactElement {
  const [hotels, setHotels] = useState<Hotel[]>([]);
  const [hotelScope, setHotelScope] = useState<string>('all');
  const [rooms, setRooms] = useState<Room[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [acting, setActing] = useState(false);

  // Room form state (add + edit share one form; editingId null = add).
  const [editingId, setEditingId] = useState<string | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [formRoomType, setFormRoomType] = useState('');
  const [formSizeSqft, setFormSizeSqft] = useState('');
  const [formBedType, setFormBedType] = useState('');
  const [formMaxGuests, setFormMaxGuests] = useState('2');
  const [formPricePerNight, setFormPricePerNight] = useState('');
  const [formPhotos, setFormPhotos] = useState('');

  // Availability state (per selected room type).
  const [selectedRoomId, setSelectedRoomId] = useState<string | null>(null);
  const [availability, setAvailability] = useState<RoomAvailability[]>([]);
  const [availabilityLoading, setAvailabilityLoading] = useState(false);
  const [availDate, setAvailDate] = useState(todayIsoDate());
  const [availToDate, setAvailToDate] = useState('');
  const [availRoomsFree, setAvailRoomsFree] = useState('1');
  const [availPrice, setAvailPrice] = useState('');

  const today = todayIsoDate();
  const hotelId = isSuperAdmin ? hotelScope : 'me';
  const selectedRoom = rooms.find((room) => room.id === selectedRoomId) ?? null;

  const loadRooms = useCallback(async (nextHotelId: string) => {
    setLoading(true);
    setError('');
    setSelectedRoomId(null);
    setAvailability([]);
    setFormOpen(false);
    setEditingId(null);
    try {
      setRooms(await listRooms(nextHotelId));
    } catch (err) {
      setRooms([]);
      setError(err instanceof ApiError ? err.message : 'Could not load rooms');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (isSuperAdmin && hotelScope === 'all') {
      setRooms([]);
      setLoading(false);
      return;
    }
    void loadRooms(hotelId);
  }, [hotelId, hotelScope, isSuperAdmin, loadRooms]);

  useEffect(() => {
    if (!isSuperAdmin) return;
    listHotels('approved')
      .then(setHotels)
      .catch(() => setHotels([]));
  }, [isSuperAdmin]);

  const loadAvailability = useCallback(async (nextHotelId: string, roomId: string) => {
    setAvailabilityLoading(true);
    setError('');
    try {
      const rows = await listRoomAvailability(nextHotelId, roomId, {
        from: today,
        to: addDaysIso(today, AVAILABILITY_DAYS - 1),
      });
      setAvailability(sortAvailability(rows));
    } catch (err) {
      setAvailability([]);
      setError(err instanceof ApiError ? err.message : 'Could not load availability');
    } finally {
      setAvailabilityLoading(false);
    }
  }, [today]);

  function pickRoom(roomId: string): void {
    setNotice('');
    setError('');
    setSelectedRoomId(roomId);
    setAvailDate(today);
    setAvailToDate('');
    setAvailRoomsFree('1');
    setAvailPrice('');
    void loadAvailability(hotelId, roomId);
  }

  function resetForm(): void {
    setFormRoomType('');
    setFormSizeSqft('');
    setFormBedType('');
    setFormMaxGuests('2');
    setFormPricePerNight('');
    setFormPhotos('');
  }

  function openAddForm(): void {
    setEditingId(null);
    resetForm();
    setFormOpen(true);
    setNotice('');
  }

  function openEditForm(room: Room): void {
    setEditingId(room.id);
    setFormRoomType(room.roomType);
    setFormSizeSqft(room.sizeSqft !== null && room.sizeSqft !== undefined ? String(room.sizeSqft) : '');
    setFormBedType(room.bedType ?? '');
    setFormMaxGuests(String(room.maxGuests));
    setFormPricePerNight(String(room.pricePerNight));
    setFormPhotos((room.photos ?? []).join('\n'));
    setFormOpen(true);
    setNotice('');
  }

  function onSaveRoom(): void {
    const maxGuests = Number(formMaxGuests);
    const pricePerNight = Number(formPricePerNight);
    const sizeSqft = formSizeSqft.trim() ? Number(formSizeSqft) : undefined;
    if (!formRoomType.trim()) {
      setError('Room type is required (e.g. Standard, Deluxe, Suite).');
      return;
    }
    if (!Number.isInteger(maxGuests) || maxGuests < 1) {
      setError('Max guests must be a whole number of at least 1.');
      return;
    }
    if (!Number.isFinite(pricePerNight) || pricePerNight < 0) {
      setError('Price per night must be a number of 0 or more.');
      return;
    }
    if (sizeSqft !== undefined && (!Number.isFinite(sizeSqft) || sizeSqft <= 0)) {
      setError('Size must be a positive number of sq ft, or left blank.');
      return;
    }
    const photos = parsePhotoUrls(formPhotos);
    setActing(true);
    setError('');
    const done = (): void => {
      setNotice(editingId ? `Room type "${formRoomType.trim()}" updated.` : `Room type "${formRoomType.trim()}" added.`);
      setFormOpen(false);
      setEditingId(null);
      resetForm();
      void loadRooms(hotelId);
    };
    if (editingId) {
      const input: UpdateRoomInput = {
        roomType: formRoomType.trim(),
        sizeSqft: sizeSqft ?? null,
        bedType: formBedType.trim() || null,
        maxGuests,
        pricePerNight,
        photos,
      };
      updateRoom(hotelId, editingId, input)
        .then(done)
        .catch((err: unknown) => {
          setError(err instanceof ApiError ? err.message : 'Could not update the room type');
        })
        .finally(() => setActing(false));
    } else {
      const input: CreateRoomInput = {
        roomType: formRoomType.trim(),
        sizeSqft,
        bedType: formBedType.trim() || undefined,
        maxGuests,
        pricePerNight,
        photos,
      };
      createRoom(hotelId, input)
        .then(done)
        .catch((err: unknown) => {
          setError(err instanceof ApiError ? err.message : 'Could not add the room type');
        })
        .finally(() => setActing(false));
    }
  }

  function onDeleteRoom(room: Room): void {
    if (!window.confirm(`Remove the "${room.roomType}" room type? Existing bookings for it are not changed.`)) return;
    setActing(true);
    setError('');
    deleteRoom(hotelId, room.id)
      .then(() => {
        setNotice(`Removed the "${room.roomType}" room type.`);
        if (selectedRoomId === room.id) {
          setSelectedRoomId(null);
          setAvailability([]);
        }
        return loadRooms(hotelId);
      })
      .catch((err: unknown) => {
        setError(err instanceof ApiError ? err.message : 'Could not remove the room type');
      })
      .finally(() => setActing(false));
  }

  function onSetAvailability(): void {
    if (!selectedRoom) return;
    const roomsFree = Number(availRoomsFree);
    const price = availPrice.trim() ? Number(availPrice) : undefined;
    if (!availDate) {
      setError('Pick a date first.');
      return;
    }
    if (!Number.isInteger(roomsFree) || roomsFree < 0) {
      setError('Rooms free must be a whole number of 0 or more — 0 blocks the date.');
      return;
    }
    if (price !== undefined && (!Number.isFinite(price) || price < 0)) {
      setError('Price for the date must be a number of 0 or more, or left blank for the base price.');
      return;
    }
    if (availToDate && availToDate < availDate) {
      setError('The end date must be on or after the start date.');
      return;
    }
    setActing(true);
    setError('');
    const done = (label: string): void => {
      setNotice(label);
      void loadAvailability(hotelId, selectedRoom.id);
    };
    if (availToDate && availToDate !== availDate) {
      setRoomAvailabilityRange(hotelId, selectedRoom.id, {
        from: availDate,
        to: availToDate,
        roomsFree,
        priceForDate: price,
      })
        .then(() => done(`Availability set for ${formatDateLong(availDate)} → ${formatDateLong(availToDate)}: ${roomsFree} free${price !== undefined ? ` at ${formatPrice(price)}` : ''}.`))
        .catch((err: unknown) => {
          setError(err instanceof ApiError ? err.message : 'Could not set availability');
        })
        .finally(() => setActing(false));
    } else {
      setRoomAvailability(hotelId, selectedRoom.id, { date: availDate, roomsFree, priceForDate: price })
        .then(() => done(`Availability set for ${formatDateLong(availDate)}: ${roomsFree} free${price !== undefined ? ` at ${formatPrice(price)}` : ''}.`))
        .catch((err: unknown) => {
          setError(err instanceof ApiError ? err.message : 'Could not set availability');
        })
        .finally(() => setActing(false));
    }
  }

  function availabilityFor(date: string): RoomAvailability | undefined {
    return availability.find((row) => row.date === date);
  }

  return (
    <section>
      {isSuperAdmin ? (
        <div style={styles.tabs} aria-label="Hotel filter">
          <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 14 }}>
            Hotel
            <select
              style={styles.input}
              value={hotelScope}
              onChange={(e) => {
                setHotelScope(e.target.value);
                setNotice('');
              }}
            >
              <option value="all">Pick a hotel…</option>
              {hotels.map((hotel) => (
                <option key={hotel.id} value={hotel.id}>
                  {hotel.name}
                </option>
              ))}
            </select>
          </label>
        </div>
      ) : null}

      {notice ? <p style={styles.ok}>{notice}</p> : null}
      {error ? (
        <p style={styles.error}>
          {error}{' '}
          <button type="button" style={styles.buttonSecondary} onClick={() => void loadRooms(hotelId)}>
            Retry
          </button>
        </p>
      ) : null}

      {isSuperAdmin && hotelScope === 'all' ? (
        <div style={styles.empty}>Pick a hotel above to manage its rooms and availability.</div>
      ) : loading ? (
        <p style={styles.muted}>Loading rooms…</p>
      ) : (
        <>
          <div style={styles.tabs}>
            <button type="button" style={styles.button} onClick={openAddForm}>
              Add room type
            </button>
            <button type="button" style={styles.buttonSecondary} onClick={() => void loadRooms(hotelId)} disabled={loading}>
              Refresh
            </button>
          </div>

          {formOpen ? (
            <div style={styles.detail}>
              <h3 style={styles.detailTitle}>{editingId ? 'Edit room type' : 'Add room type'}</h3>
              <label style={styles.label}>
                Room type
                <input style={styles.input} value={formRoomType} onChange={(e) => setFormRoomType(e.target.value)} placeholder="e.g. Deluxe" />
              </label>
              <label style={styles.label}>
                Size (sq ft, optional)
                <input
                  type="number"
                  min={1}
                  style={styles.input}
                  value={formSizeSqft}
                  onChange={(e) => setFormSizeSqft(e.target.value)}
                  placeholder="e.g. 320"
                />
              </label>
              <label style={styles.label}>
                Bed type (optional)
                <input style={styles.input} value={formBedType} onChange={(e) => setFormBedType(e.target.value)} placeholder="e.g. King" />
              </label>
              <label style={styles.label}>
                Max guests
                <input
                  type="number"
                  min={1}
                  style={styles.input}
                  value={formMaxGuests}
                  onChange={(e) => setFormMaxGuests(e.target.value)}
                />
              </label>
              <label style={styles.label}>
                Price per night (₹)
                <input
                  type="number"
                  min={0}
                  style={styles.input}
                  value={formPricePerNight}
                  onChange={(e) => setFormPricePerNight(e.target.value)}
                  placeholder="e.g. 4500"
                />
              </label>
              <label style={styles.label}>
                Photo URLs (one per line, optional)
                <textarea
                  style={styles.textarea}
                  value={formPhotos}
                  onChange={(e) => setFormPhotos(e.target.value)}
                  placeholder="https://…/room1.jpg"
                />
              </label>
              <div style={styles.row}>
                <button type="button" style={acting ? styles.buttonDisabled : styles.button} disabled={acting} onClick={onSaveRoom}>
                  {acting ? 'Working…' : editingId ? 'Save changes' : 'Add room type'}
                </button>
                <button
                  type="button"
                  style={styles.buttonSecondary}
                  disabled={acting}
                  onClick={() => {
                    setFormOpen(false);
                    setEditingId(null);
                    resetForm();
                  }}
                >
                  Cancel
                </button>
              </div>
            </div>
          ) : null}

          {rooms.length === 0 ? (
            <div style={styles.empty}>No room types yet. Add one to start taking hotel bookings.</div>
          ) : (
            <ul style={{ listStyle: 'none', padding: 0, margin: 0 }}>
              {rooms.map((room) => (
                <li key={room.id} style={styles.card}>
                  <h3 style={styles.cardTitle}>
                    {room.roomType}
                    <span style={styles.badge}>{formatPrice(room.pricePerNight)} / night</span>
                  </h3>
                  <p style={styles.muted}>
                    {room.sizeSqft ? `${room.sizeSqft} sq ft` : 'Size not recorded'}
                    {' · '}
                    {room.bedType ?? 'Bed type not recorded'}
                    {' · '}
                    Max {room.maxGuests} guest{room.maxGuests === 1 ? '' : 's'}
                  </p>
                  <p style={styles.muted}>
                    {(room.photos ?? []).length > 0
                      ? `${room.photos?.length} photo${(room.photos?.length ?? 0) === 1 ? '' : 's'}`
                      : 'No photos'}
                  </p>
                  <div style={styles.row}>
                    <button
                      type="button"
                      style={styles.buttonSecondary}
                      onClick={() => pickRoom(room.id)}
                    >
                      {selectedRoomId === room.id ? 'Hide availability' : 'Availability'}
                    </button>
                    <button type="button" style={styles.buttonSecondary} onClick={() => openEditForm(room)}>
                      Edit
                    </button>
                    <button type="button" style={acting ? styles.buttonDisabled : styles.buttonReject} disabled={acting} onClick={() => onDeleteRoom(room)}>
                      Remove
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}

          {selectedRoom ? (
            <div style={styles.detail}>
              <h3 style={styles.detailTitle}>Availability — {selectedRoom.roomType}</h3>
              <p style={styles.muted}>
                Base price {formatPrice(selectedRoom.pricePerNight)} / night. Set rooms free and the price
                for a date (or a date range). Rooms free 0 blocks the date — for example, closed for
                renovation. A date with no row has no availability set yet.
              </p>
              <label style={styles.label}>
                From date
                <input type="date" style={styles.input} value={availDate} onChange={(e) => setAvailDate(e.target.value)} />
              </label>
              <label style={styles.label}>
                To date (optional — leave blank for one date)
                <input type="date" style={styles.input} value={availToDate} onChange={(e) => setAvailToDate(e.target.value)} />
              </label>
              <label style={styles.label}>
                Rooms free (0 = blocked)
                <input
                  type="number"
                  min={0}
                  style={styles.input}
                  value={availRoomsFree}
                  onChange={(e) => setAvailRoomsFree(e.target.value)}
                />
              </label>
              <label style={styles.label}>
                Price for the date (₹, optional — blank = base price)
                <input
                  type="number"
                  min={0}
                  style={styles.input}
                  value={availPrice}
                  onChange={(e) => setAvailPrice(e.target.value)}
                  placeholder={`Base ${formatPrice(selectedRoom.pricePerNight)}`}
                />
              </label>
              <div style={styles.row}>
                <button type="button" style={acting ? styles.buttonDisabled : styles.button} disabled={acting} onClick={onSetAvailability}>
                  {acting ? 'Working…' : 'Set availability'}
                </button>
                <button
                  type="button"
                  style={styles.buttonSecondary}
                  onClick={() => void loadAvailability(hotelId, selectedRoom.id)}
                  disabled={availabilityLoading}
                >
                  Refresh
                </button>
              </div>

              {availabilityLoading ? (
                <p style={styles.muted}>Loading availability…</p>
              ) : (
                <ul style={{ ...styles.list, marginTop: 16 }}>
                  {Array.from({ length: AVAILABILITY_DAYS }, (_, i) => addDaysIso(today, i)).map((date) => {
                    const row = availabilityFor(date);
                    return (
                      <li key={date} style={styles.listItem}>
                        {formatDateLong(date)} —{' '}
                        {row ? (
                          <>
                            {formatRoomsFree(row.roomsFree)}
                            {row.priceForDate !== null && row.priceForDate !== undefined ? ` · ${formatPrice(row.priceForDate)}` : ` · base ${formatPrice(selectedRoom.pricePerNight)}`}
                          </>
                        ) : (
                          'Availability not set'
                        )}
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          ) : null}
        </>
      )}
    </section>
  );
}
