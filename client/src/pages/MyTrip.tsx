import { useState, useEffect } from 'react';
import { useApp } from '../context/AppContext';
import { api } from '../services/api';
import Alerts from '../components/Alerts';

function fmtFare(n: number) { return new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', minimumFractionDigits: 0 }).format(n); }

export default function MyTrip({ id, navigate }: { id?: string; navigate: (to: string) => void }) {
  const { sessionId, refreshTrip } = useApp();
  const [trip, setTrip] = useState<any>(null);
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState('');

  const tripId = id || sessionStorage.getItem('mahsr_booking_id');
  useEffect(() => {
    if (!tripId) { setBusy(false); return; }
    refreshTrip(tripId).then((t: any) => { setTrip(t); setBusy(false); }).catch((e: any) => { setError(e.message || 'Trip not found'); setBusy(false); });
  }, [tripId, refreshTrip]);

  const openStation = () => navigate('/station/' + tripId);
  const openTicket = () => navigate('/ticket/' + tripId);

  if (busy) return <div style={{ padding: 60, textAlign: 'center', color: '#495E65' }}>Loading trip…</div>;
  if (!tripId) {
    return (
      <div className="card">
        <div className="section" style={{ padding: '20px 22px' }}><h2 style={{ fontSize: 20 }}>My Trip</h2></div>
        <div className="card-body" style={{ textAlign: 'center' }}>
          <h3 style={{ marginBottom: 10 }}>No active trip yet</h3>
          <p style={{ color: '#495E65', marginBottom: 18 }}>Find a train and book to see your dashboard here.</p>
          <div style={{ display: 'flex', gap: 10, justifyContent: 'center' }}>
            <button className="btn" onClick={() => navigate('/search')} style={{ minHeight: 46 }}>Find a train</button>
            <button className="btn-outline" onClick={() => navigate('/plan')} style={{ minHeight: 46 }}>Help me plan</button>
          </div>
        </div>
      </div>
    );
  }
  if (error) return <div style={{ padding: 60, textAlign: 'center', color: '#8a1f1f' }}>{error}</div>;

  const legs = trip.legs || [];
  const first = legs[0];
  const last = legs[legs.length - 1];
  const firstLegSeats = legs.filter((l: any) => l.serviceId === first?.serviceId && l.dep === first?.dep && l.arr === first?.arr)
    .map((l: any) => l.coach + '/' + l.seat).join(', ');
  const uniqueLegs = legs.filter((l: any, i: number, a: any[]) => a.findIndex((x: any) => x.serviceId === l.serviceId && x.dep === l.dep && x.arr === l.arr) === i);
  const nextAction = trip.status === 'booked' ? 'Proceed to the station' : trip.status === 'at station' ? 'Go to the platform' : trip.status === 'boarded' ? 'You are on board' : 'Review your trip';

  return (
    <div className="card">
      <div className="section" style={{ padding: '16px 22px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div><h2 style={{ fontSize: 20 }}>My Trip</h2></div>
          <div style={{ fontSize: 11, fontWeight: 800, letterSpacing: 1.5, textTransform: 'uppercase', color: '#006B68' }}>{trip.status}</div>
        </div>
        <p style={{ fontSize: 13, color: '#495E65', marginTop: 4 }}>{trip.date} · {trip.status}</p>
      </div>
      <div className="card-body">
        <div className="breakdown" style={{ marginBottom: 16 }}>
          <div style={{ display: 'flex', alignItems: 'baseline', gap: 10, marginBottom: 8 }}>
            <span style={{ fontSize: 22, fontWeight: 800, fontVariantNumeric: 'tabular-nums' }}>{first?.dep}</span>
            <span style={{ color: '#495E65', fontSize: 14 }}>→</span>
            <span style={{ fontSize: 22, fontWeight: 800, fontVariantNumeric: 'tabular-nums' }}>{last?.arr}</span>
          </div>
          <div style={{ color: '#495E65', fontSize: 13, marginBottom: 8 }}>{first?.serviceId} · {first?.fromStation} → {last?.toStation}</div>
          <div style={{ fontWeight: 700, color: '#006B68' }}>Coach {first?.coach} · Seat {firstLegSeats} · Platform {trip.platform}</div>
          <div style={{ fontSize: 12.5, color: '#495E65', marginTop: 6 }}>{uniqueLegs.map((l: any) => `${l.serviceId} ${l.fromStation}→${l.toStation}`).join('  ·  ')}</div>
          {trip.zone && <div style={{ fontSize: 12.5, color: '#495E65', marginTop: 4 }}>Boarding zone {trip.zone}</div>}
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, marginBottom: 16 }}>
          <button className="btn" onClick={openStation} style={{ minHeight: 46 }}>Go to station &amp; boarding</button>
          <button className="btn-outline" onClick={openTicket} style={{ minHeight: 46 }}>Open ticket / QR</button>
        </div>
        <div className="breakdown">
          <div style={{ fontSize: 12, fontWeight: 700, color: '#495E65', marginBottom: 6, textTransform: 'uppercase', letterSpacing: '0.05em' }}>Next action</div>
          <div style={{ fontSize: 15 }}>{nextAction}</div>
          <p style={{ fontSize: 12, color: '#495E65', marginTop: 6 }}>Timeline: draft → selected → held → booked → at station → boarded → arrived.</p>
        </div>
        <div style={{ marginTop: 14, border: '1px solid var(--border)', borderRadius: 12, padding: 12, background: '#F4E7C7', fontSize: 12, color: '#7a5a0a' }}>
          <strong>Demo mode:</strong> Platform/coach zones come from the simulated timetable.
        </div>
        {trip && <Alerts tripId={trip.id || trip.tripId || trip.bookingId} />}
      </div>
    </div>
  );
}
