import { useState, useEffect } from 'react';
import { useApp } from '../context/AppContext';
import { api } from '../services/api';
import Alerts from '../components/Alerts';

const STOPS: any = { B: 'Boisar', S: 'Surat', A: 'Ahmedabad' };

export default function Onboard({ id, navigate }: { id: string; navigate: (to: string) => void }) {
  const { scenario } = useApp();
  const [trip, setTrip] = useState<any>(null);
  const [busy, setBusy] = useState(true);
  const [notified, setNotified] = useState<Set<string>>(new Set());

  useEffect(() => {
    api.trip(id).then((t: any) => { setTrip(t); }).finally(() => setBusy(false));
  }, [id]);

  const addMinutes = (hhmm: string, m: number) => {
    const [h, min] = hhmm.split(':').map(Number);
    let t = h * 60 + min + m;
    while (t >= 1440) t -= 1440;
    return String(Math.floor(t / 60)).padStart(2, '0') + ':' + String(t % 60).padStart(2, '0');
  };

  const legs = trip?.legs || [];
  const leg = legs[0];
  const last = legs[legs.length - 1];
  const nextStop = leg?.toStation || (last?.toStation || 'A');
  const baseArr = last?.arr || '11:00';
  const delay = trip?.delayMinutes || 0;
  const eta = delay ? addMinutes(baseArr, delay) : baseArr;

  const simulateDelay = () => {
    setNotified((p) => new Set([...p, 'delay_minutes']));
    api.demoEvent({ tripId: id, type: 'delay_minutes', current: '5', serviceTime: '09:30' });
  };
  const simulateDestination = () => {
    setNotified((p) => new Set([...p, 'destination_approaching']));
    api.demoEvent({ tripId: id, type: 'destination_approaching', current: 'approaching', serviceTime: '10:55' });
  };
  const simulateArrival = async () => {
    try { await api.demoEvent({ tripId: id, type: 'arrive', serviceTime: '11:05' }); } catch (_) {}
    navigate('/arrival/' + id);
  };

  if (busy || !trip) return <div style={{ padding: 60, textAlign: 'center', color: '#495E65' }}>Loading journey…</div>;

  return (
    <div className="card">
      <div className="section" style={{ padding: '16px 22px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div>
            <h2 style={{ fontSize: 20 }}>Journey Mode</h2>
            <p style={{ fontSize: 13, color: '#495E65', marginTop: 4 }}>{trip.date} · Coach {leg?.coach} · Seat {leg?.seat}</p>
          </div>
          <div style={{ textAlign: 'right' }}>
            <div style={{ fontSize: 13, color: '#495E65' }}>Next stop</div>
            <div style={{ fontSize: 18, fontWeight: 700 }}>{STOPS[nextStop] || nextStop}</div>
            <div style={{ fontSize: 13, color: delay ? '#8a1f1f' : '#006B68' }}>{delay ? '+' + delay + ' min delay' : 'On time'}</div>
          </div>
        </div>
      </div>
      <div className="card-body">
        <div className="breakdown" style={{ marginBottom: 16 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13, color: '#495E65', marginBottom: 4 }}>
            <span>Destination</span><span style={{ fontWeight: 700 }}>{STOPS[last?.toStation] || last?.toStation}</span>
          </div>
          <div className="breakdown-row"><span>Scheduled arrival</span><span className="nums">{baseArr}</span></div>
          <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 700, fontSize: 15 }}>
            <span>Estimated arrival</span><span className="nums" style={{ color: delay ? '#8a1f1f' : '#132744' }}>{eta}</span>
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, color: '#495E65', marginTop: 8 }}>
            <span>Coach</span><span>{leg?.coach}</span><span>Seat</span><span>{leg?.seat}</span><span>Window</span><span>•</span>
          </div>
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 10, marginBottom: 16 }}>
          <button className="btn" onClick={simulateDelay} disabled={delay > 0} style={{ minHeight: 44 }}>(demo) +5 min delay</button>
          <button className="btn-outline" onClick={simulateDestination} style={{ minHeight: 44 }}>Destination approaching</button>
          <button className="btn-outline" onClick={simulateArrival} style={{ minHeight: 44 }}>Arrive</button>
        </div>
        <div className="breakdown">
          <div style={{ fontSize: 12, fontWeight: 700, color: '#495E65', marginBottom: 6 }}>Journey Mode persists across refresh.</div>
          <p style={{ fontSize: 13, color: '#495E65', margin: 0 }}>Announcements are shown once per event: delay, destination approaching, arrival.</p>
        </div>
        <div style={{ marginTop: 14 }}>
          <button className="btn-outline" onClick={() => navigate('/ticket/' + id)} style={{ minHeight: 46 }}>Open ticket / QR</button>
        {trip && <Alerts tripId={trip.id || trip.tripId || trip.bookingId} />}
        </div>
      </div>
    </div>
  );
}
