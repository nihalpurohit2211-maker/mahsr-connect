import { useState, useEffect } from 'react';
import { useApp } from '../context/AppContext';
import { api } from '../services/api';

function seatParts(label: string) {
  const m = /^([A-Z]\d+)\/(\d+)([A-Z])$/.exec(String(label));
  return m ? { coach: m[1], row: m[2], letter: m[3] } : null;
}

export default function SeatSelection({ navigate }: { navigate: (to: string) => void }) {
  const { scenario } = useApp();
  const raw = sessionStorage.getItem('mahsr_selected_journey');
  const party = sessionStorage.getItem('mahsr_party') || '1';
  const journey = raw ? JSON.parse(raw) : null;
  const serviceId = journey?.legs?.[0]?.serviceId || (scenario?.defaultService || 'H1');
  const fromSt = journey?.legs?.[0]?.from || 'B';
  const toSt = journey?.legs?.[journey.legs.length - 1]?.to || 'A';

  const [seats, setSeats] = useState<any>(null);
  const [selected, setSelected] = useState<string | null>(scenario?.defaultSeat || 'C2/12A');
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    api.seats(serviceId, fromSt, toSt).then((res: any) => setSeats(res)).catch((e: any) => setError(e.message || 'Seats unavailable')).finally(() => setBusy(false));
  }, [serviceId, fromSt, toSt]);

  if (busy) return <div style={{ padding: 60, textAlign: 'center', color: '#495E65' }}>Loading seat map…</div>;
  if (error) return <div style={{ padding: 60, textAlign: 'center', color: '#8a1f1f' }}>{error}</div>;
  if (!seats) return null;

  const choose = (coach: string, label: string, free: boolean) => {
    if (!free) return;
    setSelected(coach + '/' + label);
  };

  return (
    <div className="card">
      <div className="section" style={{ padding: '16px 22px' }}>
        <div>
          <h2>Choose your seat</h2>
          <p style={{ fontSize: 13, color: '#495E65', marginTop: 4 }}>{serviceId} · {fromSt} → {toSt} · party of {party}</p>
        </div>
      </div>
      <div className="card-body" style={{ display: 'grid', gridTemplateColumns: '270px 1fr', gap: 20 }}>
        <div>
          <div className="train-diagram">
            <svg className="train-svg" viewBox="0 0 560 90" role="img" aria-label="Train formation C1-C4">
              <rect width="560" height="90" fill="#F3F5ED" />
              {[...seats.availability].map((coach: any, i) => {
                const x = 20 + i * 132;
                const isSelected = coach.coach === (selected ? selected.split('/')[0] : '');
                return (
                  <g key={coach.coach}>
                    <rect x={x} y={22} width={120} height={46} rx={6} fill={isSelected ? '#F7B53B' : '#E5E9DF'} stroke={isSelected ? '#8E631D' : '#889895'} strokeWidth={isSelected ? 3 : 2} />
                    <rect x={x + 22} y={22} width={10} height={14} fill="#556C73" />
                    <rect x={x + 88} y={22} width={10} height={14} fill="#556C73" />
                    <text x={x + 60} y={52} textAnchor="middle" fontSize={13} fill={isSelected ? '#132744' : '#495E65'} fontWeight={700}>{coach.coach}</text>
                    <text x={x + 60} y={72} textAnchor="middle" fontSize={11} fill="#495E65">{isSelected ? 'selected' : 'available'}</text>
                  </g>
                );
              })}
            </svg>
            <div style={{ fontSize: 11, color: '#495E65', marginTop: 6, display: 'flex', gap: 16, alignItems: 'center' }}>
              <span><span className="dot"></span> Door</span>
              <span>Coach {selected ? selected.split('/')[0] : '—'} selected</span>
            </div>
          </div>
        </div>
        <div>
          <p style={{ fontWeight: 650, marginBottom: 8, fontSize: 14 }}>Coach &amp; seat</p>
          {seats.availability.map((coach: any) => (
            <div key={coach.coach} style={{ marginBottom: 12 }}>
              <div style={{ fontWeight: 700, marginBottom: 6, fontSize: 13 }}>{coach.coach}</div>
              <div className="seats-grid">
                {['', 11, 12, 13, 14].map((r, ri) => {
                  if (ri === 0) return <div key={r} style={{ fontSize: 11, color: '#495E65' }}>{r || ''}</div>;
                  return coach.seats.filter((s: any) => s.row === r).map((s: any) => {
                    const chosen = selected === coach.coach + '/' + s.label;
                    const free = s.free;
                    return (
                      <button
                        key={s.label}
                        className={chosen ? 'chosen' : (free ? '' : 'taken')}
                        onClick={() => choose(coach.coach, s.label, free)}
                        disabled={!free}
                        title={`${s.label} ${free ? 'available' : 'taken'}${s.window ? ' · window' : ''}`}
                      >
                        {s.letter}
                      </button>
                    );
                  });
                })}
              </div>
              <div className="seat-legend">
                <span><span className="dot window"></span> Window</span>
                <span>A, D</span>
              </div>
            </div>
          ))}
        </div>
        <div>
          <p style={{ fontWeight: 650, marginBottom: 8, fontSize: 14 }}>Selected: <span style={{ color: '#006B68', fontWeight: 700 }}>{selected || '—'}</span></p>
          <p style={{ fontSize: 13, color: '#495E65', marginBottom: 16 }}>Pick any free seat. Default demo seat is C2/12A (window).</p>
          <button className="btn" disabled={!selected} style={{ width: '100%' }} onClick={() => {
            const sp = seatParts(selected || '');
            if (!sp) return;
            sessionStorage.setItem('mahsr_seat', JSON.stringify({ serviceId, coach: sp.coach, seat: sp.row + sp.letter, from: fromSt, to: toSt, segmentIndex: 0 }));
            navigate('/review');
          }}>Continue to review</button>
        </div>
      </div>
    </div>
  );
}
