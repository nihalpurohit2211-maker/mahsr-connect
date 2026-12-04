import { useState } from 'react';
import { useApp } from '../context/AppContext';

export interface LoginProps {
  navigate: (to: string) => void;
}

const PRESET_ACCOUNTS = [
  { name: 'Aarav Mehta', email: 'aarav.mehta@gmail.com', note: 'Frequent corridor commuter · Step-free preference' },
  { name: 'Priya Sharma', email: 'priya.sharma@gmail.com', note: 'Ladies quota · Surat–Ahmedabad' },
  { name: 'Rohan Desai', email: 'rohan.desai@gmail.com', note: 'Mumbai BKC–Ahmedabad business traveller' },
];

export default function Login({ navigate }: LoginProps) {
  const { user, signInDemoGoogle, signOut, activeTripId } = useApp();
  const [customName, setCustomName] = useState('');
  const [customEmail, setCustomEmail] = useState('');

  const params = new URLSearchParams(window.location.search);
  const returnTo = params.get('next') || (activeTripId ? `/trip/${activeTripId}` : '/search');

  const handlePreset = (name: string, email: string) => {
    signInDemoGoogle({ name, email });
    navigate(returnTo);
  };

  const handleCustomSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!customName.trim() || !customEmail.trim()) return;
    signInDemoGoogle({ name: customName.trim(), email: customEmail.trim() });
    navigate(returnTo);
  };

  return (
    <div className="wrap" style={{ maxWidth: 540 }}>
      <div className="eyebrow">PASSENGER ACCOUNT · DEMO</div>
      <h1>Sign in to MAHSR Connect</h1>
      <p style={{ color: 'var(--text-muted)', marginBottom: 18 }}>
        Simulated Google Sign-In auto-fills your passenger name at checkout and keeps your demo trip profile handy. No real Google credentials are requested or sent.
      </p>

      {user ? (
        <div className="card card-body" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <div
              aria-hidden="true"
              style={{
                width: 48,
                height: 48,
                borderRadius: '50%',
                background: 'var(--teal)',
                color: '#fff',
                display: 'grid',
                placeItems: 'center',
                fontWeight: 800,
                fontSize: 18,
              }}
            >
              {user.initials}
            </div>
            <div>
              <div style={{ fontWeight: 700, fontSize: 17 }}>{user.name}</div>
              <div style={{ fontSize: 13.5, color: 'var(--text-muted)' }}>{user.email} · Google Demo</div>
            </div>
          </div>

          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
            <button type="button" className="btn" onClick={() => navigate(returnTo)}>
              Continue to app →
            </button>
            <button type="button" className="btn-outline" onClick={signOut}>
              Sign out
            </button>
          </div>
        </div>
      ) : (
        <div className="card card-body" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true">
              <path fill="#4285F4" d="M23.5 12.3c0-.8-.1-1.6-.2-2.3H12v4.5h6.5c-.3 1.5-1.1 2.7-2.4 3.5v3h3.9c2.3-2.1 3.5-5.2 3.5-8.7z" />
              <path fill="#34A853" d="M12 24c3.2 0 6-1.1 8-3l-3.9-3c-1.1.7-2.5 1.2-4.1 1.2-3.1 0-5.8-2.1-6.7-5H1.3v3.1C3.3 21.3 7.4 24 12 24z" />
              <path fill="#FBBC05" d="M5.3 14.2c-.2-.7-.4-1.4-.4-2.2s.1-1.5.4-2.2V6.7H1.3C.5 8.3 0 10.1 0 12s.5 3.7 1.3 5.3l4-3.1z" />
              <path fill="#EA4335" d="M12 4.8c1.8 0 3.3.6 4.6 1.8l3.4-3.4C18 1.2 15.2 0 12 0 7.4 0 3.3 2.7 1.3 6.7l4 3.1c.9-2.9 3.6-5 6.7-5z" />
            </svg>
            <div>
              <h2 style={{ margin: 0, fontSize: 18 }}>Choose a Google Demo account</h2>
              <div style={{ fontSize: 12.5, color: 'var(--text-muted)' }}>Instant 1-tap demo authentication</div>
            </div>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {PRESET_ACCOUNTS.map((acc) => (
              <button
                key={acc.email}
                type="button"
                className="btn-outline"
                onClick={() => handlePreset(acc.name, acc.email)}
                style={{
                  width: '100%',
                  justifyContent: 'space-between',
                  textAlign: 'left',
                  padding: '10px 14px',
                  height: 'auto',
                  minHeight: 54,
                }}
              >
                <div>
                  <div style={{ fontWeight: 700, color: 'var(--navy)' }}>{acc.name}</div>
                  <div style={{ fontSize: 12.5, color: 'var(--text-muted)' }}>{acc.email} · {acc.note}</div>
                </div>
                <span style={{ color: 'var(--teal)', fontWeight: 700, fontSize: 13 }}>Sign in →</span>
              </button>
            ))}
          </div>

          <hr style={{ border: 0, borderTop: '1px solid var(--border)', margin: '2px 0' }} />

          <form onSubmit={handleCustomSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <div style={{ fontSize: 12.5, fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
              Or enter a custom demo profile
            </div>
            <div className="pair">
              <div className="field">
                <label htmlFor="login-name">Full name</label>
                <input
                  id="login-name"
                  type="text"
                  placeholder="e.g. Meera Patel"
                  value={customName}
                  onChange={(e) => setCustomName(e.target.value)}
                />
              </div>
              <div className="field">
                <label htmlFor="login-email">Gmail address</label>
                <input
                  id="login-email"
                  type="email"
                  placeholder="meera.patel@gmail.com"
                  value={customEmail}
                  onChange={(e) => setCustomEmail(e.target.value)}
                />
              </div>
            </div>
            <button
              type="submit"
              className="btn"
              disabled={!customName.trim() || !customEmail.trim()}
            >
              Continue with Google (Demo)
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
