import { useEffect, useState } from 'react';
import { ApiError, api } from '../services/api';
import type { ShareTokenResponse, TripSnapshot } from '../types/api';
import Icon from './Icon';

const OFFLINE_KIT_PREFIX = 'mahsr_offline_kit_';
const STALE_THRESHOLD_MS = 30 * 60 * 1000;

interface OfflineKitData {
  tripId: string;
  savedAt: number;
  date: string;
  status: string;
  platform: number;
  zone: string;
  delayMinutes: number;
  serviceId: string | null;
  legs: Array<{
    serviceId: string;
    from: string;
    to: string;
    dep: string;
    arr: string;
    coach: string;
    seat: string;
    platform?: number;
    zone?: string;
  }>;
  steps: string[];
  schematicSummary: string;
  contacts: string[];
  offlineBookingDisabled: boolean;
}

function readOfflineKit(tripId: string): OfflineKitData | null {
  try {
    const raw = localStorage.getItem(`${OFFLINE_KIT_PREFIX}${tripId}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as OfflineKitData;
    if (parsed && parsed.tripId === tripId && typeof parsed.savedAt === 'number') {
      return parsed;
    }
  } catch {
    // ignore storage errors
  }
  return null;
}

function formatDateTime(ts: number): string {
  try {
    return new Date(ts).toLocaleString([], {
      dateStyle: 'medium',
      timeStyle: 'short',
    });
  } catch {
    return String(ts);
  }
}

export interface ShareOfflineCardProps {
  tripId: string;
  trip?: TripSnapshot | null;
}

export default function ShareOfflineCard({ tripId, trip }: ShareOfflineCardProps) {
  const [share, setShare] = useState<ShareTokenResponse | null>(null);
  const [shareBusy, setShareBusy] = useState(false);
  const [shareError, setShareError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const [kit, setKit] = useState<OfflineKitData | null>(() => readOfflineKit(tripId));
  const [kitBusy, setKitBusy] = useState(false);
  const [kitStatus, setKitStatus] = useState<string | null>(null);

  useEffect(() => {
    setKit(readOfflineKit(tripId));
    setShare(null);
    setShareError(null);
    setCopied(false);
    setKitStatus(null);
  }, [tripId]);

  const handleCreateShare = async () => {
    setShareBusy(true);
    setShareError(null);
    setCopied(false);
    try {
      const res = await api.createShareToken(tripId);
      setShare(res);
    } catch (err) {
      setShareError(err instanceof ApiError ? err.message : 'Unable to create share link.');
    } finally {
      setShareBusy(false);
    }
  };

  const handleRevokeShare = async () => {
    setShareBusy(true);
    setShareError(null);
    try {
      await api.revokeShareToken(tripId);
      setShare((prev) => (prev ? { ...prev, revoked: true } : null));
    } catch (err) {
      setShareError(err instanceof ApiError ? err.message : 'Unable to revoke share link.');
    } finally {
      setShareBusy(false);
    }
  };

  const clientSharePath = share && !share.revoked ? `/shared/${share.token}` : '';
  const fullShareUrl =
    clientSharePath && typeof window !== 'undefined'
      ? `${window.location.origin}${clientSharePath}`
      : clientSharePath;

  const handleCopy = async () => {
    if (!fullShareUrl) return;
    try {
      await navigator.clipboard.writeText(fullShareUrl);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  };

  const handleSaveOfflineKit = async () => {
    setKitBusy(true);
    setKitStatus(null);
    try {
      const snapshot = trip && trip.tripId === tripId ? trip : await api.trip(tripId);
      const firstLeg = snapshot.legs[0];
      const origin = firstLeg?.from || firstLeg?.fromStation || 'origin';
      const nextKit: OfflineKitData = {
        tripId,
        savedAt: Date.now(),
        date: snapshot.date,
        status: snapshot.status,
        platform: snapshot.platform,
        zone: snapshot.zone,
        delayMinutes: snapshot.delayMinutes,
        serviceId: snapshot.service?.id || firstLeg?.serviceId || null,
        legs: snapshot.legs.map((leg) => ({
          serviceId: leg.serviceId,
          from: String(leg.from || leg.fromStation || ''),
          to: String(leg.to || leg.toStation || ''),
          dep: leg.dep || '',
          arr: leg.arr || '',
          coach: leg.coach,
          seat: leg.seat,
          platform: snapshot.platform,
          zone: snapshot.zone,
        })),
        steps: [
          `Arrive at ${origin} station at least 30 min before departure (${firstLeg?.dep || 'scheduled time'}).`,
          `Proceed through security to Platform ${snapshot.platform}, Boarding Zone ${snapshot.zone}.`,
          `Board Coach ${firstLeg?.coach || '—'}, Seat ${firstLeg?.seat || '—'}.`,
        ],
        schematicSummary: `Platform ${snapshot.platform} · Zone ${snapshot.zone} · Step-free lift access via Concourse`,
        contacts: ['Indian Railways Assistance: 139', 'RailMadad: railmadad.indianrailways.gov.in'],
        offlineBookingDisabled: true,
      };
      localStorage.setItem(`${OFFLINE_KIT_PREFIX}${tripId}`, JSON.stringify(nextKit));
      setKit(nextKit);
      setKitStatus('Offline journey kit saved to this device.');
    } catch (err) {
      setKitStatus(err instanceof ApiError ? err.message : 'Unable to save offline kit.');
    } finally {
      setKitBusy(false);
    }
  };

  const handleClearKit = () => {
    try {
      localStorage.removeItem(`${OFFLINE_KIT_PREFIX}${tripId}`);
    } catch {
      // ignore
    }
    setKit(null);
    setKitStatus('Offline journey kit removed from this device.');
  };

  const isStale = kit ? Date.now() - kit.savedAt > STALE_THRESHOLD_MS : false;

  return (
    <section
      className="card"
      aria-labelledby="share-offline-heading"
      style={{
        borderRadius: 'var(--radius)',
        border: '1px solid var(--border)',
        background: 'var(--panel)',
        padding: '16px',
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '12px' }}>
        <Icon name="shield" size={20} />
        <h2 id="share-offline-heading" style={{ margin: 0, fontSize: '1.05rem', color: 'var(--ink)' }}>
          Family share &amp; offline journey kit
        </h2>
      </div>

      {/* Revocable Family Share */}
      <div
        style={{
          paddingBottom: '14px',
          marginBottom: '14px',
          borderBottom: '1px solid var(--border)',
        }}
      >
        <h3 style={{ margin: '0 0 6px', fontSize: '0.94rem', color: 'var(--ink)' }}>
          Revocable family share link
        </h3>
        <p style={{ margin: '0 0 10px', fontSize: '0.86rem', color: 'var(--muted)' }}>
          Share a read-only minimal itinerary (route, times, platform, delay). Phone numbers,
          payment details, and accessibility profiles are excluded.
        </p>

        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
          <button
            type="button"
            className="btn"
            style={{ minHeight: '44px', borderRadius: 'var(--radius-sm)' }}
            onClick={handleCreateShare}
            disabled={shareBusy}
          >
            {share && !share.revoked ? 'Regenerate share link' : 'Create read-only share link'}
          </button>
          {share && !share.revoked && (
            <button
              type="button"
              className="btn-outline"
              style={{
                minHeight: '44px',
                borderRadius: 'var(--radius-sm)',
                color: 'var(--danger)',
                borderColor: 'var(--danger)',
              }}
              onClick={handleRevokeShare}
              disabled={shareBusy}
            >
              Revoke link
            </button>
          )}
        </div>

        {shareError && (
          <div
            role="alert"
            style={{
              marginTop: '10px',
              padding: '8px 10px',
              borderRadius: 'var(--radius-sm)',
              background: 'var(--danger-soft)',
              color: 'var(--danger)',
              fontSize: '0.86rem',
            }}
          >
            {shareError}
          </div>
        )}

        {share && !share.revoked && (
          <div
            style={{
              marginTop: '10px',
              padding: '10px 12px',
              borderRadius: 'var(--radius-md)',
              border: '1px solid var(--border)',
              background: 'var(--bg-soft)',
            }}
          >
            <div style={{ fontSize: '0.78rem', color: 'var(--muted)', marginBottom: '4px' }}>
              Active read-only link · Expires {formatDateTime(share.expiresAt)}
            </div>
            <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' }}>
              <code
                style={{
                  flex: '1 1 220px',
                  padding: '6px 8px',
                  borderRadius: 'var(--radius-sm)',
                  background: 'var(--panel)',
                  border: '1px solid var(--border)',
                  fontSize: '0.82rem',
                  color: 'var(--ink)',
                  wordBreak: 'break-all',
                }}
              >
                {fullShareUrl}
              </code>
              <button
                type="button"
                className="btn-outline"
                style={{ minHeight: '44px', borderRadius: 'var(--radius-sm)' }}
                onClick={handleCopy}
              >
                {copied ? 'Copied' : 'Copy link'}
              </button>
            </div>
          </div>
        )}

        {share && share.revoked && (
          <div
            role="status"
            style={{
              marginTop: '10px',
              padding: '8px 10px',
              borderRadius: 'var(--radius-sm)',
              background: 'var(--brand-amber-soft)',
              color: 'var(--warning)',
              fontSize: '0.86rem',
            }}
          >
            Share link revoked. Previous token will return HTTP 410 (Gone).
          </div>
        )}
      </div>

      {/* Offline Journey Kit */}
      <div>
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '8px',
            flexWrap: 'wrap',
            marginBottom: '6px',
          }}
        >
          <h3 style={{ margin: 0, fontSize: '0.94rem', color: 'var(--ink)' }}>
            Offline journey kit
          </h3>
          <span
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '4px',
              fontSize: '0.78rem',
              fontWeight: 600,
              color: 'var(--muted)',
            }}
          >
            <Icon name="ticket" size={14} />
            Local device storage
          </span>
        </div>

        <p style={{ margin: '0 0 10px', fontSize: '0.86rem', color: 'var(--muted)' }}>
          Save your ticket, boarding steps, and station schematic summary for offline viewing.
        </p>

        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '8px',
            padding: '8px 10px',
            marginBottom: '10px',
            borderRadius: 'var(--radius-sm)',
            border: '1px solid var(--border)',
            background: 'var(--bg-soft)',
            fontSize: '0.84rem',
            color: 'var(--ink)',
          }}
        >
          <Icon name="alert" size={16} />
          <span>Offline booking and seat changes are disabled without a live connection.</span>
        </div>

        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
          <button
            type="button"
            className="btn-outline"
            style={{ minHeight: '44px', borderRadius: 'var(--radius-sm)' }}
            onClick={handleSaveOfflineKit}
            disabled={kitBusy}
          >
            {kit ? 'Refresh offline kit' : 'Save offline kit'}
          </button>
          {kit && (
            <button
              type="button"
              className="btn-ghost"
              style={{ minHeight: '44px', borderRadius: 'var(--radius-sm)' }}
              onClick={handleClearKit}
            >
              Remove saved kit
            </button>
          )}
        </div>

        {kitStatus && (
          <p role="status" style={{ margin: '8px 0 0', fontSize: '0.84rem', color: 'var(--positive)' }}>
            {kitStatus}
          </p>
        )}

        {kit && (
          <div
            style={{
              marginTop: '12px',
              padding: '12px',
              borderRadius: 'var(--radius-md)',
              border: '1px solid var(--border)',
              background: 'var(--bg-soft)',
              fontSize: '0.85rem',
            }}
          >
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                gap: '8px',
                flexWrap: 'wrap',
                marginBottom: '8px',
              }}
            >
              <strong style={{ color: 'var(--ink)' }}>
                Saved snapshot · {kit.tripId}
              </strong>
              <span
                style={{
                  color: isStale ? 'var(--warning)' : 'var(--muted)',
                  fontWeight: isStale ? 600 : 400,
                }}
              >
                Saved {formatDateTime(kit.savedAt)}
                {isStale ? ' (Stale — refresh when online)' : ''}
              </span>
            </div>
            <div style={{ color: 'var(--ink)', marginBottom: '6px' }}>
              <strong>Schematic:</strong> {kit.schematicSummary}
            </div>
            <ul style={{ margin: '0 0 6px', paddingLeft: '18px', color: 'var(--ink)' }}>
              {kit.steps.map((step, i) => (
                <li key={i}>{step}</li>
              ))}
            </ul>
            <div style={{ fontSize: '0.8rem', color: 'var(--muted)' }}>
              {kit.contacts.join(' · ')}
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
