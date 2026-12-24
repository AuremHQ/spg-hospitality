/**
 * Admin manage screens (super admin): add a restaurant with menu items
 * and its payment QR, see every user, and change settings.
 */
import { useCallback, useEffect, useState } from 'react';
import type { FormEvent, ReactElement } from 'react';
import {
  ApiError,
  createMenuItem,
  createRestaurant,
  getCommissionSettings,
  listAllUsers,
  updateCommissionSettings,
} from '../api';
import type { AdminUser } from '../api';
import { styles } from '../styles';

function errText(err: unknown, fallback: string): string {
  return err instanceof ApiError ? err.message : fallback;
}

export function AddRestaurantForm(): ReactElement {
  const [name, setName] = useState('');
  const [address, setAddress] = useState('');
  const [cuisine, setCuisine] = useState('');
  const [priceForTwo, setPriceForTwo] = useState('');
  const [phone, setPhone] = useState('');
  const [qrImageUrl, setQrImageUrl] = useState('');
  const [dishName, setDishName] = useState('');
  const [dishPrice, setDishPrice] = useState('');
  const [veg, setVeg] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  async function onSubmit(event: FormEvent): Promise<void> {
    event.preventDefault();
    setBusy(true);
    setNotice('');
    setError('');
    try {
      const restaurant = await createRestaurant({
        name: name.trim(),
        address: address.trim(),
        cuisine: cuisine.trim() || undefined,
        priceForTwo: priceForTwo ? Number(priceForTwo) : undefined,
        phone: phone.trim() || undefined,
        qrImageUrl: qrImageUrl.trim() || undefined,
      });
      if (dishName.trim() && dishPrice) {
        await createMenuItem(restaurant.id, {
          name: dishName.trim(),
          price: Number(dishPrice),
          veg,
        });
      }
      setNotice(`"${restaurant.name}" is live in the app now.`);
      setName('');
      setAddress('');
      setCuisine('');
      setPriceForTwo('');
      setPhone('');
      setQrImageUrl('');
      setDishName('');
      setDishPrice('');
    } catch (err) {
      setError(errText(err, 'Could not add the restaurant'));
    } finally {
      setBusy(false);
    }
  }

  return (
    <section style={styles.card}>
      <h3 style={styles.cardTitle}>Add a restaurant</h3>
      <p style={styles.muted}>
        It goes live in the app straight away. Payment QR is the
        restaurant&apos;s own UPI QR image link — money goes direct to them.
      </p>
      {notice ? <p style={styles.ok}>{notice}</p> : null}
      {error ? <p style={styles.error}>{error}</p> : null}
      <form onSubmit={onSubmit}>
        <label style={styles.label}>Restaurant name
          <input style={styles.input} value={name} onChange={(e) => setName(e.target.value)} required />
        </label>
        <label style={styles.label}>Address
          <input style={styles.input} value={address} onChange={(e) => setAddress(e.target.value)} required />
        </label>
        <label style={styles.label}>Cuisine
          <input style={styles.input} value={cuisine} onChange={(e) => setCuisine(e.target.value)} placeholder="North Indian, Mughlai" />
        </label>
        <label style={styles.label}>Price for two (₹)
          <input style={styles.input} type="number" min="0" value={priceForTwo} onChange={(e) => setPriceForTwo(e.target.value)} />
        </label>
        <label style={styles.label}>Phone
          <input style={styles.input} value={phone} onChange={(e) => setPhone(e.target.value)} maxLength={15} />
        </label>
        <label style={styles.label}>Payment QR image link (https)
          <input style={styles.input} value={qrImageUrl} onChange={(e) => setQrImageUrl(e.target.value)} placeholder="https://…" />
        </label>
        <label style={styles.label}>First menu dish (optional)
          <input style={styles.input} value={dishName} onChange={(e) => setDishName(e.target.value)} placeholder="Butter Chicken" />
        </label>
        <label style={styles.label}>Dish price (₹)
          <input style={styles.input} type="number" min="0" value={dishPrice} onChange={(e) => setDishPrice(e.target.value)} />
        </label>
        <label style={styles.label}>
          <input type="checkbox" checked={veg} onChange={(e) => setVeg(e.target.checked)} /> Veg dish
        </label>
        <div style={styles.row}>
          <button type="submit" style={busy ? styles.buttonDisabled : styles.button} disabled={busy}>
            {busy ? 'Adding…' : 'Add restaurant — go live'}
          </button>
        </div>
      </form>
    </section>
  );
}

export function UsersList(): ReactElement {
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [role, setRole] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async (nextRole: string) => {
    setLoading(true);
    setError('');
    try {
      setUsers(await listAllUsers(nextRole || undefined));
    } catch (err) {
      setUsers([]);
      setError(errText(err, 'Could not load users'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load(role);
  }, [role, load]);

  return (
    <section>
      <div style={styles.tabs}>
        {['', 'customer', 'driver', 'guide', 'company', 'restaurant_admin', 'hotel_admin', 'super_admin'].map((r) => (
          <button
            key={r || 'all'}
            type="button"
            style={role === r ? styles.tabActive : styles.tab}
            onClick={() => setRole(r)}
          >
            {r === '' ? 'All users' : r === 'customer' ? 'Guests' : r.replace('_', ' ')}
          </button>
        ))}
      </div>
      {error ? <p style={styles.error}>{error}</p> : null}
      {loading ? (
        <p style={styles.muted}>Loading users…</p>
      ) : users.length === 0 ? (
        <div style={styles.empty}>No users here yet.</div>
      ) : (
        <ul style={styles.list}>
          {users.map((user) => (
            <li key={user.id} style={styles.card}>
              <h3 style={styles.cardTitle}>
                {user.name ?? 'Name not provided'}
                <span style={styles.badge}>{user.role}</span>
                <span style={styles.badge}>{user.status}</span>
              </h3>
              <p style={styles.muted}>
                {user.phone ?? 'No phone'}{user.email ? ` · ${user.email}` : ''}
              </p>
              <p style={styles.muted}>
                Joined {new Date(user.createdAt).toLocaleDateString()}
                {user.companyName ? ` · ${user.companyName}` : ''}
                {user.vehicleReg ? ` · ${user.vehicleReg}` : ''}
              </p>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

export function SettingsView(): ReactElement {
  const [rate, setRate] = useState('');
  const [period, setPeriod] = useState('weekly');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    void (async () => {
      try {
        const settings = await getCommissionSettings();
        setRate(String(settings.rate ?? ''));
        if (settings.remittancePeriod) setPeriod(settings.remittancePeriod);
      } catch (err) {
        setError(errText(err, 'Could not load settings'));
      }
    })();
  }, []);

  async function onSubmit(event: FormEvent): Promise<void> {
    event.preventDefault();
    setBusy(true);
    setNotice('');
    setError('');
    try {
      const saved = await updateCommissionSettings({
        rate: rate ? Number(rate) : undefined,
        remittancePeriod: period,
      });
      setRate(String(saved.rate ?? ''));
      setNotice('Settings saved.');
    } catch (err) {
      setError(errText(err, 'Could not save settings'));
    } finally {
      setBusy(false);
    }
  }

  return (
    <section style={styles.card}>
      <h3 style={styles.cardTitle}>Settings</h3>
      <p style={styles.muted}>
        Commission is what drivers and guides remit to SPG (Model A).
        Restaurant payment stays direct to the restaurant QR — SPG never
        holds customer money.
      </p>
      {notice ? <p style={styles.ok}>{notice}</p> : null}
      {error ? <p style={styles.error}>{error}</p> : null}
      <form onSubmit={onSubmit}>
        <label style={styles.label}>Commission rate (% of driver/guide fee)
          <input style={styles.input} type="number" step="0.5" min="0" max="100" value={rate} onChange={(e) => setRate(e.target.value)} />
        </label>
        <label style={styles.label}>Remittance period
          <select style={styles.input} value={period} onChange={(e) => setPeriod(e.target.value)}>
            <option value="weekly">Weekly</option>
            <option value="monthly">Monthly</option>
          </select>
        </label>
        <div style={styles.row}>
          <button type="submit" style={busy ? styles.buttonDisabled : styles.button} disabled={busy}>
            {busy ? 'Saving…' : 'Save settings'}
          </button>
        </div>
      </form>
      <p style={styles.muted}>
        More settings live in their own sections: Notifications (message
        templates and budgets), Offers, Pooled numbers, Launch readiness.
      </p>
    </section>
  );
}
