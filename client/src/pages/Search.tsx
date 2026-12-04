import { useState, useEffect } from 'react';
import { useApp } from '../context/AppContext';
import { api } from '../services/api';

interface StationOption {
  code: string;
  name: string;
}

const DEFAULT_STATIONS: StationOption[] = [
  { code: 'B', name: 'Boisar' },
  { code: 'S', name: 'Surat' },
  { code: 'A', name: 'Ahmedabad' },
];

const OPERATING_DATES = [
  { value: '2027-01-28', label: 'Thu, 28 Jan' },
  { value: '2027-01-29', label: 'Fri, 29 Jan' },
  { value: '2027-01-30', label: 'Sat, 30 Jan' },
];

const FIRST_MILE_OPTIONS = [
  { value: 'bus', label: 'Local B1 bus' },
  { value: 'cab', label: 'Cab' },
  { value: 'station', label: 'Already at station' },
];

const LAST_MILE_OPTIONS = [
  { value: 'bus', label: 'Local A2 bus' },
  { value: 'cab', label: 'Cab' },
  { value: 'none', label: 'None' },
];

export default function Search({ navigate }: { navigate: (to: string) => void }) {
  const { scenario, t } = useApp();
  const [stations, setStations] = useState<StationOption[]>(DEFAULT_STATIONS);

  const [from, setFrom] = useState('B');
  const [to, setTo] = useState('A');
  const [date, setDate] = useState('2027-01-29');
  const [mode, setMode] = useState<'bullet' | 'regular' | 'both'>('bullet');
  const [firstMile, setFirstMile] = useState<'bus' | 'cab' | 'station'>('bus');
  const [lastMile, setLastMile] = useState<'bus' | 'cab' | 'none'>('bus');

  const [party, setParty] = useState('1');
  const [budget, setBudget] = useState('');
  const [budgetMode, setBudgetMode] = useState<'soft' | 'strict'>('soft');
  const [budgetScope, setBudgetScope] = useState<'rail' | 'door'>('rail');
  const [stepFree, setStepFree] = useState(false);

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  // Inline assisted planning state
  const [planOpen, setPlanOpen] = useState(false);
  const [planQuery, setPlanQuery] = useState('');
  const [planBusy, setPlanBusy] = useState(false);
  const [planSpoken, setPlanSpoken] = useState('');
  const [planFollowup, setPlanFollowup] = useState<string | null>(null);

  useEffect(() => {
    api
      .stations()
      .then((list) => {
        if (Array.isArray(list) && list.length > 0) {
          setStations(
            list.map((s: any) => ({
              code: s.code || s.id,
              name: s.name,
            }))
          );
        }
      })
      .catch(() => {});

    const qs = new URLSearchParams(window.location.search);
    if (qs.get('from')) setFrom(qs.get('from')!);
    if (qs.get('to')) setTo(qs.get('to')!);
    if (qs.get('date')) setDate(qs.get('date')!);
    const qMode = qs.get('mode');
    if (qMode === 'bullet' || qMode === 'regular' || qMode === 'both') setMode(qMode);
    if (qs.get('firstMile')) {
      const fm = qs.get('firstMile')!;
      if (fm === 'bus' || fm === 'cab' || fm === 'station') setFirstMile(fm);
    }
    if (qs.get('lastMile')) {
      const lm = qs.get('lastMile')!;
      if (lm === 'bus' || lm === 'cab' || lm === 'none') setLastMile(lm);
    }
    if (qs.get('party')) setParty(qs.get('party')!);
    const bt = qs.get('budget') || qs.get('budgetTarget');
    if (bt) setBudget(bt);
    if (qs.get('budgetMode') === 'strict' || qs.get('budgetMode') === 'soft') {
      setBudgetMode(qs.get('budgetMode') as 'soft' | 'strict');
    }
    if (qs.get('budgetScope') === 'door' || qs.get('budgetScope') === 'rail') {
      setBudgetScope(qs.get('budgetScope') as 'rail' | 'door');
    }
    if (qs.get('stepFree') === 'true') setStepFree(true);
  }, []);

  const buildSearchParams = (overrideDate?: string) => {
    const sp = new URLSearchParams({
      from,
      to,
      date: overrideDate || date || scenario?.date || '2027-01-29',
      mode,
      party,
      firstMile,
      lastMile,
    });
    if (budget.trim()) {
      if (budgetMode === 'soft') {
        sp.set('budgetTarget', budget.trim());
      } else {
        sp.set('budget', budget.trim());
      }
      sp.set('budgetMode', budgetMode);
      sp.set('budgetScope', budgetScope);
    }
    if (stepFree) sp.set('stepFree', 'true');
    return sp;
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (from === to) {
      setError('Origin and destination must be different.');
      return;
    }
    setBusy(true);
    const sp = buildSearchParams();
    navigate('/results?' + sp.toString());
  };

  const handleSwap = () => {
    setFrom(to);
    setTo(from);
  };

  const handleInlinePlan = async () => {
    if (!planQuery.trim()) return;
    setPlanBusy(true);
    setPlanSpoken('');
    setPlanFollowup(null);
    try {
      const res: any = await api.guide({ query: planQuery });
      const pf = res?.parsedFields || {};
      if (pf.from) setFrom(pf.from);
      if (pf.to) setTo(pf.to);
      if (pf.date && OPERATING_DATES.some((d) => d.value === pf.date)) setDate(pf.date);
      if (pf.mode === 'bullet' || pf.mode === 'regular' || pf.mode === 'both') setMode(pf.mode);
      if (pf.budget != null) {
        setBudget(String(pf.budget));
        setBudgetMode('strict');
      }
      if (pf.stepFree) setStepFree(true);
      setPlanSpoken(res?.spoken || '');
      setPlanFollowup(res?.followup || null);
    } catch {
      setPlanSpoken('Could not parse request right now. Adjust the fields above directly.');
    } finally {
      setPlanBusy(false);
    }
  };

  return (
    <section className="search-cover" aria-label="Find a train">
      <style>{`
        .search-cover {
          position: relative;
          min-height: calc(100svh - 73px);
          background-color: #dce7e4;
          background-image: url('/art/corridor.png');
          background-size: cover;
          background-position: right center;
          background-repeat: no-repeat;
          display: flex;
          align-items: center;
          padding: 28px clamp(16px, 4vw, 48px);
        }
        .search-wrap {
          width: min(1280px, 100%);
          margin: 0 auto;
          display: flex;
          flex-direction: column;
          align-items: flex-start;
          gap: 12px;
        }
        .search-phone-art {
          display: none;
          width: 100%;
          height: 185px;
          object-fit: cover;
          object-position: right center;
          border-radius: 14px;
          border: 1px solid var(--border);
        }
        .search-panel {
          width: 100%;
          max-width: 480px;
          background: #ffffff;
          border: 1px solid var(--border);
          border-radius: var(--radius);
          box-shadow: var(--shadow-lg);
          padding: 22px 24px;
        }
        .search-caption {
          margin-left: auto;
          font-size: 12px;
          font-weight: 600;
          color: #132744;
          background: rgba(255, 255, 255, 0.88);
          padding: 4px 10px;
          border-radius: 999px;
          border: 1px solid var(--border);
        }
        .seg-group {
          display: grid;
          grid-template-columns: repeat(3, minmax(0, 1fr));
          gap: 6px;
        }
        .seg-btn {
          min-height: var(--touch);
          padding: 8px 10px;
          border: 1px solid var(--border-strong);
          border-radius: var(--radius-sm);
          background: #fff;
          color: var(--text);
          font-size: 13.5px;
          font-weight: 600;
          text-align: center;
          line-height: 1.25;
        }
        .seg-btn[aria-pressed="true"] {
          background: var(--teal-soft);
          border-color: var(--teal);
          color: var(--teal-dark);
          font-weight: 700;
        }
        .search-prefs {
          border: 1px solid var(--border);
          border-radius: var(--radius-sm);
          padding: 10px 12px;
          background: var(--bg);
        }
        .search-prefs summary {
          cursor: pointer;
          font-size: 13.5px;
          font-weight: 650;
          color: var(--teal-dark);
          min-height: 28px;
          display: flex;
          align-items: center;
        }
        @media (max-width: 720px) {
          .search-cover {
            background-image: none;
            background-color: var(--bg);
            min-height: auto;
            padding: 14px 12px 24px;
            display: block;
          }
          .search-phone-art {
            display: block;
          }
          .search-panel {
            max-width: 100%;
            padding: 18px 16px;
            box-shadow: var(--shadow);
          }
          .search-caption {
            margin-left: 0;
          }
        }
      `}</style>

      <div className="search-wrap">
        <img
          src="/art/corridor.png"
          alt="Illustrative Mumbai–Ahmedabad high-speed rail corridor"
          className="search-phone-art"
        />

        <div className="search-panel">
          <div className="eyebrow">{t('search.eyebrow')}</div>
          <h1 style={{ fontSize: 'clamp(24px, 2.8vw, 32px)', marginBottom: 4 }}>{t('search.title')}</h1>
          <p style={{ fontSize: 14, marginBottom: 16 }}>
            {t('search.subtitle')}
          </p>

          <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            {/* Route */}
            <div style={{ display: 'grid', gridTemplateColumns: '1fr auto 1fr', gap: 8, alignItems: 'end' }}>
              <div className="field" style={{ marginBottom: 0 }}>
                <label htmlFor="search-from">{t('search.from')}</label>
                <select id="search-from" value={from} onChange={(e) => setFrom(e.target.value)}>
                  {stations.map((s) => (
                    <option key={s.code} value={s.code} disabled={s.code === to}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </div>
              <button
                type="button"
                className="btn-outline"
                onClick={handleSwap}
                aria-label="Swap origin and destination"
                title="Swap origin and destination"
                style={{ padding: '0 10px', minWidth: 44 }}
              >
                ⇄
              </button>
              <div className="field" style={{ marginBottom: 0 }}>
                <label htmlFor="search-to">{t('search.to')}</label>
                <select id="search-to" value={to} onChange={(e) => setTo(e.target.value)}>
                  {stations.map((s) => (
                    <option key={s.code} value={s.code} disabled={s.code === from}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* 3 Adjacent Dates */}
            <div>
              <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: 6 }}>
                {t('search.date')}
              </div>
              <div className="seg-group" role="group" aria-label="Travel date">
                {OPERATING_DATES.map((d) => (
                  <button
                    key={d.value}
                    type="button"
                    className="seg-btn"
                    aria-pressed={date === d.value}
                    onClick={() => setDate(d.value)}
                  >
                    {d.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Segmented Rail Mode */}
            <div>
              <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: 6 }}>
                {t('search.trainType')}
              </div>
              <div className="seg-group" role="group" aria-label="Train type">
                {(
                  [
                    { value: 'bullet', label: t('search.bulletOnly') },
                    { value: 'regular', label: t('search.regularOnly') },
                    { value: 'both', label: t('search.bothFallback') },
                  ] as const
                ).map((m) => (
                  <button
                    key={m.value}
                    type="button"
                    className="seg-btn"
                    aria-pressed={mode === m.value}
                    onClick={() => setMode(m.value)}
                  >
                    {m.label}
                  </button>
                ))}
              </div>
              <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 6 }}>
                {t('search.scopeNote')}
              </div>
            </div>

            {/* Start from home & Add onward travel */}
            <div className="field-row">
              <div className="field" style={{ marginBottom: 0 }}>
                <label htmlFor="search-first-mile">{t('search.startFromHome')}</label>
                <select
                  id="search-first-mile"
                  value={firstMile}
                  onChange={(e) => setFirstMile(e.target.value as 'bus' | 'cab' | 'station')}
                >
                  {FIRST_MILE_OPTIONS.map((o) => (
                    <option key={o.value} value={o.value}>
                      {o.label}
                    </option>
                  ))}
                </select>
              </div>
              <div className="field" style={{ marginBottom: 0 }}>
                <label htmlFor="search-last-mile">{t('search.onwardTravel')}</label>
                <select
                  id="search-last-mile"
                  value={lastMile}
                  onChange={(e) => setLastMile(e.target.value as 'bus' | 'cab' | 'none')}
                >
                  {LAST_MILE_OPTIONS.map((o) => (
                    <option key={o.value} value={o.value}>
                      {o.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Optional preferences folded */}
            <details className="search-prefs">
              <summary>Optional preferences (budget, step-free, party)</summary>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 12, marginTop: 12 }}>
                <div className="field-row">
                  <div className="field" style={{ marginBottom: 0 }}>
                    <label htmlFor="search-party">Travellers</label>
                    <select id="search-party" value={party} onChange={(e) => setParty(e.target.value)}>
                      {[1, 2, 3, 4, 5, 6].map((n) => (
                        <option key={n} value={String(n)}>
                          {n} adult{n > 1 ? 's' : ''}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="field" style={{ marginBottom: 0 }}>
                    <label htmlFor="search-budget">Budget (₹)</label>
                    <input
                      id="search-budget"
                      type="number"
                      min="0"
                      step="10"
                      value={budget}
                      onChange={(e) => setBudget(e.target.value)}
                      placeholder="e.g. 1000"
                    />
                  </div>
                </div>

                <div className="field-row">
                  <div className="field" style={{ marginBottom: 0 }}>
                    <label htmlFor="search-budget-mode">Budget rule</label>
                    <select
                      id="search-budget-mode"
                      value={budgetMode}
                      onChange={(e) => setBudgetMode(e.target.value as 'soft' | 'strict')}
                    >
                      <option value="soft">Soft target (show 1 faster option)</option>
                      <option value="strict">Strict cap (hide over-budget)</option>
                    </select>
                  </div>
                  <div className="field" style={{ marginBottom: 0 }}>
                    <label htmlFor="search-budget-scope">Budget applies to</label>
                    <select
                      id="search-budget-scope"
                      value={budgetScope}
                      onChange={(e) => setBudgetScope(e.target.value as 'rail' | 'door')}
                    >
                      <option value="rail">Rail fare only</option>
                      <option value="door">Door-to-door total</option>
                    </select>
                  </div>
                </div>

                <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 14, fontWeight: 600, cursor: 'pointer', minHeight: 36 }}>
                  <input
                    type="checkbox"
                    checked={stepFree}
                    onChange={(e) => setStepFree(e.target.checked)}
                    style={{ width: 18, height: 18, accentColor: 'var(--teal)', minHeight: 'auto' }}
                  />
                  Step-free access required (lifts &amp; ramps only)
                </label>
              </div>
            </details>

            {error && (
              <div className="status error" role="alert">
                {error}
              </div>
            )}

            <button type="submit" className="btn" disabled={busy} style={{ width: '100%' }}>
              {busy ? 'Searching…' : `${t('search.findJourneys')} →`}
            </button>
          </form>

          {/* Inline Assisted Planning */}
          <div style={{ marginTop: 14, paddingTop: 12, borderTop: '1px solid var(--border-soft)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <button
                type="button"
                className="btn-outline"
                onClick={() => setPlanOpen((v) => !v)}
                aria-expanded={planOpen}
                style={{ fontSize: 13.5, padding: '8px 12px' }}
              >
                {planOpen ? 'Hide assisted planning' : t('search.describeWords')}
              </button>
              <a
                href="/plan"
                onClick={(e) => {
                  e.preventDefault();
                  navigate('/plan');
                }}
                style={{ fontSize: 13.5, fontWeight: 650 }}
              >
                Open Help me plan →
              </a>
            </div>

            {planOpen && (
              <div style={{ marginTop: 12, padding: 12, background: 'var(--bg)', borderRadius: 10, border: '1px solid var(--border)' }}>
                <label htmlFor="inline-plan-input" style={{ display: 'block', fontSize: 12, fontWeight: 700, color: 'var(--text-muted)', marginBottom: 6, textTransform: 'uppercase' }}>
                  Ask in plain words
                </label>
                <div style={{ display: 'flex', gap: 8 }}>
                  <input
                    id="inline-plan-input"
                    value={planQuery}
                    onChange={(e) => setPlanQuery(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleInlinePlan();
                      }
                    }}
                    placeholder="e.g. 28 Jan bullet under ₹1000"
                    style={{ flex: 1, minWidth: 0 }}
                  />
                  <button type="button" className="btn-ghost" onClick={handleInlinePlan} disabled={planBusy || !planQuery.trim()}>
                    {planBusy ? '…' : 'Apply'}
                  </button>
                </div>
                {planSpoken && <p style={{ fontSize: 13, marginTop: 8, color: 'var(--text)' }}>{planSpoken}</p>}
                {planFollowup && (
                  <div className="status warn" style={{ marginTop: 8, display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                    <span>{planFollowup}</span>
                    {planFollowup.includes('29 Jan') && (
                      <button
                        type="button"
                        className="btn-outline"
                        style={{ padding: '4px 10px', fontSize: 12.5 }}
                        onClick={() => {
                          setDate('2027-01-29');
                          setPlanFollowup(null);
                        }}
                      >
                        Switch to 29 Jan
                      </button>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        <span className="search-caption">Illustrative corridor · Sample services · All times IST</span>
      </div>
    </section>
  );
}
