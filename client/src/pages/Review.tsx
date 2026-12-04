import { useState } from 'react';
import { useApp } from '../context/AppContext';
import { api } from '../services/api';

function fmtFare(n: number) { return new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', minimumFractionDigits: 0 }).format(n); }

export default function Review({ navigate }: { navigate: (to: string) => void }) {
  const { sessionId, scenario } = useApp();
  const rawJourney = sessionStorage.getItem('mahsr_selected_journey');
  const rawSeats = sessionStorage.getItem('mahsr_seats');
  const rawSeat = sessionStorage.getItem('mahsr_seat');
  const party = parseInt(sessionStorage.getItem('mahsr_party') || '1', 10);
  const journey = rawJourney ? JSON.parse(rawJourney) : null;
  const seats = rawSeats ? JSON.parse(rawSeats) : (rawSeat ? [rawSeat] : null);
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [booked, setBooked] = useState<{ id: string } | null>(null);

  const first = journey?.legs?.[0];
  const last = journey?.legs[journey.legs.length - 1];

  const segmentSeats = (): any[] => {
    const out: any[] = [];
    if (!journey || !seats) return out;
    for (const leg of journey.legs) {
      const svc = scenario?.services?.find((s) => s.id === leg.serviceId);
      const stops = svc?.stops;
      for (let seg = leg.segmentStart; seg <= leg.segmentEnd; seg++) {
        const segFare = stops ? (svc?.segmentFares?.[seg] || 0) : 0;
        for (const s of seats) {
          out.push({
            serviceId: leg.serviceId,
            segmentIndex: seg,
            coach: s.coach,
            seat: s.seat,
            from: stops ? stops[seg].station : leg.from,
            to: stops ? stops[seg + 1].station : leg.to,
            dep: stops ? stops[seg].dep : leg.dep,
            arr: stops ? stops[seg + 1].arr : leg.arr,
            fare: segFare,
          });
        }
      }
    }
    return out;
  };
  const firstSeat = seats?.[0];
  const perSeat = segmentSeats().filter((x) => x.coach === firstSeat?.coach && x.seat === firstSeat?.seat).reduce((s, x) => s + (x.fare || 0), 0);
  const total = perSeat * (seats?.length || 1);

  const confirm = async () => {
    if (!name.trim()) { setError('Please enter the passenger name.'); return; }
    if (!seats || seats.length === 0) { setError('No seat selected.'); return; }
    setBusy(true); setError('');
    try {
      const hold = await api.hold({
        journeyId: first?.serviceId || seats[0].serviceId,
        revision: 1,
        seats: segmentSeats(),
        ownerSession: sessionId,
        ttlMinutes: 10,
        idempotencyKey: 'hold_' + crypto.randomUUID(),
      });
      const b = await api.book({
        holdId: hold.holdId,
        ownerSession: sessionId,
        passengers: seats.map((s: any) => ({ name: name.trim() + (seats.length > 1 ? ' (' + s.coach + '/' + s.seat + ')' : '') })),
        idempotencyKey: 'bk_' + crypto.randomUUID(),
      });
      sessionStorage.setItem('mahsr_booking_id', b.bookingId);
      setBooked(b);
      navigate('/ticket/' + b.bookingId);
    } catch (e: any) {
      setBusy(false);
      setError(e.message || 'Booking failed. A seat may have been taken — refresh and choose again.');
    }
  };

  if (booked) return null;
  return (
    <div className="card">
      <div className="section" style={{ padding: '16px 22px' }}>
        <div><h2 style={{ fontSize: 20 }}>Review &amp; confirm</h2></div>
      </div>
      <div className="card-body" style={{ display: 'grid', gridTemplateColumns: '1fr 340px', gap: 20 }}>
        <div>
          <div className="breakdown">
            <div style={{ fontSize: 12, fontWeight: 700, color: '#495E65', marginBottom: 10, textTransform: 'uppercase', letterSpacing: '0.05em' }}>Service</div>
            <div style={{ display: 'flex', gap: 10, alignItems: 'baseline', marginBottom: 8 }}>
              <span style={{ fontSize: 20, fontWeight: 800, fontVariantNumeric: 'tabular-nums' }}>{first?.dep}</span>
              <span style={{ color: '#495E65', fontSize: 14 }}>→</span>
              <span style={{ fontSize: 20, fontWeight: 800, fontVariantNumeric: 'tabular-nums' }}>{last?.arr}</span>
            </div>
            <div style={{ fontSize: 13, color: '#495E65', marginBottom: 10 }}>{first?.serviceId} · {first?.from} → {last?.to}</div>
            <div style={{ display: 'flex', gap: 8, alignItems: 'center', marginBottom: 10 }}>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 11.5, fontWeight: 700, padding: '3px 8px', borderRadius: 20, background: '#E6F3EE', color: '#005250' }}>● Bullet</span>
              <span style={{ fontSize: 12.5, color: '#495E65' }}>{(journey?.changes || 0) === 0 ? 'Direct' : journey.changes + ' change' + (journey.changes > 1 ? 's' : '')}</span>
            </div>
          </div>
          <div className="breakdown" style={{ marginTop: 12 }}>
            <div style={{ fontSize: 12, fontWeight: 700, color: '#495E65', marginBottom: 10, textTransform: 'uppercase', letterSpacing: '0.05em' }}>Coach / seat</div>
            <div style={{ fontSize: 16, fontWeight: 800, color: '#006B68', fontVariantNumeric: 'tabular-nums' }}>{seats!.map((s: any) => s.coach + '/' + s.seat).join(', ')}</div>
            <p style={{ fontSize: 12.5, color: '#495E65', marginTop: 4 }}>{seats!.length} seat{seats!.length > 1 ? 's' : ''} · {party} passenger{party > 1 ? 's' : ''}</p>
          </div>
          <div className="breakdown" style={{ marginTop: 12 }}>
            <div style={{ fontSize: 12, fontWeight: 700, color: '#495E65', marginBottom: 10, textTransform: 'uppercase', letterSpacing: '0.05em' }}>Passenger</div>
            <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Display name on ticket" style={{ width: '100%', minHeight: 46, padding: '10px 14px' }} />
          </div>
          {error && <div style={{ color: '#8a1f1f', fontSize: 13, marginTop: 10, padding: 10, background: '#F7E3E3', borderRadius: 10 }} role="alert">{error}</div>}
        </div>
        <div>
          <div className="breakdown">
            <div style={{ fontSize: 12, fontWeight: 700, color: '#495E65', marginBottom: 10, textTransform: 'uppercase', letterSpacing: '0.05em' }}>Fare breakdown</div>
            <div className="breakdown-row"><span>Fare per seat × {seats!.length}</span><span className="nums">{fmtFare(perSeat)} × {seats!.length}</span></div>
            <div className="breakdown-row total"><span>Total</span><span className="nums">{fmtFare(total)}</span></div>
          </div>
          <div className="breakdown" style={{ marginTop: 12, background: '#E6F3EE', borderColor: '#b7dfdd' }}>
            <div style={{ fontSize: 12, fontWeight: 700, color: '#005250', marginBottom: 8, textTransform: 'uppercase', letterSpacing: '0.05em' }}>Hold</div>
            <p style={{ fontSize: 12.5, color: '#005250', lineHeight: 1.5, margin: 0 }}>All seats held for 10 minutes. Atomic group hold — exactly one session wins a contested seat; partial booking never succeeds.</p>
          </div>
          <div style={{ marginTop: 16 }}>
            <button className="btn" disabled={busy || !name.trim()} style={{ width: '100%' }} onClick={confirm}>
              {busy ? 'Confirming…' : 'Confirm booking &amp; open ticket'}
            </button>
            <p style={{ fontSize: 12, color: '#495E65', marginTop: 8 }}>Simulated demo booking — no real payment.</p>
          </div>
        </div>
      </div>
    </div>
  );
}
