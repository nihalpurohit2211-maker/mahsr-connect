import { useState, useEffect } from 'react';
import { useApp } from '../context/AppContext';
import { api } from '../services/api';

const STATIONS: any[] = [
  { id: 'B', name: 'Boisar' },
  { id: 'S', name: 'Surat' },
  { id: 'A', name: 'Ahmedabad' },
];

export default function Search({ navigate }: { navigate: (to: string) => void }) {
  const [from, setFrom] = useState('B');
  const [to, setTo] = useState('A');
  const [date, setDate] = useState('2027-01-29');
  const [party, setParty] = useState('1');
  const [mode, setMode] = useState('bullet');
  const [budgetTarget, setBudgetTarget] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [stations, setStations] = useState<typeof STATIONS>(STATIONS);

  useEffect(() => {
    api.stations().then((s: any) => { if (s) setStations(s); });
    // Read budget target from URL params (e.g. direct navigation with ?budgetTarget=1000)
    const qs = new URLSearchParams(window.location.search);
    const bt = qs.get('budgetTarget');
    if (bt) setBudgetTarget(bt);
  }, []);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (from === to) { setError('Origin and destination must differ.'); return; }
    setBusy(true);
    const params = new URLSearchParams({ from, to, mode, party });
    if (date) params.set('date', date);
    if (budgetTarget) params.set('budgetTarget', budgetTarget);
    api.search(params).then((res: any) => {
      setBusy(false);
      const sp = new URLSearchParams({ from, to, mode, party, date, count: String(res?.count || 0) });
      navigate('/results?' + sp.toString());
    }).catch((err: any) => {
      setBusy(false);
      setError(err.message || 'Search failed. Try again.');
    });
  };

  return (
    <div className="card">
      <div className="section" style={{ padding: '20px 22px' }}>
        <h2 style={{ fontSize: 20 }}>Find a train</h2>
      </div>
      <form onSubmit={handleSubmit} className="card-body" style={{ display: 'grid', gridTemplateColumns: '1fr', gap: 16 }}>
        <div className="field-row">
          <div className="field">
            <label>From</label>
            <select value={from} onChange={(e) => setFrom(e.target.value)} style={{ minHeight: 46 }}>
              {stations.map((s) => (s.id === to ? <option key={s.id} value={s.id} disabled>{s.name} (destination)</option> : <option key={s.id} value={s.id}>{s.name}</option>))}
            </select>
          </div>
          <div className="field">
            <label>To</label>
            <select value={to} onChange={(e) => setTo(e.target.value)} style={{ minHeight: 46 }}>
              {stations.map((s) => (s.id === from ? <option key={s.id} value={s.id} disabled>{s.name} (origin)</option> : <option key={s.id} value={s.id}>{s.name}</option>))}
            </select>
          </div>
        </div>
        <div className="field-row-3">
          <div className="field">
            <label>Date</label>
            <input type="date" value={date} onChange={(e) => setDate(e.target.value)} style={{ minHeight: 46 }} />
          </div>
          <div className="field">
            <label>Party</label>
            <select value={party} onChange={(e) => setParty(e.target.value)} style={{ minHeight: 46 }}>
              {[1,2,3,4,5,6].map((n) => <option key={n} value={String(n)}>{n} passenger{n > 1 ? 's' : ''}</option>)}
            </select>
          </div>
          <div className="field">
            <label>Train type</label>
            <div className="modes">
              <label><input type="radio" name="mode" value="bullet" checked={mode === 'bullet'} onChange={() => setMode('bullet')} /> Bullet only</label>
              <label><input type="radio" name="mode" value="regular" checked={mode === 'regular'} onChange={() => setMode('regular')} /> Regular rail only</label>
              <label><input type="radio" name="mode" value="both" checked={mode === 'both'} onChange={() => setMode('both')} /> Both</label>
            </div>
          </div>
        </div>
        <div className="field">
          <label>Budget target (soft, ₹)</label>
          <input type="number" value={budgetTarget} onChange={(e) => setBudgetTarget(e.target.value)} min="0" step="1" style={{ minHeight: 46 }} placeholder="e.g. 1000" />
          <p style={{ fontSize: 12, color: '#495E65', marginTop: 2 }}>Optional. Journeys over target show the exact extra cost and time gain.</p>
        </div>
        {error && <div style={{ color: '#8a1f1f', fontSize: 13, marginBottom: 10, padding: 10, background: '#F7E3E3', borderRadius: 10 }} role="alert">{error}</div>}
        <button type="submit" className="btn" disabled={busy} style={{ width: '100%' }}>
          {busy ? 'Searching…' : 'Find journeys'}
        </button>
      </form>
      <div style={{ padding: '0 22px 22px 22px', fontSize: 13, color: '#495E65' }}>
        All times Asia/Kolkata (IST). Sample operating date: 29 Jan 2027. Services are simulated; no real booking or payment.
      </div>
    </div>
  );
}
