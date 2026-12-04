import { useEffect, useState } from 'react';
import { useApp } from '../context/AppContext';
import { api } from '../services/api';

export default function Arrival({ id, navigate }: { id: string; navigate: (to: string) => void }) {
  const { scenario } = useApp();
  const [trip, setTrip] = useState<any>(null);
  const [busy, setBusy] = useState(true);
  useEffect(() => {
    api.trip(id).then((t: any) => setTrip(t)).finally(() => setBusy(false));
  }, [id]);
  if (busy) return <div style={{ padding: 60, textAlign: 'center', color: '#495E65' }}>Arriving…</div>;
  const arr = scenario?.arrival || { exit: 'Exit 2', pickup: 'Bay B', minutes: 4 };
  const legs = trip?.legs || [];
  const leg = legs[0];
  const last = legs[legs.length - 1];
  const finish = () => { sessionStorage.removeItem('mahsr_stage'); navigate('/'); };
  return (
    <div className="card">
      <div className="section" style={{ padding: '16px 22px' }}><div><h2 style={{ fontSize: 20 }}>Arrival</h2></div></div>
      <div className="card-body" style={{ textAlign: 'center' }}>
        <div className="breakdown" style={{ display: 'inline-block', textAlign: 'left', marginBottom: 18 }}>
          <div style={{ fontSize: 20, fontWeight: 700, color: '#006B68' }}>You have arrived</div>
          <p style={{ color: '#495E65', margin: '8px 0' }}>{STOPS(last?.toStation) || last?.toStation}</p>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, marginTop: 14 }}>
            <div style={{ border: '1px solid var(--border)', borderRadius: 9, padding: 10 }}>
              <div style={{ fontSize: 12, color: '#495E65' }}>Exit</div><div style={{ fontWeight: 700 }}>{arr.exit}</div>
            </div>
            <div style={{ border: '1px solid var(--border)', borderRadius: 9, padding: 10 }}>
              <div style={{ fontSize: 12, color: '#495E65' }}>Pickup</div><div style={{ fontWeight: 700 }}>{arr.pickup}</div>
            </div>
          </div>
          <div style={{ fontSize: 13, color: '#495E65', marginTop: 10 }}>About {arr.minutes} min to the pickup bay.</div>
        </div>
        <div style={{ display: 'flex', gap: 10, justifyContent: 'center' }}>
          <button className="btn" onClick={finish} style={{ minHeight: 46 }}>Finish trip</button>
          <button className="btn-outline" onClick={() => navigate('/ticket/' + id)} style={{ minHeight: 46 }}>Reopen ticket</button>
        </div>
        <div style={{ marginTop: 14, fontSize: 12, color: '#495E65' }}>All operations simulated. No real messages are sent.</div>
      </div>
    </div>
  );
}
function STOPS(id: string) { const m: any = { B: 'Boisar', S: 'Surat', A: 'Ahmedabad' }; return m[id] || id; }
