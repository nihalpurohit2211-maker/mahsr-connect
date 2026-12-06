import { useState, useEffect, useRef } from 'react';
import { api } from '../services/api';
import { useApp } from '../context/AppContext';
import { ALL_STATION_CODES, translateStation } from '../i18n/translations';
import Icon from '../components/Icon';
import './journey-planning.css';

const QUICK_PROMPTS = [
  'Boisar to Ahmedabad on 29 Jan',
  'Mumbai BKC to Vadodara on 14 Feb',
  '28 Jan bullet under ₹1000',
  'Step-free Boisar to Ahmedabad',
  'Cheapest Boisar to Ahmedabad',
];

const FALLBACK_DATES: [string, string][] = [
  ['2027-01-28', 'Thu, 28 Jan 2027'],
  ['2027-01-29', 'Fri, 29 Jan 2027'],
  ['2027-01-30', 'Sat, 30 Jan 2027'],
];

const TRAIN_TYPES = { bullet: 'Bullet only', regular: 'Local only', both: 'Bullet and local' };
const PRIORITIES = {
  convenience: 'Recommended (convenience)',
  fastest: 'Fastest arrival',
  cheapest: 'Lowest door to door total',
  effort: 'Least effort',
};

function loadStepFreePref(): boolean {
  try {
    const raw = localStorage.getItem('mahsr_a11y_profile');
    if (!raw) return false;
    const parsed = JSON.parse(raw);
    return Boolean(parsed?.stepFreeRequired);
  } catch {
    return false;
  }
}

export default function HelpMePlan({ navigate }: { navigate: (to: string) => void }) {
  const { lang } = useApp();
  const [query, setQuery] = useState('');
  const [busy, setBusy] = useState(false);
  const [spoken, setSpoken] = useState('');
  const [followup, setFollowup] = useState<string | null>(null);
  const [provider, setProvider] = useState<string | null>(null);
  const [hasParsed, setHasParsed] = useState(false);
  const [listening, setListening] = useState(false);
  const [voiceNote, setVoiceNote] = useState('');
  const recognitionRef = useRef<any>(null);
  const [calendarDates, setCalendarDates] = useState<[string, string][]>(FALLBACK_DATES);

  // Editable field state
  const [from, setFrom] = useState('BSR');
  const [to, setTo] = useState('ADI');
  const [date, setDate] = useState('2027-01-29');
  const [mode, setMode] = useState<'bullet' | 'regular' | 'both'>('bullet');
  const [budget, setBudget] = useState('');
  const [sort, setSort] = useState<'convenience' | 'fastest' | 'cheapest' | 'effort'>('convenience');
  const [stepFree, setStepFree] = useState(() => loadStepFreePref());

  useEffect(() => {
    api
      .calendar()
      .then((cal) => {
        if (cal && Array.isArray(cal.dates) && cal.dates.length > 0) {
          const fmt = new Intl.DateTimeFormat('en-IN', {
            weekday: 'short',
            day: 'numeric',
            month: 'short',
            year: 'numeric',
            timeZone: 'UTC',
          });
          setCalendarDates(
            cal.dates.map((d) => {
              const dt = new Date(d.date + 'T00:00:00Z');
              return [d.date, Number.isNaN(dt.getTime()) ? d.date : fmt.format(dt)];
            })
          );
          if (cal.defaultDate) setDate(cal.defaultDate);
        }
      })
      .catch(() => {});

    return () => {
      try {
        recognitionRef.current?.stop?.();
      } catch {}
    };
  }, []);

  interface PlannedFields {
    from: string;
    to: string;
    date: string;
    mode: 'bullet' | 'regular' | 'both';
    budget: string;
    sort: 'convenience' | 'fastest' | 'cheapest' | 'effort';
    stepFree: boolean;
  }

  const persistToSession = (fields: PlannedFields) => {
    try {
      sessionStorage.setItem('mahsr_search_date', fields.date);
      sessionStorage.setItem('mahsr_date', fields.date);
      sessionStorage.setItem('mahsr_party', '1');
      sessionStorage.setItem('mahsr_first_mile', 'bus');
      sessionStorage.setItem('mahsr_last_mile', 'bus');
      sessionStorage.setItem('mahsr_planned_search', JSON.stringify(fields));
    } catch {}
  };

  const buildParamsFrom = (fields: PlannedFields) => {
    const sp = new URLSearchParams({
      from: fields.from,
      to: fields.to,
      date: fields.date,
      mode: fields.mode,
      sort: fields.sort,
      party: '1',
      firstMile: 'bus',
      lastMile: 'bus',
    });
    if (fields.budget.trim()) {
      sp.set('budget', fields.budget.trim());
      sp.set('budgetMode', 'strict');
      sp.set('budgetScope', 'rail');
    }
    if (fields.stepFree) sp.set('stepFree', 'true');
    return sp;
  };

  const currentFields = (overrideDate?: string): PlannedFields => ({
    from,
    to,
    date: overrideDate || date,
    mode,
    budget,
    sort,
    stepFree,
  });

  const goToResultsWith = (fields: PlannedFields) => {
    if (fields.from === fields.to) return;
    persistToSession(fields);
    navigate('/results?' + buildParamsFrom(fields).toString());
  };

  const goToResults = (overrideDate?: string) => {
    goToResultsWith(currentFields(overrideDate));
  };

  const goToSearch = () => {
    const fields = currentFields();
    persistToSession(fields);
    navigate('/search?' + buildParamsFrom(fields).toString());
  };

  const runGuide = async (text: string, autoOpenResults = false) => {
    if (!text.trim()) return;
    setBusy(true);
    setSpoken('');
    setFollowup(null);
    setProvider(null);
    try {
      const res: any = await api.guide({ query: text });
      const pf = res?.parsedFields || {};
      const nextFrom = pf.from && (ALL_STATION_CODES as readonly string[]).includes(pf.from) ? pf.from : from;
      const nextTo = pf.to && (ALL_STATION_CODES as readonly string[]).includes(pf.to) ? pf.to : to;
      const nextDate = pf.date || date;
      const normalizedMode = pf.mode === 'all' ? 'both' : pf.mode;
      const nextMode: 'bullet' | 'regular' | 'both' =
        normalizedMode === 'bullet' || normalizedMode === 'regular' || normalizedMode === 'both'
          ? normalizedMode
          : mode;
      const nextBudget = pf.budget != null ? String(pf.budget) : budget;
      const nextSort: 'convenience' | 'fastest' | 'cheapest' | 'effort' =
        pf.sort === 'convenience' || pf.sort === 'fastest' || pf.sort === 'cheapest' || pf.sort === 'effort'
          ? pf.sort
          : sort;
      const nextStepFree = typeof pf.stepFree === 'boolean' ? pf.stepFree : stepFree;

      setFrom(nextFrom);
      setTo(nextTo);
      setDate(nextDate);
      setMode(nextMode);
      setBudget(nextBudget);
      setSort(nextSort);
      setStepFree(nextStepFree);
      setHasParsed(true);
      setSpoken(res?.spoken || '');
      setFollowup(res?.followup || null);
      setProvider(res?.provider || null);

      const resolved: PlannedFields = {
        from: nextFrom,
        to: nextTo,
        date: nextDate,
        mode: nextMode,
        budget: nextBudget,
        sort: nextSort,
        stepFree: nextStepFree,
      };
      persistToSession(resolved);

      if (autoOpenResults && resolved.from !== resolved.to) {
        navigate('/results?' + buildParamsFrom(resolved).toString());
      }
    } catch {
      setSpoken('Unable to parse right now. Edit the journey chips below and view results directly.');
      setHasParsed(true);
    } finally {
      setBusy(false);
    }
  };

  const toggleVoiceInput = () => {
    setVoiceNote('');
    if (listening) {
      try {
        recognitionRef.current?.stop?.();
      } catch {}
      setListening(false);
      return;
    }
    const SpeechRec = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SpeechRec) {
      setVoiceNote('Voice dictation is not supported in this browser. Type your trip request above.');
      return;
    }
    const rec = new SpeechRec();
    rec.lang = lang === 'hi' ? 'hi-IN' : lang === 'mr' ? 'mr-IN' : lang === 'gu' ? 'gu-IN' : 'en-IN';
    rec.interimResults = false;
    rec.maxAlternatives = 1;
    rec.onresult = (event: any) => {
      const transcript = event?.results?.[0]?.[0]?.transcript || '';
      if (transcript) {
        setQuery(transcript);
        void runGuide(transcript);
      }
      setListening(false);
    };
    rec.onerror = () => {
      setListening(false);
      setVoiceNote('Could not capture voice input. Try typing your request.');
    };
    rec.onend = () => setListening(false);
    recognitionRef.current = rec;
    setListening(true);
    rec.start();
  };

  return (
    <div className="wrap journey-workspace">
      <header className="journey-heading">
        <div>
          <h1>Help me plan</h1>
          <p>Describe your trip by text or voice and check the details before you compare trains.</p>
        </div>
      </header>

      <div className="plan-layout">
        <div className="plan-form-column">
          <section className="card journey-panel" aria-labelledby="plan-request-heading">
            <h2 id="plan-request-heading">Describe your trip</h2>
            <form
              className="plan-prompt"
              onSubmit={(event) => {
                event.preventDefault();
                if (!busy) void runGuide(query);
              }}
            >
              <label htmlFor="plan-query">Your request</label>
              <div className="plan-input-row">
                <input
                  id="plan-query"
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  placeholder="Boisar to Ahmedabad on 28 Jan"
                />
                <button
                  type="button"
                  className={listening ? 'btn' : 'btn-outline'}
                  onClick={toggleVoiceInput}
                  aria-pressed={listening}
                  aria-label={listening ? 'Stop voice input' : 'Speak trip request'}
                  title={listening ? 'Stop voice input' : 'Speak trip request'}
                >
                  <Icon name="mic" size={18} />
                  <span>{listening ? 'Listening…' : 'Speak'}</span>
                </button>
              </div>
              {voiceNote && <p className="plan-voice-note" role="status">{voiceNote}</p>}
              <div className="journey-actions">
                <button type="submit" className="btn" disabled={busy || !query.trim()}>
                  {busy ? 'Checking…' : 'Check details'}
                </button>
                <button type="button" className="btn-outline" disabled={busy || !query.trim()} onClick={() => runGuide(query, true)}>
                  <span>Go to results</span>
                  <Icon name="chevron-right" size={16} />
                </button>
              </div>
            </form>

            <div className="plan-examples">
              <p>Try an example</p>
              <div className="journey-actions">
                {QUICK_PROMPTS.map((prompt) => (
                  <button
                    key={prompt}
                    type="button"
                    disabled={busy}
                    className="plan-example"
                    onClick={() => {
                      setQuery(prompt);
                      void runGuide(prompt);
                    }}
                  >
                    {prompt}
                  </button>
                ))}
              </div>
            </div>

            <div role="status" className={spoken ? 'plan-response' : 'sr-only'}>
              {spoken || (busy ? 'Checking trip details' : '')}
              {(provider === 'nemotron-3.5-super-vl' || provider === 'rules') && (
                <small>{provider === 'nemotron-3.5-super-vl' ? 'Nemotron 3.5 Super VL · Grounded' : 'Grounded rules'}</small>
              )}
            </div>
            {followup && (
              <div className="status warn plan-followup">
                <span>{followup}</span>
                {followup.includes('29 Jan') && (
                  <button
                    type="button"
                    className="btn-outline"
                    onClick={() => {
                      setDate('2027-01-29');
                      setFollowup(null);
                      goToResults('2027-01-29');
                    }}
                  >
                    <span>Yes, switch to 29 Jan</span>
                    <Icon name="chevron-right" size={16} />
                  </button>
                )}
              </div>
            )}
          </section>

          <section className="card journey-panel plan-fields" aria-labelledby="plan-details-heading">
            <div>
              <h2 id="plan-details-heading">Trip details</h2>
              {hasParsed && <p>Review these details or edit them before searching.</p>}
            </div>
            <div className="plan-field-grid">
              <div className="field">
                <label htmlFor="chip-from">From</label>
                <select id="chip-from" value={from} onChange={(event) => setFrom(event.target.value)}>
                  {ALL_STATION_CODES.map((code) => (
                    <option key={code} value={code} disabled={code === to}>
                      {translateStation(lang, code)}
                    </option>
                  ))}
                </select>
              </div>
              <div className="field">
                <label htmlFor="chip-to">To</label>
                <select id="chip-to" value={to} onChange={(event) => setTo(event.target.value)}>
                  {ALL_STATION_CODES.map((code) => (
                    <option key={code} value={code} disabled={code === from}>
                      {translateStation(lang, code)}
                    </option>
                  ))}
                </select>
              </div>
              <div className="field">
                <label htmlFor="chip-date">Date</label>
                <select id="chip-date" value={date} onChange={(event) => setDate(event.target.value)}>
                  {!calendarDates.some(([value]) => value === date) && <option value={date}>{date}</option>}
                  {calendarDates.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                </select>
              </div>
              <div className="field">
                <label htmlFor="chip-mode">Train type</label>
                <select id="chip-mode" value={mode} onChange={(event) => setMode(event.target.value as PlannedFields['mode'])}>
                  {Object.entries(TRAIN_TYPES).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                </select>
              </div>
              <div className="field">
                <label htmlFor="chip-budget">Rail budget cap (₹)</label>
                <input
                  id="chip-budget"
                  type="number"
                  min="0"
                  step="10"
                  value={budget}
                  onChange={(event) => setBudget(event.target.value)}
                  placeholder="No cap"
                />
              </div>
              <div className="field">
                <label htmlFor="chip-sort">Sort by</label>
                <select id="chip-sort" value={sort} onChange={(event) => setSort(event.target.value as PlannedFields['sort'])}>
                  {Object.entries(PRIORITIES).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                </select>
              </div>
            </div>
            <label className="plan-accessibility">
              <input type="checkbox" checked={stepFree} onChange={(event) => setStepFree(event.target.checked)} />
              Step-free access required
            </label>
          </section>
        </div>

        <aside className="card journey-panel plan-summary" aria-labelledby="plan-summary-heading">
          <h2 id="plan-summary-heading">Search summary</h2>
          <dl className="plan-stations">
            <div>
              <dt>From</dt>
              <dd>{translateStation(lang, from)} <span>{from}</span></dd>
            </div>
            <div>
              <dt>To</dt>
              <dd>{translateStation(lang, to)} <span>{to}</span></dd>
            </div>
          </dl>
          <dl className="plan-summary-details">
            <div><dt>Travel date</dt><dd>{calendarDates.find(([value]) => value === date)?.[1] ?? date}</dd></div>
            <div><dt>Travellers</dt><dd>1 adult</dd></div>
            <div><dt>Train type</dt><dd>{TRAIN_TYPES[mode]}</dd></div>
            <div><dt>Priority</dt><dd>{PRIORITIES[sort]}</dd></div>
            {budget && <div><dt>Rail budget cap</dt><dd>₹{budget}</dd></div>}
            {stepFree && <div><dt>Access</dt><dd>Step-free</dd></div>}
          </dl>
          {from === to && <p className="status warn">Choose two different stations.</p>}
          <div className="journey-actions">
            <button type="button" className="btn" onClick={() => goToResults()} disabled={busy || from === to}>
              <span>View matching journeys</span>
              <Icon name="chevron-right" size={16} />
            </button>
            <button type="button" className="btn-outline" disabled={busy} onClick={goToSearch}>
              Edit in full search
            </button>
          </div>
        </aside>
      </div>
    </div>
  );
}
