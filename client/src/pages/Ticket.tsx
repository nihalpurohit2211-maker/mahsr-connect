import { useState, useEffect } from 'react';
import { useApp } from '../context/AppContext';
import { api } from '../services/api';
import QRCode from 'qrcode';
import Alerts from '../components/Alerts';

function fmtFare(n: number) { return new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', minimumFractionDigits: 0 }).format(n); }

export default function Ticket({ id, navigate }: { id: string; navigate: (to: string) => void }) {
  const [trip, setTrip] = useState<any>(null);
  const [qr, setQr] = useState<string | null>(null);
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    api.trip(id).then(async (t: any) => {
      setTrip(t);
      try {
        const dataUrl = await QRCode.toDataURL(t.bookingId || id, { width: 300, margin: 2, color: { dark: '#132744', light: '#FFFFFF' } });
        setQr(dataUrl);
      } catch (_) { setQr(null); }
      setBusy(false);
    }).catch((e: any) => { setError(e.message || 'Ticket not found'); setBusy(false); });
  }, [id]);

  if (busy) return <div style={{ padding: 60, textAlign: 'center', color: '#495E65' }}>Loading ticket…</div>;
  if (error || !trip) return <div style={{ padding: 60, textAlign: 'center', color: '#8a1f1f' }}>{error}</div>;

  const legs = trip.legs || [];
  const first = legs[0];
  const last = legs[legs.length - 1];
  const total = legs.reduce((a: number, l: any) => a + (l.fare || 0), 0);

  return (
    <div className="card">
      <div className="section" style={{ padding: '16px 22px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div><h2 style={{ fontSize: 20 }}>Your ticket</h2></div>
          <div style={{ fontSize: 11, fontWeight: 800, letterSpacing: 1.5, textTransform: 'uppercase', color: '#006B68' }}>{trip.status}</div>
        </div>
        <p style={{ fontSize: 13, color: '#495E65', marginTop: 4 }}>Booking reference · keep offline after first load</p>
      </div>
      <div className="card-body" style={{ display: 'grid', gridTemplateColumns: '1fr 320px', gap: 20 }}>
        <div>
          <div className="breakdown" style={{ marginBottom: 14 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 8 }}>
              <div style={{ fontWeight: 700, fontSize: 16 }}>{first?.fromStation} → {last?.toStation}</div>
              <div style={{ fontSize: 12, color: '#495E65' }}>{trip.date}</div>
            </div>
            <div style={{ fontSize: 13, color: '#495E65', marginBottom: 10 }}>{first?.serviceId}{legs.length > 1 ? ' · ' + legs.length + ' legs' : ''}</div>
            <div className="breakdown-row"><span>Time</span><span className="nums">{first?.dep} → {last?.arr}</span></div>
            <div className="breakdown-row total"><span>Total paid</span><span className="nums">{fmtFare(total)}</span></div>
            <div style={{ marginTop: 8, fontSize: 12.5, color: '#495E65' }}>
              {legs.map((l: any, i: number) => {
                const sameLeg = legs.filter((x: any) => x.serviceId === l.serviceId && x.dep === l.dep && x.arr === l.arr);
                if (i > 0 && sameLeg.slice(0, i).some((x: any) => x.serviceId === l.serviceId && x.dep === l.dep && x.arr === l.arr)) return null;
                const seats = sameLeg.map((x: any) => x.coach + '/' + x.seat).join(', ');
                return (
                  <div key={i} style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 3 }}>
                    <span>{l.serviceId} {l.dep}→{l.arr}</span>
                    <span style={{ fontWeight: 700, color: '#006B68' }}>{seats}</span>
                  </div>
                );
              })}
            </div>
          </div>
          <div className="breakdown">
          {trip && <Alerts tripId={trip.id || trip.tripId || trip.bookingId} />}
            <p style={{ fontSize: 12, color: '#495E65', marginBottom: 8 }}>Booking reference</p>
            <div style={{ fontSize: 15, fontWeight: 700, letterSpacing: 3, fontVariantNumeric: 'tabular-nums', marginBottom: 10, wordBreak: 'break-all' }}>{trip.bookingId}</div>
            <p style={{ fontSize: 12, color: '#495E65' }}>Show this reference at the station. Seat{legs.length > 1 ? 's' : ''} {[...new Set(legs.map((l: any) => l.coach + '/' + l.seat))].join(', ')} is yours for this journey.</p>
          </div>
          <div style={{ marginTop: 10 }}>
            <button className="btn" onClick={() => navigate('/trip/' + id)} style={{ width: '100%' }}>Open My Trip</button>
          </div>
        </div>
        <div>
          <div className="qr-box">
            <p style={{ fontSize: 12, color: '#495E65', marginBottom: 10 }}>QR pass — scan to board</p>
            {qr ? <img src={qr} alt="QR ticket" className="qr-code" /> : <div style={{ width: 170, height: 170, border: '2px dashed var(--border)', borderRadius: 10, display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto', color: '#495E65' }}>QR</div>}
            <div className="qr-ref">{trip.bookingId}</div>
          </div>
          <div style={{ marginTop: 14, border: '1px solid var(--border)', borderRadius: 12, padding: 14, background: '#F4E7C7', fontSize: 12, color: '#7a5a0a' }}>
            <strong>Demo mode:</strong> All operations are simulated. No real ticket, payment, or message is issued.
          </div>
        </div>
      </div>
    </div>
  );
}
