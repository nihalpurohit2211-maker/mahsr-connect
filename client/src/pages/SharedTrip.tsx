import { useEffect, useState } from 'react';
import { ApiError, api } from '../services/api';
import Icon from '../components/Icon';

interface SharedLeg {
  legIndex: number;
  serviceId: string;
  fromStation: string;
  toStation: string;
  dep: string;
  arr: string;
  coach: string;
  seat: string;
  platform?: number | null;
  zone?: string | null;
  classId?: string | null;
}

interface SharedTripData {
  readOnly: boolean;
  tripId: string;
  date: string;
  status: string;
  passengerCount: number;
  service: { id: string; name: string; railType: string } | null;
  platform: number;
  zone: string;
  delayMinutes: number;
  revision: number;
  legs: SharedLeg[];
  sharedAt: number;
  expiresAt: number;
}

function formatDateTime(ts?: number): string {
  if (!ts) return '—';
  try {
    return new Date(ts).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' });
  } catch {
    return String(ts);
  }
}

export interface SharedTripProps {
  token: string;
  navigate?: (to: string) => void;
}

export default function SharedTrip({ token, navigate }: SharedTripProps) {
  const [data, setData] = useState<SharedTripData | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorStatus, setErrorStatus] = useState<number | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setErrorStatus(null);
    setErrorMsg(null);

    api
      .sharedTrip(token)
      .then((res) => {
        if (!active) return;
        setData(res as SharedTripData);
      })
      .catch((err) => {
        if (!active) return;
        if (err instanceof ApiError) {
          setErrorStatus(err.status);
          setErrorMsg(err.message);
        } else {
          setErrorStatus(500);
          setErrorMsg('Unable to load shared itinerary.');
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [token]);

  const goHome = () => {
    if (navigate) {
      navigate('/');
    } else if (typeof window !== 'undefined') {
      window.location.assign('/');
    }
  };

  if (loading) {
    return (
      <div className="account-page" style={{ maxWidth: '760px', margin: '0 auto', padding: '24px 16px' }}>
        <div
          className="card"
          style={{
            padding: '24px',
            borderRadius: 'var(--radius)',
            border: '1px solid var(--border)',
            background: 'var(--panel)',
          }}
        >
          <p style={{ margin: 0, color: 'var(--muted)' }}>Loading shared itinerary…</p>
        </div>
      </div>
    );
  }

  if (errorMsg) {
    const isGone = errorStatus === 410;
    const isNotFound = errorStatus === 404;
    return (
      <div className="account-page" style={{ maxWidth: '760px', margin: '0 auto', padding: '24px 16px' }}>
        <div
          className="card"
          role="alert"
          style={{
            padding: '24px',
            borderRadius: 'var(--radius)',
            border: '1px solid var(--border)',
            background: 'var(--panel)',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '10px' }}>
            <Icon name="alert" size={22} />
            <h1 style={{ margin: 0, fontSize: '1.25rem', color: 'var(--ink)' }}>
              {isGone
                ? 'Share link expired or revoked'
                : isNotFound
                  ? 'Share link not found'
                  : 'Unable to open shared trip'}
            </h1>
          </div>
          <p style={{ margin: '0 0 16px', color: 'var(--muted)', fontSize: '0.95rem' }}>
            {isGone
              ? `This family share link is no longer active (${errorMsg}). Ask the traveler for a new link if you still need live updates.`
              : errorMsg}
          </p>
          <button
            type="button"
            className="btn"
            style={{ minHeight: '44px', borderRadius: 'var(--radius-sm)' }}
            onClick={goHome}
          >
            Go to MAHSR Connect
          </button>
        </div>
      </div>
    );
  }

  if (!data) return null;

  return (
    <div className="account-page" style={{ maxWidth: '760px', margin: '0 auto', padding: '24px 16px' }}>
      <header
        className="card"
        style={{
          padding: '20px',
          marginBottom: '16px',
          borderRadius: 'var(--radius)',
          border: '1px solid var(--border)',
          background: 'var(--panel)',
        }}
      >
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '12px',
            flexWrap: 'wrap',
            marginBottom: '8px',
          }}
        >
          <span
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              padding: '4px 8px',
              borderRadius: 'var(--radius-sm)',
              border: '1px solid var(--border)',
              background: 'var(--bg-soft)',
              color: 'var(--ink)',
              fontSize: '0.8rem',
              fontWeight: 600,
            }}
          >
            <Icon name="shield" size={14} />
            Read-only shared itinerary
          </span>
          <span style={{ fontSize: '0.82rem', color: 'var(--muted)' }}>
            Expires {formatDateTime(data.expiresAt)}
          </span>
        </div>

        <h1 style={{ margin: '0 0 4px', fontSize: '1.35rem', color: 'var(--ink)' }}>
          Trip {data.tripId}
        </h1>
        <p style={{ margin: 0, color: 'var(--muted)', fontSize: '0.9rem' }}>
          {data.date} · {data.service ? `${data.service.name} (${data.service.railType})` : 'Rail service'} ·{' '}
          {data.passengerCount} {data.passengerCount === 1 ? 'passenger' : 'passengers'} · Status:{' '}
          <strong style={{ color: 'var(--ink)' }}>{data.status}</strong>
        </p>

        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))',
            gap: '10px',
            marginTop: '14px',
          }}
        >
          <div
            style={{
              padding: '10px 12px',
              borderRadius: 'var(--radius-md)',
              border: '1px solid var(--border)',
              background: 'var(--bg-soft)',
            }}
          >
            <div style={{ fontSize: '0.78rem', color: 'var(--muted)' }}>Platform</div>
            <div style={{ fontSize: '1.1rem', fontWeight: 700, color: 'var(--ink)' }}>
              Platform {data.platform}
            </div>
          </div>
          <div
            style={{
              padding: '10px 12px',
              borderRadius: 'var(--radius-md)',
              border: '1px solid var(--border)',
              background: 'var(--bg-soft)',
            }}
          >
            <div style={{ fontSize: '0.78rem', color: 'var(--muted)' }}>Boarding zone</div>
            <div style={{ fontSize: '1.1rem', fontWeight: 700, color: 'var(--ink)' }}>
              {data.zone}
            </div>
          </div>
          <div
            style={{
              padding: '10px 12px',
              borderRadius: 'var(--radius-md)',
              border: '1px solid var(--border)',
              background: 'var(--bg-soft)',
            }}
          >
            <div style={{ fontSize: '0.78rem', color: 'var(--muted)' }}>Schedule</div>
            <div
              style={{
                fontSize: '1.1rem',
                fontWeight: 700,
                color: data.delayMinutes > 0 ? 'var(--warning)' : 'var(--positive)',
              }}
            >
              {data.delayMinutes > 0 ? `+${data.delayMinutes} min delay` : 'On time'}
            </div>
          </div>
        </div>
      </header>

      <section
        className="card"
        aria-labelledby="shared-legs-heading"
        style={{
          padding: '20px',
          borderRadius: 'var(--radius)',
          border: '1px solid var(--border)',
          background: 'var(--panel)',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '12px' }}>
          <Icon name="train" size={20} />
          <h2 id="shared-legs-heading" style={{ margin: 0, fontSize: '1.05rem', color: 'var(--ink)' }}>
            Journey legs
          </h2>
        </div>

        <ul
          style={{
            listStyle: 'none',
            margin: 0,
            padding: 0,
            display: 'flex',
            flexDirection: 'column',
            gap: '10px',
          }}
        >
          {data.legs.map((leg) => (
            <li
              key={leg.legIndex}
              style={{
                padding: '12px',
                borderRadius: 'var(--radius-md)',
                border: '1px solid var(--border)',
                background: 'var(--bg-soft)',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                gap: '12px',
                flexWrap: 'wrap',
              }}
            >
              <div>
                <div style={{ fontWeight: 700, color: 'var(--ink)', fontSize: '0.98rem' }}>
                  {leg.fromStation} → {leg.toStation}
                </div>
                <div style={{ fontSize: '0.86rem', color: 'var(--muted)', marginTop: '2px' }}>
                  Service {leg.serviceId} · {leg.dep} – {leg.arr}
                </div>
              </div>
              <div style={{ textAlign: 'right', fontSize: '0.86rem', color: 'var(--ink)' }}>
                <div>
                  Coach <strong>{leg.coach}</strong> · Seat <strong>{leg.seat}</strong>
                  {leg.classId ? ` (${leg.classId})` : ''}
                </div>
                <div style={{ color: 'var(--muted)' }}>
                  Platform {leg.platform ?? data.platform} · {leg.zone || data.zone}
                </div>
              </div>
            </li>
          ))}
        </ul>

        <p style={{ margin: '14px 0 0', fontSize: '0.8rem', color: 'var(--muted)' }}>
          Shared {formatDateTime(data.sharedAt)}. Personal phone numbers, payment details, and
          accessibility profiles are never exposed on shared links.
        </p>
      </section>
    </div>
  );
}
