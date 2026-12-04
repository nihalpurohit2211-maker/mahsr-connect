import { useState, useEffect, useCallback } from 'react';
import { useApp } from '../context/AppContext';
import { api } from '../services/api';

function seatParts(label: string) {
  const m = /^([A-Z]\d+)\/(\d+)([A-Z])$/.exec(String(label));
  return m ? { coach: m[1], row: m[2], letter: m[3] } : null;
}

function suggestBlock(availability: any[], count: number) {
  if (count <= 1 || !Array.isArray(availability)) return null;
  for (const coach of availability) {
    const coachSeats = coach && Array.isArray(coach.seats) ? coach.seats : [];
    const byRow: Record<number, any[]> = {};
    for (const s of coachSeats) {
      (byRow[s.row] = byRow[s.row] || []).push(s);
    }
    for (const row of Object.keys(byRow).map(Number).sort((a, b) => a - b)) {
      const seats = byRow[row];
      let run = 0;
      for (let i = 0; i < seats.length; i++) {
        if (seats[i].free) {
          run++;
          if (run === count) return seats.slice(i - count + 1, i + 1).map((s) => coach.coach + '/' + s.label);
        } else {
          run = 0;
        }
      }
    }
  }
  return null;
}

export default function SeatSelection({ navigate }: { navigate: (to: string) => void }) {
  const { scenario } = useApp();
  const raw = sessionStorage.getItem('mahsr_selected_journey');
  const party = parseInt(sessionStorage.getItem('mahsr_party') || '1', 10);
  const journey = raw ? JSON.parse(raw) : null;
  const serviceId = journey?.legs?.[0]?.serviceId || (scenario?.defaultService || 'H1');
  const fromSt = journey?.legs?.[0]?.from || 'B';
  const toSt = journey?.legs?.[journey.legs.length - 1]?.to || 'A';

  const [seats, setSeats] = useState<any>(null);
  const [selected, setSelected] = useState<string[]>([]);
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    api.seats(serviceId, fromSt, toSt).then((res: any) => setSeats(res)).catch((e: any) => setError(e.message || 'Seats unavailable')).finally(() => setBusy(false));
  }, [serviceId, fromSt, toSt]);

  const validSelected = useCallback(() => {
    if (!seats) return selected;
    const free = new Set<string>();
    for (const coach of seats.availability) {
      for (const s of coach.seats) {
        if (s.free) free.add(coach.coach + '/' + s.label);
      }
    }
    return selected.filter((s) => free.has(s));
  }, [seats, selected]);

  const [active, setActive] = useState<string[]>(() => validSelected());

  useEffect(() => {
    setActive(validSelected());
  }, [validSelected]);

  const isSelected = (label: string) => active.includes(label);
  const isSuggested = (label: string) => {
    if (party <= 1 || active.length > 0) return false;
    const block = suggestBlock(seats.availability, party);
    return block ? block.includes(label) : false;
  };

  const toggle = (coach: string, label: string, free: boolean) => {
    if (!free) return;
    const full = coach + '/' + label;
    setActive((p) => (p.includes(full) ? p.filter((s) => s !== full) : [...p, full]));
  };

  const selectSuggested = () => {
    if (party <= 1 || !seats) return;
    const block = suggestBlock(seats.availability, party);
    if (block) setActive(block);
  };

  if (busy) return <div style={{ padding: 60, textAlign: 'center', color: '#495E65' }}>Loading seat map…</div>;
  if (error) return <div style={{ padding: 60, textAlign: 'center', color: '#8a1f1f' }}>{error}</div>;
  if (!seats) return null;

  const canContinue = active.length === party;

  return (
    <div className="card">
      <div className="section" style={{ padding: '16px 22px' }}>
        <div>
          <h2>Choose your seat{party > 1 ? 's' : ''}</h2>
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
                const hasSelected = active.some((s) => s.startsWith(coach.coach + '/'));
                return (
                  <g key={coach.coach}>
                    <rect x={x} y={22} width={120} height={46} rx={6} fill={hasSelected ? '#F7B53B' : '#E5E9DF'} stroke={hasSelected ? '#8E631D' : '#889895'} strokeWidth={hasSelected ? 3 : 2} />
                    <rect x={x + 22} y={22} width={10} height={14} fill="#556C73" />
                    <rect x={x + 88} y={22} width={10} height={14} fill="#556C73" />
                    <text x={x + 60} y={52} textAnchor="middle" fontSize={13} fill={hasSelected ? '#132744' : '#495E65'} fontWeight={700}>{coach.coach}</text>
                    <text x={x + 60} y={72} textAnchor="middle" fontSize={11} fill="#495E65">{hasSelected ? active.filter((s) => s.startsWith(coach.coach + '/')).length + ' selected' : 'available'}</text>
                  </g>
                );
              })}
            </svg>
            <div style={{ fontSize: 11, color: '#495E65', marginTop: 6, display: 'flex', gap: 16, alignItems: 'center' }}>
              <span>Selected {active.length} of {party}</span>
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
                    const full = coach.coach + '/' + s.label;
                    const chosen = isSelected(full);
                    const suggested = isSuggested(full);
                    const free = s.free;
                    return (
                      <button
                        key={full}
                        className={chosen ? 'chosen' : (suggested ? 'suggested' : (free ? '' : 'taken'))}
                        onClick={() => toggle(coach.coach, s.label, free)}
                        disabled={!free}
                        title={`${s.label} ${free ? 'available' : 'taken'}${s.window ? ' · window' : ''}${chosen ? ' · selected' : ''}${suggested ? ' · suggested' : ''}`}
                      >
                        {s.letter}
                      </button>
                    );
                  });
                })}
              </div>
              {party > 1 && !active.some((s) => s.startsWith(coach.coach + '/')) && (
                <div style={{ fontSize: 11.5, color: '#7a5a0a', marginTop: 4, textAlign: 'center' }}>
                  Suggested block: {suggestBlock([coach], party)?.join(', ') || '—'}
                </div>
              )}
            </div>
          ))}
          {party > 1 && active.length === 0 && (
            <div style={{ marginTop: 10, padding: 10, background: '#F4E7C7', borderRadius: 10, fontSize: 12.5, color: '#7a5a0a', textAlign: 'center' }}>
              Pick {party} adjacent seats, or use “Select suggested block” below.
              <button className="btn-outline" style={{ marginLeft: 8, minHeight: 30, padding: '2px 8px', fontSize: 12 }} onClick={selectSuggested} disabled={!suggestBlock(seats, party)}>Select suggested block</button>
            </div>
          )}
        </div>
        <div>
          <p style={{ fontWeight: 650, marginBottom: 8, fontSize: 14 }}>Selected: <span style={{ color: '#006B68', fontWeight: 700 }}>{active.length ? active.join(', ') : '—'}</span></p>
          <p style={{ fontSize: 13, color: '#495E65', marginBottom: 16 }}>Pick any free seat. Default demo seat is C2/12A (window).</p>
          <button className="btn" disabled={!canContinue} style={{ width: '100%' }} onClick={() => {
            sessionStorage.setItem('mahsr_seats', JSON.stringify(active.map((label) => {
              const sp = seatParts(label);
              return { serviceId, coach: sp!.coach, seat: sp!.row + sp!.letter, from: fromSt, to: toSt, segmentIndex: 0 };
            })));
            navigate('/review');
          }}>Continue to review</button>
        </div>
      </div>
    </div>
  );
}
