/**
 * Admin panel (React) — Phase 1 approval dashboard + Phase 2 bookings
 * and commissions + Phase 3 payments, calls and pooled numbers +
 * Phase 4 call-log filters, reviews moderation, walk-in queue and
 * launch readiness + Phase 5 hotel approval queue, hotel bookings
 * and rooms manager + Phase 6 advanced admin (driver/guide
 * verification, remittance approvals, reports, disputes, notification
 * templates + budgets, analytics, handicrafts, offers)
 * (blueprint §8, §10, §19).
 *
 * Sign-in is the Phase 0 flow (POST /api/v1/auth/admin/login, email +
 * password + 2FA code). On success the JWT is stored in sessionStorage
 * (see api.ts) and sent as Authorization: Bearer on every admin call.
 * The dashboard is the super-admin approval work from blueprint §10:
 * approve/reject restaurant listings and menus.
 *
 * The Phase 0 static login page (admin/static/login.html) is untouched
 * and still served as before; this React app is the Phase 4 (Vite) panel
 * and is typechecked, not bundled, in Phase 1.
 */
import { useState } from 'react';
import type { FormEvent, ReactElement } from 'react';
import { ApiError, getStoredRole, isSignedIn, login, signOut } from './api';
import RestaurantQueue from './components/RestaurantQueue';
import MenuQueue from './components/MenuQueue';
import BookingsQueue from './components/BookingsQueue';
import HotelsQueue from './components/HotelsQueue';
import HotelBookingsQueue from './components/HotelBookingsQueue';
import RoomsManager from './components/RoomsManager';
import CommissionView from './components/CommissionView';
import DriverVerificationQueue from './components/DriverVerificationQueue';
import RemittanceApprovals from './components/RemittanceApprovals';
import ReportsView from './components/ReportsView';
import DisputesView from './components/DisputesView';
import NotificationTemplates from './components/NotificationTemplates';
import AnalyticsDashboard from './components/AnalyticsDashboard';
import HandicraftsQueue from './components/HandicraftsQueue';
import OffersManager from './components/OffersManager';
import PaymentsQueue from './components/PaymentsQueue';
import CallsLog from './components/CallsLog';
import PooledNumbersView from './components/PooledNumbersView';
import ReviewsModeration from './components/ReviewsModeration';
import WalkinQueue from './components/WalkinQueue';
import LaunchReadiness from './components/LaunchReadiness';
import { AddRestaurantForm, SettingsView, UsersList } from './components/AdminManage';
import { styles } from './styles';

/**
 * Sections (blueprint §19 admin sidebar). Super admin sees everything
 * built so far; restaurant admin sees only their own restaurant's
 * bookings, payments, calls, reviews, walk-ins, reports, disputes,
 * analytics and offers; hotel admin sees only their own hotel's
 * bookings and rooms (§19: hotel admin sees only their own hotel's
 * data). Launch readiness, driver/guide verification, remittance
 * approvals, notification templates and handicrafts are super admin
 * only. Users / Companies are later-phase screens — no dead sidebar
 * entries for them yet.
 */
type Section = 'restaurants' | 'menus' | 'bookings' | 'hotels' | 'hotel-bookings' | 'rooms' | 'commissions' | 'remittances' | 'payments' | 'calls' | 'numbers' | 'reviews' | 'walkins' | 'launch' | 'drivers' | 'reports' | 'disputes' | 'templates' | 'analytics' | 'handicrafts' | 'offers' | 'users' | 'settings';

const SUPER_ADMIN_SECTIONS: { key: Section; label: string }[] = [
  { key: 'restaurants', label: 'Restaurants' },
  { key: 'hotels', label: 'Hotels' },
  { key: 'menus', label: 'Menus' },
  { key: 'bookings', label: 'Bookings' },
  { key: 'hotel-bookings', label: 'Hotel bookings' },
  { key: 'rooms', label: 'Rooms' },
  { key: 'payments', label: 'Payments' },
  { key: 'calls', label: 'Calls' },
  { key: 'reviews', label: 'Reviews' },
  { key: 'walkins', label: 'Walk-ins' },
  { key: 'numbers', label: 'Pooled numbers' },
  { key: 'commissions', label: 'Commissions' },
  { key: 'remittances', label: 'Remittances' },
  { key: 'drivers', label: 'Drivers & guides' },
  { key: 'reports', label: 'Reports' },
  { key: 'disputes', label: 'Disputes' },
  { key: 'templates', label: 'Notifications' },
  { key: 'analytics', label: 'Analytics' },
  { key: 'handicrafts', label: 'Handicrafts' },
  { key: 'offers', label: 'Offers' },
  { key: 'users', label: 'Users' },
  { key: 'settings', label: 'Settings' },
  { key: 'launch', label: 'Launch readiness' },
];

const RESTAURANT_ADMIN_SECTIONS: { key: Section; label: string }[] = [
  { key: 'bookings', label: 'Bookings' },
  { key: 'payments', label: 'Payments' },
  { key: 'calls', label: 'Calls' },
  { key: 'reviews', label: 'Reviews' },
  { key: 'walkins', label: 'Walk-ins' },
  { key: 'reports', label: 'Reports' },
  { key: 'disputes', label: 'Disputes' },
  { key: 'analytics', label: 'Analytics' },
  { key: 'offers', label: 'Offers' },
];

const HOTEL_ADMIN_SECTIONS: { key: Section; label: string }[] = [
  { key: 'hotel-bookings', label: 'Hotel bookings' },
  { key: 'rooms', label: 'Rooms' },
];

function defaultSection(role: string | null): Section {
  if (role === 'super_admin') return 'restaurants';
  if (role === 'hotel_admin') return 'hotel-bookings';
  return 'bookings';
}

export default function App(): ReactElement {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [totpCode, setTotpCode] = useState('');
  const [message, setMessage] = useState('');
  const [signedIn, setSignedIn] = useState(isSignedIn());
  const [role, setRole] = useState<string | null>(getStoredRole());
  const [section, setSection] = useState<Section>(() => defaultSection(getStoredRole()));
  const [signingIn, setSigningIn] = useState(false);
  const isSuperAdmin = role === 'super_admin';
  const isHotelAdmin = role === 'hotel_admin';
  const sections = isSuperAdmin
    ? SUPER_ADMIN_SECTIONS
    : isHotelAdmin
      ? HOTEL_ADMIN_SECTIONS
      : RESTAURANT_ADMIN_SECTIONS;

  async function onSubmit(event: FormEvent): Promise<void> {
    event.preventDefault();
    setSigningIn(true);
    setMessage('');
    try {
      const result = await login(email, password, totpCode);
      setRole(result.role);
      setSignedIn(true);
      setSection(defaultSection(result.role));
      setMessage(`Signed in as ${result.role}`);
    } catch (error) {
      setMessage(error instanceof ApiError ? error.message : 'Sign-in failed');
    } finally {
      setSigningIn(false);
    }
  }

  function onSignOut(): void {
    signOut();
    setSignedIn(false);
    setRole(null);
    setSection('bookings');
    setEmail('');
    setPassword('');
    setTotpCode('');
    setMessage('Signed out.');
  }

  if (!signedIn) {
    return (
      <main style={{ maxWidth: 360, margin: '10vh auto', fontFamily: 'system-ui, sans-serif' }}>
        <h1 style={{ fontFamily: 'Georgia, serif', color: '#002E50' }}>SPG Hospitality</h1>
        <p>Super Admin — sign in</p>
        <form onSubmit={onSubmit}>
          <label style={styles.label}>
            Email
            <input style={styles.input} type="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
          </label>
          <label style={styles.label}>
            Password
            <input style={styles.input} type="password" value={password} onChange={(e) => setPassword(e.target.value)} required />
          </label>
          <label style={styles.label}>
            2FA code
            <input style={styles.input} value={totpCode} onChange={(e) => setTotpCode(e.target.value)} required />
          </label>
          <div style={styles.row}>
            <button type="submit" style={signingIn ? styles.buttonDisabled : styles.button} disabled={signingIn}>
              {signingIn ? 'Signing in…' : 'Sign in'}
            </button>
          </div>
        </form>
        <p>{message}</p>
      </main>
    );
  }

  return (
    <main style={styles.page}>
      <div style={styles.header}>
        <div>
          <h1 style={styles.title}>SPG Hospitality — Admin</h1>
          <p style={styles.sub}>
            {isSuperAdmin ? 'Super admin' : isHotelAdmin ? 'Hotel admin' : 'Restaurant admin'}
            {role ? ` · signed in as ${role}` : ''}
          </p>
        </div>
        <button type="button" style={styles.buttonSecondary} onClick={onSignOut}>
          Sign out
        </button>
      </div>

      {message ? <p style={styles.ok}>{message}</p> : null}

      <div style={styles.tabs} role="tablist" aria-label="Admin sections">
        {sections.map((item) => (
          <button
            key={item.key}
            type="button"
            role="tab"
            aria-selected={section === item.key}
            style={section === item.key ? styles.tabActive : styles.tab}
            onClick={() => {
              setSection(item.key);
              setMessage('');
            }}
          >
            {item.label}
          </button>
        ))}
      </div>

      {section === 'users' ? (
        <UsersList />
      ) : section === 'settings' ? (
        <SettingsView />
      ) : section === 'restaurants' ? (
        <>
          <AddRestaurantForm />
          <RestaurantQueue />
        </>
      ) : section === 'hotels' ? (
        <HotelsQueue />
      ) : section === 'menus' ? (
        <MenuQueue />
      ) : section === 'bookings' ? (
        <BookingsQueue isSuperAdmin={isSuperAdmin} />
      ) : section === 'hotel-bookings' ? (
        <HotelBookingsQueue isSuperAdmin={isSuperAdmin} />
      ) : section === 'rooms' ? (
        <RoomsManager isSuperAdmin={isSuperAdmin} />
      ) : section === 'payments' ? (
        <PaymentsQueue isSuperAdmin={isSuperAdmin} />
      ) : section === 'calls' ? (
        <CallsLog isSuperAdmin={isSuperAdmin} />
      ) : section === 'reviews' ? (
        <ReviewsModeration isSuperAdmin={isSuperAdmin} />
      ) : section === 'walkins' ? (
        <WalkinQueue isSuperAdmin={isSuperAdmin} />
      ) : section === 'launch' ? (
        <LaunchReadiness />
      ) : section === 'numbers' ? (
        <PooledNumbersView />
      ) : section === 'commissions' ? (
        <CommissionView initialTab="commissions" />
      ) : section === 'remittances' ? (
        <RemittanceApprovals />
      ) : section === 'drivers' ? (
        <DriverVerificationQueue />
      ) : section === 'reports' ? (
        <ReportsView isSuperAdmin={isSuperAdmin} />
      ) : section === 'disputes' ? (
        <DisputesView isSuperAdmin={isSuperAdmin} />
      ) : section === 'templates' ? (
        <NotificationTemplates />
      ) : section === 'analytics' ? (
        <AnalyticsDashboard isSuperAdmin={isSuperAdmin} />
      ) : section === 'handicrafts' ? (
        <HandicraftsQueue />
      ) : (
        <OffersManager isSuperAdmin={isSuperAdmin} />
      )}
    </main>
  );
}
