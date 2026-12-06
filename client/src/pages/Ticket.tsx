import './booking.css';
import { useState, useEffect, useMemo, useCallback } from 'react';
import QRCode from 'qrcode';
import { useApp } from '../context/AppContext';
import { api } from '../services/api';
import Alerts from '../components/Alerts';
import type { BookingLeg, TripSnapshot } from '../types/api';
import { recordTripHistory } from '../utils/history';
import { bookingBelongsTo, setBookingOwner } from '../utils/account';

const STATION_NAMES: Record<string, string> = {
  M: 'Mumbai BKC',
  THN: 'Thane',
  VIR: 'Virar',
  BSR: 'Boisar',
  VAP: 'Vapi',
  BLM: 'Bilimora',
  SRT: 'Surat',
  BRC: 'Bharuch',
  VDD: 'Vadodara',
  AND: 'Anand',
  ADI: 'Ahmedabad',
  SBR: 'Sabarmati',
};

function stationName(code?: string): string {
  if (!code) return '';
  return STATION_NAMES[code] || code;
}

function fmtFare(n: number): string {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: 0,
  }).format(n);
}

interface GroupedLeg {
  serviceId: string;
  from: string;
  to: string;
  dep: string;
  arr: string;
  seats: string[];
  classId: string;
  fare: number;
}

interface OfflineTicketRecord {
  trip: TripSnapshot;
  qrDataUrl: string | null;
  qrPayload: string;
  savedAt: string;
}

interface BookingAddonsSummary {
  railTotal?: number;
  offerCode?: string | null;
  discountInr?: number;
  insuranceOptIn?: boolean;
  insuranceInr?: number;
  payableTotal?: number;
  externalEstimateTotal?: number;
}

function offlineStorageKey(bookingId: string): string {
  return `mahsr_offline_ticket_${bookingId}`;
}

function loadOfflineTicket(bookingId: string): OfflineTicketRecord | null {
  try {
    const raw = localStorage.getItem(offlineStorageKey(bookingId));
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (parsed && parsed.trip) return parsed as OfflineTicketRecord;
  } catch {
    // ignore storage errors
  }
  return null;
}

function groupBoardingLegs(legs: BookingLeg[]): GroupedLeg[] {
  const groups: GroupedLeg[] = [];
  for (const leg of legs) {
    const from = leg.fromStation || leg.from || '';
    const to = leg.toStation || leg.to || '';
    const seatLabel = `${leg.coach}/${leg.seat}`;
    const legClass =
      leg.classId || (String(leg.coach || '').startsWith('E') ? 'EC' : 'CC');
    const last = groups[groups.length - 1];
    if (last && last.serviceId === leg.serviceId) {
      if (to) last.to = to;
      if (leg.arr) last.arr = leg.arr;
      if (!last.seats.includes(seatLabel)) last.seats.push(seatLabel);
      last.fare += leg.fare || 0;
    } else {
      groups.push({
        serviceId: leg.serviceId,
        from,
        to,
        dep: leg.dep || '',
        arr: leg.arr || '',
        seats: [seatLabel],
        classId: legClass,
        fare: leg.fare || 0,
      });
    }
  }
  return groups;
}

function CheckCircleSvg() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14" />
      <polyline points="22 4 12 14.01 9 11.01" />
    </svg>
  );
}

function AlertCircleSvg() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="12" cy="12" r="10" />
      <line x1="12" y1="8" x2="12" y2="12" />
      <line x1="12" y1="16" x2="12.01" y2="16" />
    </svg>
  );
}

function PrinterSvg() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <polyline points="6 9 6 2 18 2 18 9" />
      <path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2" />
      <rect x="6" y="14" width="12" height="8" />
    </svg>
  );
}

function DownloadSvg() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
      <polyline points="7 10 12 15 17 10" />
      <line x1="12" y1="15" x2="12" y2="3" />
    </svg>
  );
}

function BookmarkSvg() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z" />
    </svg>
  );
}

export default function Ticket({ id, navigate }: { id: string; navigate: (to: string) => void }) {
  const { setActiveTripId, user } = useApp();
  const [trip, setTrip] = useState<TripSnapshot | null>(null);
  const [qr, setQr] = useState<string | null>(null);
  const [qrPayload, setQrPayload] = useState<string>('');
  const [verifyState, setVerifyState] = useState<{
    valid: boolean;
    verifiedAt?: number;
    error?: string;
  } | null>(null);
  const [toast, setToast] = useState<{ message: string; type: 'success' | 'error' } | null>(null);
  const [verifying, setVerifying] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState('');
  const [offlineMode, setOfflineMode] = useState(false);
  const [offlineSavedAt, setOfflineSavedAt] = useState<string | null>(() => {
    return loadOfflineTicket(id)?.savedAt || null;
  });

  const showToast = (message: string, type: 'success' | 'error') => {
    setToast({ message, type });
    window.setTimeout(() => setToast(null), 4000);
  };

  const runVerification = useCallback(
    async (bookingId: string, payloadStr: string, fallbackHmac?: string) => {
      setVerifying(true);
      try {
        let parsedHmac = fallbackHmac;
        try {
          const p = JSON.parse(payloadStr);
          if (p && p.hmac) parsedHmac = p.hmac;
        } catch {}
        const res = await api.verifyTicket(bookingId, parsedHmac);
        setVerifyState(res);
      } catch (e: any) {
        setVerifyState({ valid: false, error: e?.message || 'Verification unavailable offline' });
      } finally {
        setVerifying(false);
      }
    },
    []
  );

  useEffect(() => {
    let cancelled = false;
    setBusy(true);
    setError('');
    setOfflineMode(false);
    setVerifyState(null);

    api
      .trip(id)
      .then(async (t) => {
        if (cancelled) return;
        setTrip(t);
        if (bookingBelongsTo(t.bookingId || id, user)) {
          recordTripHistory(t, user);
          setBookingOwner(t.bookingId || id, user);
        }
        const ref = t.bookingId || id;
        setActiveTripId(t.tripId || ref);
        const payload =
          t.qrData ||
          JSON.stringify({
            bookingId: ref,
            hmac: t.hmacSignature || '',
            iat: t.createdAt || Date.now(),
          });
        setQrPayload(payload);
        try {
          const dataUrl = await QRCode.toDataURL(payload, {
            width: 300,
            margin: 2,
            color: { dark: '#10243B', light: '#FFFFFF' },
          });
          if (!cancelled) setQr(dataUrl);
        } catch {
          if (!cancelled) setQr(null);
        }
        if (!cancelled) {
          void runVerification(ref, payload, t.hmacSignature);
        }
      })
      .catch((e: any) => {
        if (cancelled) return;
        const cached = loadOfflineTicket(id);
        if (cached) {
          setTrip(cached.trip);
          setQr(cached.qrDataUrl);
          setQrPayload(cached.qrPayload);
          setOfflineMode(true);
          setOfflineSavedAt(cached.savedAt);
        } else {
          setError(e?.message || 'Ticket not found');
        }
      })
      .finally(() => {
        if (!cancelled) setBusy(false);
      });

    return () => {
      cancelled = true;
    };
  }, [id, setActiveTripId, user, runVerification]);

  const legs = trip?.legs || [];
  const groupedLegs = useMemo(() => groupBoardingLegs(legs), [legs]);

  const addonsSummary: BookingAddonsSummary | null = useMemo(() => {
    const key = `mahsr_booking_addons_${trip?.bookingId || id}`;
    try {
      const raw = sessionStorage.getItem(key);
      return raw ? (JSON.parse(raw) as BookingAddonsSummary) : null;
    } catch {
      return null;
    }
  }, [trip?.bookingId, id]);

  const saveOfflineCopy = () => {
    if (!trip) return;
    const ref = trip.bookingId || trip.tripId || id;
    const savedAt = new Date().toISOString();
    const record: OfflineTicketRecord = {
      trip,
      qrDataUrl: qr,
      qrPayload,
      savedAt,
    };
    try {
      localStorage.setItem(offlineStorageKey(ref), JSON.stringify(record));
      setOfflineSavedAt(savedAt);
      showToast('Offline ticket copy saved to this browser.', 'success');
    } catch {
      showToast('Could not save offline copy in browser storage.', 'error');
    }
  };

  if (busy) {
    return (
      <div className="wrap booking-page">
        <div className="booking-panel booking-empty" aria-busy="true">
          <p role="status">Loading ticket…</p>
          <div className="booking-skeleton" aria-hidden="true" />
        </div>
      </div>
    );
  }

  if (error || !trip) {
    return (
      <div className="wrap booking-page">
        <div className="booking-panel booking-empty">
          <p className="status error" role="alert">
            {error || 'Ticket not found'}
          </p>
          <button type="button" className="btn-outline" onClick={() => navigate('/search')}>
            Find a train
          </button>
        </div>
      </div>
    );
  }

  const first = groupedLegs[0];
  const last = groupedLegs[groupedLegs.length - 1];
  const total = legs.reduce((sum, l) => sum + (l.fare || 0), 0);
  const netPayable =
    typeof addonsSummary?.payableTotal === 'number' ? addonsSummary.payableTotal : total;
  const passengerNames =
    (trip.passengers || [])
      .map((p) => p.name)
      .filter(Boolean)
      .join(', ') || 'Passenger';
  const tripTargetId = trip.tripId || trip.bookingId || id;

  return (
    <div className="wrap booking-page ticket-page">
      <div className="ticket-watermark" role="note">
        <strong>SIMULATED DEMO TICKET</strong>
        <span>For demonstration only — not valid for real rail travel or payment.</span>
      </div>

      {offlineMode && (
        <div className="status warn ticket-offline-banner no-print" role="status">
          <strong>Offline saved copy</strong> · Live updates and server verification are unavailable offline.
          {offlineSavedAt && ` Saved ${new Date(offlineSavedAt).toLocaleString()}.`}
        </div>
      )}

      {toast && (
        <div
          role="status"
          className={`status ${toast.type === 'error' ? 'error' : ''} no-print`}
        >
          {toast.message}
        </div>
      )}

      <div className="booking-panel ticket-header-card">
        <div className="booking-section ticket-header-row">
          <div>
            <div className="eyebrow">Rail pass · Simulated demo booking</div>
            <h1 className="ticket-title">Your ticket</h1>
            <p className="ticket-subtitle">
              Keep this pass handy · scannable HMAC-signed reference below
            </p>
          </div>
          <span className="ticket-status-badge">{trip.status}</span>
        </div>
      </div>

      <div className="booking-grid ticket-grid">
        <div className="booking-panel-stack">
          <div className="booking-panel booking-section">
            <div className="booking-section-heading">
              <h2>
                {stationName(first?.from)} → {stationName(last?.to)}
              </h2>
              <time dateTime={trip.date}>{trip.date}</time>
            </div>

            <dl className="booking-facts">
              <div>
                <dt>Passenger</dt>
                <dd>{passengerNames}</dd>
              </div>
              <div>
                <dt>Journey time</dt>
                <dd className="tabular">
                  {first?.dep} → {last?.arr} IST
                </dd>
              </div>
              {groupedLegs.map((gl, i) => (
                <div key={`${gl.serviceId}-${i}`}>
                  <dt>
                    <strong>{gl.serviceId}</strong>{' '}
                    <span
                      className={`ticket-class-badge${gl.classId === 'EC' ? ' is-ec' : ''}`}
                    >
                      {gl.classId}
                    </span>
                    <span>
                      {stationName(gl.from)} → {stationName(gl.to)} ({gl.dep}–{gl.arr})
                    </span>
                  </dt>
                  <dd>{gl.seats.join(', ')}</dd>
                </div>
              ))}
              {addonsSummary?.offerCode && (addonsSummary.discountInr ?? 0) > 0 && (
                <div>
                  <dt>
                    <strong>Offer ({addonsSummary.offerCode})</strong>
                    <span>Demo promo discount</span>
                  </dt>
                  <dd className="tabular booking-discount">
                    −{fmtFare(addonsSummary.discountInr || 0)}
                  </dd>
                </div>
              )}
              {addonsSummary?.insuranceOptIn && (
                <div>
                  <dt>
                    <strong>Simulated protection</strong>
                    <span>Demo add-on (not real insurance)</span>
                  </dt>
                  <dd className="tabular">+{fmtFare(addonsSummary.insuranceInr || 49)}</dd>
                </div>
              )}
            </dl>

            <div className="booking-total">
              <span>{addonsSummary ? 'Net payable (Demo)' : 'Rail total'}</span>
              <strong className="tabular">{fmtFare(netPayable)}</strong>
            </div>
          </div>

          <div className="no-print">
            <Alerts tripId={tripTargetId} />
          </div>

          <div className="ticket-actions-grid no-print">
            <button
              type="button"
              className="btn"
              onClick={() => {
                setActiveTripId(tripTargetId);
                navigate('/trip/' + tripTargetId);
              }}
            >
              Start my trip →
            </button>

            <div className="ticket-secondary-actions">
              <button
                type="button"
                className="btn-outline"
                disabled={downloading}
                onClick={async () => {
                  setDownloading(true);
                  try {
                    const { downloadTicketPdf } = await import('../utils/ticketPdf');
                    downloadTicketPdf({
                      trip,
                      qrDataUrl: qr,
                      legs: groupedLegs,
                      totalFare: netPayable,
                    });
                    showToast('Ticket downloaded as PDF', 'success');
                  } catch {
                    showToast('Could not create the PDF. Please try again.', 'error');
                  } finally {
                    setDownloading(false);
                  }
                }}
              >
                <DownloadSvg /> {downloading ? 'Preparing PDF…' : 'Download PDF'}
              </button>

              <button
                type="button"
                className="btn-outline"
                onClick={() => window.print()}
              >
                <PrinterSvg /> Print ticket
              </button>

              <button
                type="button"
                className="btn-outline"
                onClick={saveOfflineCopy}
              >
                <BookmarkSvg /> {offlineSavedAt ? 'Update offline copy' : 'Save offline copy'}
              </button>
            </div>

            {offlineSavedAt && (
              <p className="booking-meta">
                Offline copy saved in browser · {new Date(offlineSavedAt).toLocaleString()}
              </p>
            )}
          </div>
        </div>

        <aside className="booking-panel booking-section ticket-qr-panel">
          <p className="ticket-qr-caption">Ticket QR pass — scan to board</p>

          {qr ? (
            <img
              src={qr}
              alt={`Ticket QR code for booking ${trip.bookingId}`}
              className="ticket-qr-img"
            />
          ) : (
            <div className="booking-ticket-code-empty">QR unavailable</div>
          )}

          <div className="ticket-ref-label">Booking reference</div>
          <div className="ticket-ref-value tabular">{trip.bookingId}</div>

          <div className="ticket-verify-stack no-print">
            <button
              type="button"
              className="btn-outline"
              disabled={verifying || offlineMode}
              onClick={() => void runVerification(trip.bookingId, qrPayload, trip.hmacSignature)}
            >
              {verifying ? 'Verifying…' : 'Re-verify QR (HMAC-SHA256)'}
            </button>

            {verifyState && (
              <div
                role="status"
                className={`ticket-verify-badge ${verifyState.valid ? 'is-valid' : 'is-invalid'}`}
              >
                {verifyState.valid ? <CheckCircleSvg /> : <AlertCircleSvg />}
                <span>
                  {verifyState.valid
                    ? `Valid signature · Verified ${new Date(
                        verifyState.verifiedAt || Date.now()
                      ).toLocaleTimeString()}`
                    : `Verification failed${verifyState.error ? ` (${verifyState.error})` : ''}`}
                </span>
              </div>
            )}
          </div>

          {qrPayload && (
            <details className="booking-qr-payload no-print">
              <summary>QR payload (HMAC-SHA256)</summary>
              <pre>{qrPayload}</pre>
            </details>
          )}
        </aside>
      </div>
    </div>
  );
}
