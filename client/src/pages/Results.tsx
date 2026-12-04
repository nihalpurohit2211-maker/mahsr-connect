import { useState, useEffect } from 'react';
import { useApp } from '../context/AppContext';
import { api } from '../services/api';

function fmtFare(n: number) { return new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', minimumFractionDigits: 0 }).format(n); }

function railChip(t: string) {
  const isBullet = t === 'bullet';
  return (
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 11.5, fontWeight: 700, padding: '4px 9px', borderRadius: 20, background: isBullet ? '#E6F3EE' : '#E8F0FA', color: isBullet ? '#005250' : '#1d4e89', border: isBullet ? '1px solid #b7dfdd' : '1px solid #d7e3f5', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
      {isBullet ? '● Bullet' : '● Regular'}
    </span>
  );
}

function stationsName(id: string) { const m: any = { B: 'Boisar', S: 'Surat', A: 'Ahmedabad' }; return m[id] || id; }

export default function Results({ navigate }: { navigate: (to: string) => void }) {
  const { scenario } = useApp();
  const qs = new URLSearchParams(window.location.search);
  const from = qs.get('from') || 'B';
  const to = qs.get('to') || 'A';
  const mode = qs.get('mode') || 'bullet';
  const party = qs.get('party') || '1';
  const date = qs.get('date') || scenario?.date || '2027-01-29';
  const budgetTarget = qs.get('budgetTarget') || '';
  const [journeys, setJourneys] = useState<any[]>([]);
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    const searchParams = new URLSearchParams({ from, to, mode, party, date });
    if (budgetTarget) searchParams.set('budgetTarget', budgetTarget);
    api.search(searchParams).then((res: any) => {
      setJourneys(res?.journeys || []);
      setBusy(false);
    }).catch((e: any) => { setError(e.message || 'Search failed'); setBusy(false); });
  }, [from, to, mode, party, date]);

  const select = (j: any) => {
    if (j.changes > 0) return; // connecting journeys are planning-only until per-leg seat selection ships
    sessionStorage.setItem('mahsr_selected_journey', JSON.stringify(j));
    sessionStorage.setItem('mahsr_party', party);
    navigate('/seat');
  };

  const modeLabel = mode === 'bullet' ? 'Bullet only' : mode === 'regular' ? 'Regular rail only' : 'Both';

  if (busy) return <div style={{ padding: 60, textAlign: 'center', color: '#495E65' }}>Loading journeys…</div>;
  if (error) return <div style={{ padding: 60, textAlign: 'center', color: '#8a1f1f' }}>{error}</div>;

  const header = (
    <div className="card">
      <div className="section" style={{ padding: '16px 22px' }}>
        <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
          <span className="chip" style={{ background: '#fff', borderColor: '#c9d6d2' }}>{from} → {to}</span>
          <span className="chip" style={{ background: '#fff', borderColor: '#c9d6d2' }}>{date}</span>
          <span className="chip" style={{ background: '#fff', borderColor: '#c9d6d2' }}>{modeLabel}</span>
          <span className="chip" style={{ background: '#fff', borderColor: '#c9d6d2' }}>party of {party}</span>
        </div>
      </div>
    </div>
  );

  if (journeys.length === 0) {
    return (
      <div style={{ display: 'flex', gap: 10, flexDirection: 'column' }}>
        {header}
        <div className="empty">
          <h3>No matching services</h3>
          <p>Try “Both” or a different date.</p>
          <div style={{ marginTop: 14 }}>
            <button className="btn" onClick={() => navigate('/search')} style={{ minHeight: 44 }}>Back to search</button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div style={{ display: 'flex', gap: 10, flexDirection: 'column' }}>
      {header}
      <div className="card">
        <div className="section" style={{ padding: '0 22px', borderBottom: 'none' }}>
          <h2 style={{ fontSize: 17, color: '#132744' }}>{journeys.length} journey{journeys.length !== 1 ? 's' : ''}</h2>
        </div>
        <div style={{ padding: '0 22px 4px 22px' }}></div>
        {journeys.map((j, i) => {
          const first = j.legs[0];
          const last = j.legs[j.legs.length - 1];
          const changes = j.changes || 0;
          return (
            <div key={i} className="journey" onClick={() => select(j)} style={{ cursor: 'pointer' }}>
              <div className="journey-info">
                <div className="journey-times">
                  <span className="journey-dep">{first.dep}</span>
                  <span className="journey-arrow">→</span>
                  <span className="journey-arr">{last.arr}</span>
                </div>
                <div className="journey-service">
                  {j.legs.map((l: any, k: number) => (
                    <span key={k}>{railChip(l.railType)}{k < j.legs.length - 1 ? ' → ' : ''}</span>
                  ))}
                  {changes > 0 ? `  ·  change in ${stationsName(first.to)}` : '  ·  direct'}
                </div>
                <div className="journey-meta">{j.duration} min total  ·  {j.walking} min walk  ·  {j.fare} total fare</div>
                {changes > 0 && <div style={{ fontSize: 12, color: '#7a5a0a', marginTop: 4 }}>Planning only — multi-leg seat selection not yet available</div>}
                {j.exception && (
                  <div style={{ fontSize: 12, color: '#7a5a0a', marginTop: 4 }}>
                    Worthwhile exception: ₹{j.exception.extraCost} over target · arrives {j.exception.timeSaved} min earlier ({j.exception.bestWithinArr} → {j.exception.journeyArr})
                  </div>
                )}
              </div>
              <div className="journey-actions">
                <div className="journey-price">{fmtFare(j.fare)}</div>
                <button className="btn-ghost" disabled={changes > 0} style={{ marginTop: 8, fontSize: 12.5, padding: '6px 12px', opacity: changes > 0 ? 0.5 : 1 }} onClick={(e) => { e.stopPropagation(); select(j); }}>{changes > 0 ? 'Planning only' : 'Choose'}</button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
