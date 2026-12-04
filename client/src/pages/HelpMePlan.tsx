import { useState } from 'react';
import { api } from '../services/api';

const STATION_NAMES: Record<string, string> = {
  B: 'Boisar',
  S: 'Surat',
  A: 'Ahmedabad',
};

const QUICK_PROMPTS = [
  'Boisar to Ahmedabad on 29 Jan',
  '28 Jan bullet under ₹1000',
  'Step-free Boisar to Ahmedabad',
  'Cheapest Boisar to Ahmedabad',
];

export default function HelpMePlan({ navigate }: { navigate: (to: string) => void }) {
  const [query, setQuery] = useState('');
  const [busy, setBusy] = useState(false);
  const [spoken, setSpoken] = useState('');
  const [followup, setFollowup] = useState<string | null>(null);
  const [hasParsed, setHasParsed] = useState(false);

  // Editable chip state
  const [from, setFrom] = useState('B');
  const [to, setTo] = useState('A');
  const [date, setDate] = useState('2027-01-29');
  const [mode, setMode] = useState<'bullet' | 'regular' | 'both'>('bullet');
  const [budget, setBudget] = useState('');
  const [stepFree, setStepFree] = useState(false);

  const runGuide = async (text: string) => {
    if (!text.trim()) return;
    setBusy(true);
    setSpoken('');
    setFollowup(null);
    try {
      const res: any = await api.guide({ query: text });
      const pf = res?.parsedFields || {};
      if (pf.from && STATION_NAMES[pf.from]) setFrom(pf.from);
      if (pf.to && STATION_NAMES[pf.to]) setTo(pf.to);
      if (pf.date) setDate(pf.date);
      if (pf.mode === 'bullet' || pf.mode === 'regular' || pf.mode === 'both') setMode(pf.mode);
      if (pf.budget != null) setBudget(String(pf.budget));
      if (typeof pf.stepFree === 'boolean') setStepFree(pf.stepFree);
      setHasParsed(true);
      setSpoken(res?.spoken || '');
      setFollowup(res?.followup || null);
    } catch {
      setSpoken('Unable to parse right now. Edit the journey chips below and view results directly.');
      setHasParsed(true);
    } finally {
      setBusy(false);
    }
  };

  const buildParams = (overrideDate?: string) => {
    const sp = new URLSearchParams({
      from,
      to,
      date: overrideDate || date,
      mode,
      party: '1',
      firstMile: 'bus',
      lastMile: 'bus',
    });
    if (budget.trim()) {
      sp.set('budget', budget.trim());
      sp.set('budgetMode', 'strict');
      sp.set('budgetScope', 'rail');
    }
    if (stepFree) sp.set('stepFree', 'true');
    return sp;
  };

  const goToResults = (overrideDate?: string) => {
    if (from === to) return;
    navigate('/results?' + buildParams(overrideDate).toString());
  };

  const goToSearch = () => {
    navigate('/search?' + buildParams().toString());
  };

  return (
    <div className="wrap" style={{ maxWidth: 820 }}>
      <div className="eyebrow">Assisted planning</div>
      <h1>Help me plan</h1>
      <p style={{ marginBottom: 20 }}>
        Describe your trip in plain words or tap a suggestion. Recognized values become editable chips before you search.
      </p>

      <div className="card" style={{ marginBottom: 20 }}>
        <div className="card-body">
          <label htmlFor="plan-query" style={{ display: 'block', fontSize: 12, fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: 8 }}>
            Your request
          </label>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <input
              id="plan-query"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') runGuide(query);
              }}
              placeholder="e.g. Boisar to Ahmedabad on 28 Jan under ₹1000"
              style={{ flex: 1, minWidth: 220 }}
            />
            <button type="button" className="btn" disabled={busy || !query.trim()} onClick={() => runGuide(query)}>
              {busy ? 'Checking…' : 'Check options'}
            </button>
          </div>

          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 12 }}>
            {QUICK_PROMPTS.map((p) => (
              <button
                key={p}
                type="button"
                className="btn-outline"
                style={{ padding: '6px 12px', fontSize: 13 }}
                onClick={() => {
                  setQuery(p);
                  runGuide(p);
                }}
              >
                {p}
              </button>
            ))}
          </div>

          {spoken && (
            <div className="call" role="status" style={{ marginBottom: 0 }}>
              {spoken}
            </div>
          )}

          {followup && (
            <div className="status warn" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
              <span>{followup}</span>
              {followup.includes('29 Jan') && (
                <button
                  type="button"
                  className="btn"
                  style={{ padding: '6px 14px', fontSize: 13.5 }}
                  onClick={() => {
                    setDate('2027-01-29');
                    setFollowup(null);
                    goToResults('2027-01-29');
                  }}
                >
                  Yes, switch to 29 Jan →
                </button>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Editable chips */}
      <div className="card">
        <div className="section">
          <div>
            <h2 style={{ marginBottom: 2 }}>Recognized journey fields</h2>
            <p style={{ fontSize: 13.5 }}>
              {hasParsed ? 'Edit any chip below before viewing results.' : 'Adjust these chips directly or parse a sentence above.'}
            </p>
          </div>
        </div>
        <div className="card-body" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <div className="field-row">
            <div className="field" style={{ marginBottom: 0 }}>
              <label htmlFor="chip-from">From</label>
              <select id="chip-from" value={from} onChange={(e) => setFrom(e.target.value)}>
                {Object.entries(STATION_NAMES).map(([code, name]) => (
                  <option key={code} value={code} disabled={code === to}>
                    {name}
                  </option>
                ))}
              </select>
            </div>
            <div className="field" style={{ marginBottom: 0 }}>
              <label htmlFor="chip-to">To</label>
              <select id="chip-to" value={to} onChange={(e) => setTo(e.target.value)}>
                {Object.entries(STATION_NAMES).map(([code, name]) => (
                  <option key={code} value={code} disabled={code === from}>
                    {name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="field-row-3">
            <div className="field" style={{ marginBottom: 0 }}>
              <label htmlFor="chip-date">Date</label>
              <select id="chip-date" value={date} onChange={(e) => setDate(e.target.value)}>
                <option value="2027-01-28">Thu, 28 Jan 2027</option>
                <option value="2027-01-29">Fri, 29 Jan 2027</option>
                <option value="2027-01-30">Sat, 30 Jan 2027</option>
              </select>
            </div>
            <div className="field" style={{ marginBottom: 0 }}>
              <label htmlFor="chip-mode">Train type</label>
              <select id="chip-mode" value={mode} onChange={(e) => setMode(e.target.value as 'bullet' | 'regular' | 'both')}>
                <option value="bullet">Bullet only</option>
                <option value="regular">Regular only</option>
                <option value="both">Both</option>
              </select>
            </div>
            <div className="field" style={{ marginBottom: 0 }}>
              <label htmlFor="chip-budget">Budget cap (₹)</label>
              <input
                id="chip-budget"
                type="number"
                min="0"
                step="10"
                value={budget}
                onChange={(e) => setBudget(e.target.value)}
                placeholder="No cap"
              />
            </div>
          </div>

          <label style={{ display: 'inline-flex', alignItems: 'center', gap: 8, fontSize: 14, fontWeight: 600, cursor: 'pointer', minHeight: 36 }}>
            <input
              type="checkbox"
              checked={stepFree}
              onChange={(e) => setStepFree(e.target.checked)}
              style={{ width: 18, height: 18, accentColor: 'var(--teal)', minHeight: 'auto' }}
            />
            Step-free access required
          </label>

          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', paddingTop: 4 }}>
            <button type="button" className="btn" onClick={() => goToResults()} disabled={from === to} style={{ flex: 1, minWidth: 200 }}>
              View matching journeys →
            </button>
            <button type="button" className="btn-outline" onClick={goToSearch}>
              Edit in full search
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
