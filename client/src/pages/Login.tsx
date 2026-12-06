import "./booking.css";
import { useState } from 'react';
import { useApp } from '../context/AppContext';
import Icon from '../components/Icon';

export interface LoginProps {
  navigate: (to: string) => void;
}

const DEMO_ADDRESS_KEY = 'mahsr_demo_address';

const PRESET_ACCOUNTS = [
  {
    name: 'Aarav Mehta',
    email: 'aarav.mehta@gmail.com',
    address: '14, Tarapur Rd, Boisar West, Palghar 401501',
    note: 'Sample account · starts with one prebooked journey',
  },
  {
    name: 'Priya Sharma',
    email: 'priya.sharma@gmail.com',
    address: 'B-204, Navrangpura, Ahmedabad 380009',
    note: 'Starts with an empty dashboard · Surat–Ahmedabad',
  },
  {
    name: 'Rohan Desai',
    email: 'rohan.desai@gmail.com',
    address: '702, Bandra Kurla Complex, Mumbai 400051',
    note: 'Starts with an empty dashboard · business traveller',
  },
];

function readSavedDemoAddress(): string {
  try {
    return localStorage.getItem(DEMO_ADDRESS_KEY) || '';
  } catch {
    return '';
  }
}

function persistDemoAddress(address?: string): string | undefined {
  const trimmed = address?.trim();
  try {
    if (trimmed) {
      localStorage.setItem(DEMO_ADDRESS_KEY, trimmed);
    } else {
      localStorage.removeItem(DEMO_ADDRESS_KEY);
    }
  } catch {
    // ignore storage errors
  }
  return trimmed || undefined;
}

export default function Login({ navigate }: LoginProps) {
  const { user, signInDemoGoogle, signOut, activeTripId } = useApp();
  const [customName, setCustomName] = useState('');
  const [customEmail, setCustomEmail] = useState('');
  const [customAddress, setCustomAddress] = useState('');

  const params = new URLSearchParams(window.location.search);
  const returnTo = params.get('next') || (activeTripId ? `/trip/${activeTripId}` : '/search');
  const savedAddress =
    (user as { address?: string } | null)?.address || (user ? readSavedDemoAddress() : '');

  const signInWithProfile = (name: string, email: string, address?: string) => {
    const cleanAddress = persistDemoAddress(address);
    const profile: { name: string; email: string; picture?: string; address?: string } = {
      name,
      email,
      ...(cleanAddress ? { address: cleanAddress } : {}),
    };
    signInDemoGoogle(profile);
    navigate(returnTo);
  };

  const handlePreset = (name: string, email: string, address: string) => {
    signInWithProfile(name, email, address);
  };

  const handleCustomSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!customName.trim() || !customEmail.trim()) return;
    signInWithProfile(customName.trim(), customEmail.trim(), customAddress);
  };

  const handleSignOut = () => {
    persistDemoAddress(undefined);
    signOut();
  };

  return (
    <div className="wrap booking-page booking-login">
      <div className="booking-login-intro">
        <header className="booking-heading">
          <h1>Demo session profile</h1>
          <p>Choose a local demo passenger profile to prefill passenger details and keep your trip history on this browser.</p>
        </header>
        <p className="status warn booking-login-notice">
          <Icon name="shield" size={16} />{' '}
          <strong>Local demo session only.</strong> No real Google OAuth, password, or external account authentication is performed.
        </p>
        <img className="booking-login-art" src="/art/boisar-platform.jpg" alt="Boisar station platform" />
      </div>

      {user ? (
        <section className="booking-panel booking-login-current" aria-labelledby="login-account-title">
          <div className="booking-section">
            <div className="booking-profile">
              <span className="booking-avatar" aria-hidden="true">{user.initials}</span>
              <div>
                <h2 id="login-account-title">{user.name}</h2>
                <p>{user.email} · Local Demo Profile</p>
                {savedAddress && (
                  <p>
                    <Icon name="location" size={14} /> <strong>Home / Pickup:</strong> {savedAddress}
                  </p>
                )}
              </div>
            </div>
          </div>
          <div className="booking-section booking-actions">
            <button type="button" className="btn" onClick={() => navigate(returnTo)}>
              Continue to app
            </button>
            <button type="button" className="btn-outline" onClick={handleSignOut}>
              Sign out
            </button>
          </div>
        </section>
      ) : (
        <section className="booking-panel" aria-label="Demo sign-in options">
          <div className="booking-section">
            <div className="booking-section-heading">
              <h2>Choose a demo account</h2>
            </div>
            <div className="booking-accounts">
              {PRESET_ACCOUNTS.map((account) => (
                <button
                  key={account.email}
                  type="button"
                  className="booking-choice booking-account"
                  onClick={() => handlePreset(account.name, account.email, account.address)}
                >
                  <span className="booking-avatar" aria-hidden="true">
                    {account.name.split(' ').map((part) => part[0]).join('')}
                  </span>
                  <span className="booking-account-copy">
                    <strong>{account.name}</strong>
                    <small>{account.email}</small>
                    <small>{account.address}</small>
                    <small>{account.note}</small>
                  </span>
                  <span className="booking-account-action">Sign in</span>
                </button>
              ))}
            </div>
          </div>

          <form className="booking-section booking-profile-form" onSubmit={handleCustomSubmit}>
            <div className="booking-section-heading"><h2>Use your own demo profile</h2></div>
            <div className="field">
              <label htmlFor="login-name">Full name</label>
              <input
                id="login-name"
                type="text"
                autoComplete="name"
                placeholder="e.g. Meera Patel"
                value={customName}
                required
                onChange={(event) => setCustomName(event.target.value)}
              />
            </div>
            <div className="field">
              <label htmlFor="login-email">Email address (local demo only)</label>
              <input
                id="login-email"
                type="email"
                autoComplete="email"
                placeholder="meera.patel@example.com"
                value={customEmail}
                required
                onChange={(event) => setCustomEmail(event.target.value)}
              />
            </div>
            <div className="field">
              <label htmlFor="login-address">Home / Pickup address (optional)</label>
              <input
                id="login-address"
                type="text"
                autoComplete="street-address"
                placeholder="e.g. 14, Tarapur Rd, Boisar West, Palghar 401501"
                value={customAddress}
                onChange={(event) => setCustomAddress(event.target.value)}
              />
            </div>
            <button type="submit" className="btn" disabled={!customName.trim() || !customEmail.trim()}>
              Continue with demo profile
            </button>
          </form>
        </section>
      )}
    </div>
  );
}
