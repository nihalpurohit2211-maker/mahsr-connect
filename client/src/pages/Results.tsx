import { useState, useEffect, useMemo } from 'react';
import { useApp } from '../context/AppContext';
import { api } from '../services/api';
import RouteMap from '../components/RouteMap';
import Icon from '../components/Icon';
import { isPlayablePair, translateStation } from '../i18n/translations';
import type { AccessibilityProfile, ConvenienceScore, JourneyLeg } from '../types/api';
import './journey-planning.css';

function loadA11yProfile(): AccessibilityProfile | null {
  try {
    const raw = localStorage.getItem('mahsr_a11y_profile');
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? (parsed as AccessibilityProfile) : null;
  } catch {
    return null;
  }
}

function fmtFare(n: number): string {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(n);
}

function fmtDateLabel(iso: string): string {
  const date = new Date(iso + 'T00:00:00Z');
  return Number.isNaN(date.getTime()) ? iso : new Intl.DateTimeFormat('en-IN', {
    weekday: 'short',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(date);
}

function fmtDuration(mins: number): string {
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  if (h === 0) return `${m} min`;
  if (m === 0) return `${h} h`;
  return `${h} h ${m} min`;
}

function railChip(t: string) {
  const isBullet = t === 'bullet';
  return (
    <span className={isBullet ? 'journey-service-type is-bullet' : 'journey-service-type is-local'}>
      {isBullet ? 'Bullet Train' : 'Feeder to Bullet'}
    </span>
  );
}

const CONVENIENCE_STATUS_META: Record<
  ConvenienceScore['status'],
  { label: string; tone: 'positive' | 'info' | 'warning' | 'danger'; icon: 'check' | 'info' | 'alert' }
> = {
  complete: { label: 'Verified match', tone: 'positive', icon: 'check' },
  partial: { label: 'Partial evidence', tone: 'info', icon: 'info' },
  unknown: { label: 'Needs verification', tone: 'warning', icon: 'info' },
  ineligible: { label: 'Unmet requirement', tone: 'danger', icon: 'alert' },
};

function ConveniencePanel({ convenience }: { convenience?: ConvenienceScore }) {
  if (!convenience) return null;
  const meta = CONVENIENCE_STATUS_META[convenience.status] || CONVENIENCE_STATUS_META.unknown;
  const hasScore = typeof convenience.score === 'number' && Number.isFinite(convenience.score);
  const clampedScore = hasScore ? Math.max(0, Math.min(100, Math.round(convenience.score!))) : 0;

  return (
    <div className="convenience-box" aria-label="Convenience score">
      <div className="convenience-header">
        <span className={`convenience-status is-${meta.tone}`}>
          <Icon name={meta.icon} size={14} />
          <span>{meta.label}</span>
        </span>
        <span className="convenience-score-val tabular">
          {hasScore ? (
            <>
              <strong>{clampedScore}</strong>/100 convenience
            </>
          ) : (
            'Score unavailable'
          )}
        </span>
      </div>
      {hasScore && (
        <div className="convenience-bar" role="progressbar" aria-valuenow={clampedScore} aria-valuemin={0} aria-valuemax={100} aria-label={`Convenience score ${clampedScore} out of 100`}>
          <div className={`convenience-bar-fill is-${meta.tone}`} style={{ width: `${clampedScore}%` }} />
        </div>
      )}
      {convenience.reasons?.length > 0 && (
        <p className="convenience-reasons">{convenience.reasons.slice(0, 3).join(' · ')}</p>
      )}
      {convenience.unmetRequirements?.length > 0 && (
        <p className="convenience-alert is-danger">
          <Icon name="alert" size={14} />
          <span>Unmet: {convenience.unmetRequirements.join(', ')}</span>
        </p>
      )}
      {convenience.unknownRequirements?.length > 0 && (
        <p className="convenience-alert is-warning">
          <Icon name="info" size={14} />
          <span>Needs verification: {convenience.unknownRequirements.join(', ')}</span>
        </p>
      )}
    </div>
  );
}

function TrainTimetable({ legs, interchange }: { legs: JourneyLeg[]; interchange?: number }) {
  const { scenario, lang, t } = useApp();

  return (
    <details className="train-timetable">
      <summary>{t('results.trainTimetable')}</summary>
      <div className="train-timetable-body">
        <p className="train-timetable-zone">{t('results.timesIst')}</p>
        {legs.map((leg, index) => {
          const stops = scenario?.services.find((service) => service.id === leg.serviceId)?.stops ?? [];
          const start = stops.findIndex((stop) => stop.station === leg.from);
          const end = stops.findIndex((stop, position) => position > start && stop.station === leg.to);
          const between = start >= 0 && end > start ? stops.slice(start + 1, end) : [];
          const journeyStops = [
            { station: leg.from, dep: leg.dep, arr: null },
            ...between,
            { station: leg.to, dep: null, arr: leg.arr },
          ];

          return (
            <div key={`${leg.serviceId}-${leg.from}`}>
              {index > 0 && interchange != null && (
                <p className="train-timetable-transfer">{t('results.changeWait', { minutes: interchange })}</p>
              )}
              <p className="train-timetable-service">
                <strong>{leg.serviceName || leg.serviceId}</strong>{' '}
                <span className="train-timetable-meta">
                  ({leg.railType === 'bullet' ? 'Bullet Train' : 'Feeder to Bullet'} · {fmtFare(leg.fare)})
                </span>
              </p>
              <ol className="train-timetable-stops">
                {journeyStops.map((stop) => (
                  <li key={stop.station}>
                    <strong>{translateStation(lang, stop.station)}</strong>
                    <span className="train-timetable-times tabular">
                      {stop.arr && <span>{t('results.arrives')} <time dateTime={stop.arr}>{stop.arr}</time></span>}
                      {stop.dep && <span>{t('results.departs')} <time dateTime={stop.dep}>{stop.dep}</time></span>}
                    </span>
                  </li>
                ))}
              </ol>
            </div>
          );
        })}
      </div>
    </details>
  );
}

export default function Results({ navigate }: { navigate: (to: string) => void }) {
  const { scenario, lang, t } = useApp();
  const cityName = (code: string) => translateStation(lang, code);
  const initialQs = useMemo(() => new URLSearchParams(window.location.search), []);

  const from = initialQs.get('from') || 'BSR';
  const to = initialQs.get('to') || 'ADI';
  const playable = isPlayablePair(from, to);
  const [date, setDate] = useState(initialQs.get('date') || scenario?.date || '2027-01-29');
  const [mode, setMode] = useState(initialQs.get('mode') || 'bullet');
  const party = initialQs.get('party') || '1';
  const [firstMile, setFirstMile] = useState(initialQs.get('firstMile') || 'bus');
  const [lastMile, setLastMile] = useState(initialQs.get('lastMile') || 'bus');
  const [sort, setSort] = useState<'convenience' | 'fastest' | 'cheapest' | 'effort'>(() => {
    const s = initialQs.get('sort');
    if (s === 'cheapest' || s === 'effort' || s === 'fastest' || s === 'convenience') return s;
    return 'convenience';
  });

  const [budget, setBudget] = useState(
    initialQs.get('budget') || initialQs.get('budgetTarget') || ''
  );
  const [budgetMode, setBudgetMode] = useState<'soft' | 'strict'>(() => {
    if (initialQs.get('budgetMode') === 'strict') return 'strict';
    if (initialQs.get('budgetMode') === 'soft') return 'soft';
    return initialQs.get('budget') && !initialQs.get('budgetTarget') ? 'strict' : 'soft';
  });
  const [budgetScope, setBudgetScope] = useState<'rail' | 'door'>(
    initialQs.get('budgetScope') === 'door' ? 'door' : 'rail'
  );
  const a11yProfile = useMemo(() => loadA11yProfile(), []);
  const [stepFree, setStepFree] = useState(
    () => initialQs.get('stepFree') === 'true' || Boolean(loadA11yProfile()?.stepFreeRequired)
  );
  const [journeys, setJourneys] = useState<any[]>([]);
  const [excluded, setExcluded] = useState<Array<{ journeyId?: string; id?: string; reason: string; detail?: string }>>([]);
  const [selectedIdx, setSelectedIdx] = useState(0);
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState('');

  const searchParams = useMemo(() => {
    const sp = new URLSearchParams({
      from,
      to,
      mode,
      party,
      date,
      firstMile,
      lastMile,
      sort,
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
    const boolKeys = [
      'wheelchairSpaceRequired',
      'boardingAssistanceRequested',
      'visualGuidance',
      'hearingVisualAlerts',
      'limitedMobility',
      'caregiver',
      'spokenGuidance',
    ] as const;
    for (const k of boolKeys) {
      if (initialQs.get(k) === 'true' || a11yProfile?.[k]) {
        sp.set(k, 'true');
      }
    }
    const extraMins = initialQs.get('extraTransferMinutes') || (a11yProfile?.extraTransferMinutes ? String(a11yProfile.extraTransferMinutes) : '');
    if (extraMins && Number(extraMins) > 0) sp.set('extraTransferMinutes', extraMins);
    const seatPref = initialQs.get('seatPreference') || a11yProfile?.seatPreference;
    if (seatPref && seatPref !== 'any') sp.set('seatPreference', seatPref);
    return sp;
  }, [from, to, mode, party, date, firstMile, lastMile, sort, budget, budgetMode, budgetScope, stepFree, initialQs, a11yProfile]);

  useEffect(() => {
    let cancelled = false;
    setBusy(true);
    setError('');
    api
      .search(searchParams)
      .then((res: any) => {
        if (cancelled) return;
        const list = res?.journeys || [];
        setJourneys(list);
        setExcluded(res?.excluded || []);
        setSelectedIdx(0);
      })
      .catch((e: any) => {
        if (!cancelled) setError(e?.message || 'Search failed');
      })
      .finally(() => {
        if (!cancelled) setBusy(false);
      });

    return () => {
      cancelled = true;
    };
  }, [searchParams]);

  const selectedJourney = journeys[selectedIdx] || null;

  const editSearch = () => {
    const params = new URLSearchParams(searchParams);
    const quota = initialQs.get('quota');
    if (quota) params.set('quota', quota);
    navigate(`/search?${params}`);
  };

  const handleContinue = (j: any) => {
    sessionStorage.setItem('mahsr_selected_journey', JSON.stringify(j));
    sessionStorage.setItem('mahsr_party', party);
    sessionStorage.setItem('mahsr_first_mile', firstMile);
    sessionStorage.setItem('mahsr_last_mile', lastMile);
    sessionStorage.setItem('mahsr_search_date', date);
    sessionStorage.setItem('mahsr_date', date);
    navigate('/seat');
  };

  const suratStopTime = useMemo(() => {
    if (!selectedJourney?.legs?.length) return '09:40';
    if (selectedJourney.legs.length > 1) {
      return selectedJourney.legs[0].arr;
    }
    const leg: JourneyLeg = selectedJourney.legs[0];
    if (leg.to === 'SRT') return leg.arr;
    if (leg.from === 'SRT') return leg.dep;
    const stop = scenario?.services.find((service) => service.id === leg.serviceId)?.stops.find((stop) => stop.station === 'SRT');
    if (stop?.arr || stop?.dep) return stop.arr || stop.dep;
    return '09:40';
  }, [scenario, selectedJourney]);

  const firstMileLabel = useMemo(() => {
    const fm = selectedJourney?.firstMileOption;
    if (!fm) return undefined;
    if (fm.mode === 'station') return 'Already at Boisar station';
    if (fm.mode === 'cab') return `Cab · Leave ${fm.leaveBy || 'on time'} (~₹${fm.fare})`;
    return `${fm.name || 'Local B1'} · Leave ${fm.leaveBy || 'on time'} (₹${fm.fare})`;
  }, [selectedJourney]);

  const lastMileLabel = useMemo(() => {
    const lm = selectedJourney?.lastMileOption;
    if (!lm) return undefined;
    if (lm.mode === 'none') return 'Station arrival only (Exit 2, Bay B)';
    if (lm.mode === 'cab') return `Cab from Exit 2, Bay B → Home ${lm.homeArrival || ''} (~₹${lm.fare})`;
    return `${lm.name || 'Local A2'} · Home ${lm.homeArrival || 'later'} (₹${lm.fare})`;
  }, [selectedJourney]);

  const selectedLegs = selectedJourney?.legs as JourneyLeg[] | undefined;
  const departure = selectedLegs?.[0];
  const arrival = selectedLegs?.[selectedLegs.length - 1];

  return (
    <div className="wrap journey-workspace">
      <header className="journey-heading journey-heading-results">
        <div>
          <h1>
            {cityName(from)} <span className="journey-heading-arrow" aria-hidden="true">→</span>
            <span className="sr-only"> to </span> {cityName(to)}
          </h1>
          <p>
            {fmtDateLabel(date)} <span aria-hidden="true">·</span> {party} adult{Number(party) > 1 ? 's' : ''}
            {!playable && (
              <span className="results-planning-badge" style={{ marginInlineStart: 10 }}>
                <Icon name="info" size={14} />
                <span>Planning only · Non-bookable</span>
              </span>
            )}
          </p>
        </div>
        <button type="button" className="btn-outline" onClick={editSearch}>Edit search</button>
      </header>

      <div className="card results-controls">
        <div className="results-sort">
          <span id="results-sort-label">Sort by</span>
          <div className="results-sort-buttons" role="tablist" aria-labelledby="results-sort-label">
            {([
              { id: 'convenience', label: 'Recommended' },
              { id: 'cheapest', label: t('results.cheapest') },
              { id: 'fastest', label: 'Fastest' },
              { id: 'effort', label: t('results.effort') },
            ] as const).map((option) => (
              <button
                key={option.id}
                type="button"
                role="tab"
                aria-selected={sort === option.id}
                aria-pressed={sort === option.id}
                onClick={() => setSort(option.id)}
              >
                {option.label}
              </button>
            ))}
          </div>
        </div>
        <details className="results-filters">
          <summary>
            <span>Filters and feeders</span>
            <span className="results-mode">
              {mode === 'bullet' ? 'Bullet Train only' : mode === 'regular' ? 'Feeder to Bullet only' : 'Bullet + Feeder rail'}
              {stepFree && ' · Step-free'}
            </span>
          </summary>
          <div className="results-filter-grid">
            <div className="field">
              <label htmlFor="res-date">Date</label>
              <input
                id="res-date"
                type="date"
                min="2027-01-28"
                max="2027-03-29"
                value={date}
                onChange={(event) => {
                  const value = event.target.value;
                  if (value >= '2027-01-28' && value <= '2027-03-29') setDate(value);
                }}
              />
            </div>
            <div className="field">
              <label htmlFor="res-mode">Train type</label>
              <select id="res-mode" value={mode} onChange={(event) => setMode(event.target.value)}>
                <option value="bullet">Bullet Train only</option>
                <option value="regular">Feeder to Bullet only</option>
                <option value="both">Bullet + Feeder rail</option>
              </select>
            </div>
            <div className="field">
              <label htmlFor="res-budget">Budget (₹)</label>
              <input
                id="res-budget"
                type="number"
                min="0"
                step="10"
                value={budget}
                onChange={(event) => setBudget(event.target.value)}
                placeholder="No limit"
              />
            </div>
            <div className="field">
              <label htmlFor="res-budget-mode">Budget rule</label>
              <select id="res-budget-mode" value={budgetMode} onChange={(event) => setBudgetMode(event.target.value as 'soft' | 'strict')}>
                <option value="soft">Soft target</option>
                <option value="strict">Strict cap</option>
              </select>
            </div>
            <div className="field">
              <label htmlFor="res-budget-scope">Budget scope</label>
              <select id="res-budget-scope" value={budgetScope} onChange={(event) => setBudgetScope(event.target.value as 'rail' | 'door')}>
                <option value="rail">Rail only</option>
                <option value="door">Door to door</option>
              </select>
            </div>
            <div className="field">
              <label htmlFor="res-first-mile">Start from home</label>
              <select id="res-first-mile" value={firstMile} onChange={(event) => setFirstMile(event.target.value)}>
                <option value="bus">Local B1 bus (₹20)</option>
                <option value="cab">Cab (~₹140)</option>
                <option value="station">Already at station</option>
              </select>
            </div>
            <div className="field">
              <label htmlFor="res-last-mile">Onward travel</label>
              <select id="res-last-mile" value={lastMile} onChange={(event) => setLastMile(event.target.value)}>
                <option value="bus">Local A2 bus (₹30)</option>
                <option value="cab">Cab (~₹180)</option>
                <option value="none">None</option>
              </select>
            </div>
          </div>
        </details>
      </div>

      <div className="results-content">
        <h2 id="results-options-heading">{t('results.title')}</h2>
        <p className="results-count" role="status">
          {busy ? 'Loading journeys…' : !error && <>{journeys.length} option{journeys.length !== 1 ? 's' : ''} <span aria-hidden="true">·</span> {t('results.timesIst')}</>}
        </p>

        {busy && (
          <div className="results-split" aria-hidden="true">
            <div className="card journey-panel results-placeholder"><i /><i /><i /></div>
            <div className="card journey-panel results-placeholder"><i /><i /><i /></div>
          </div>
        )}

        {!busy && error && <div className="status error" role="alert">{error}</div>}

        {!busy && !error && (
          <div className={selectedJourney ? 'results-split' : undefined}>
            <section className="results-options" aria-labelledby="results-options-heading">
              {journeys.length === 0 ? (
                <div className="card journey-panel results-empty">
                  {!playable || excluded.some((entry) => entry.reason === 'planning_only') ? (
                    <>
                      <h3>{t('search.planningOnly')}</h3>
                      <p>{t('search.planningOnlyNote')}</p>
                      <button
                        type="button"
                        className="btn"
                        onClick={() => {
                          const params = new URLSearchParams({ from: 'BSR', to: 'ADI', date, mode, party });
                          navigate('/results?' + params.toString());
                        }}
                      >
                        Search bookable Boisar to Ahmedabad <span aria-hidden="true">→</span>
                      </button>
                    </>
                  ) : (
                    <>
                      <h3>No matching services</h3>
                      <p>
                        {excluded.length > 0
                          ? `Filtered out ${excluded.length} option${excluded.length === 1 ? '' : 's'}: ${excluded.map((e) => e.detail || e.reason.replace(/_/g, ' ')).slice(0, 2).join('; ')}.`
                          : 'Try both train types, choose 29 January, or relax your budget cap.'}
                      </p>
                      <div className="journey-actions">
                        {mode !== 'both' && (
                          <button type="button" className="btn" onClick={() => setMode('both')}>Show both train types</button>
                        )}
                        {date !== '2027-01-29' && (
                          <button type="button" className="btn-outline" onClick={() => setDate('2027-01-29')}>Switch to 29 Jan (Demo)</button>
                        )}
                        {budgetMode === 'strict' && budget && (
                          <button type="button" className="btn-outline" onClick={() => setBudgetMode('soft')}>Switch to soft budget</button>
                        )}
                        {budget && (
                          <button type="button" className="btn-outline" onClick={() => setBudget('')}>Clear budget cap</button>
                        )}
                        {stepFree && (
                          <button type="button" className="btn-outline" onClick={() => setStepFree(false)}>Clear step-free filter</button>
                        )}
                      </div>
                    </>
                  )}
                </div>
              ) : (
                journeys.map((journey, index) => {
                  const legs = journey.legs as JourneyLeg[];
                  const firstLeg = legs[0];
                  const lastLeg = legs[legs.length - 1];
                  const selected = index === selectedIdx;
                  const exception = journey.exception || journey.budgetException;
                  const effort = journey.effortBreakdown;

                  return (
                    <article key={journey.journeyId || index} className={'card journey-option' + (selected ? ' is-selected' : '')}>
                      <button
                        type="button"
                        className="journey-option-select"
                        aria-pressed={selected}
                        aria-controls="selected-journey"
                        onClick={() => setSelectedIdx(index)}
                      >
                        <span className="journey-option-services">
                          {legs.map((leg) => (
                            <span key={leg.serviceId + leg.from} className="journey-option-service">
                              <strong>{leg.serviceId}</strong>
                              {railChip(leg.railType)}
                            </span>
                          ))}
                          {(!playable || journey.planningOnly) && (
                            <span className="results-planning-badge">
                              <Icon name="info" size={13} />
                              <span>Planning only</span>
                            </span>
                          )}
                          {selected && (
                            <span className="journey-option-selected">
                              <Icon name="check" size={14} />
                              <span>Selected</span>
                            </span>
                          )}
                        </span>
                        <span className="journey-option-facts">
                          <span className="journey-option-time">
                            <small>Departs</small>
                            <time dateTime={firstLeg.dep}>{firstLeg.dep}</time>
                          </span>
                          <span className="journey-option-track" aria-hidden="true" />
                          <span className="journey-option-time">
                            <small>Arrives</small>
                            <time dateTime={lastLeg.arr}>{lastLeg.arr}</time>
                          </span>
                          <span className="journey-option-fare">
                            <small>{t('results.railPayable')}</small>
                            <strong>{fmtFare(journey.railFare)}</strong>
                          </span>
                        </span>
                        <span className="journey-option-meta">
                          <span>
                            {fmtDuration(journey.duration)} <span aria-hidden="true">·</span>{' '}
                            {journey.changes === 0
                              ? legs.every((l) => l.railType === 'bullet')
                                ? 'Direct Bullet'
                                : 'Direct Feeder'
                              : legs.some((l) => l.railType !== 'bullet')
                              ? <>Feeder → Bullet at {cityName(firstLeg.to)} ({journey.interchange} min)</>
                              : <>Connecting Bullet at {cityName(firstLeg.to)} ({journey.interchange} min)</>}
                          </span>
                          <span>{lastMile === 'none' ? 'Station arrival only' : <>Home arrival <strong>{journey.lastMileOption?.homeArrival || lastLeg.arr}</strong></>}</span>
                          {journey.externalFareEstimate > 0 && (
                            <span>{t('results.doorTotal')} <strong>{fmtFare(journey.doorTotal)}</strong></span>
                          )}
                        </span>
                      </button>

                      <div className="journey-option-detail">
                        <ConveniencePanel convenience={journey.convenience} />
                        {journey.decidingDifference && <p className="journey-option-difference">{journey.decidingDifference}</p>}
                        {exception && (
                          <p className="journey-option-warning">
                            {fmtFare(exception.extraCost)} above {exception.scope === 'door' ? 'door to door' : 'rail'} target
                            {exception.timeSaved > 0 && <> <span aria-hidden="true">·</span> arrives {exception.timeSaved} min earlier</>}
                          </p>
                        )}
                        {effort && (
                          <p className="journey-option-effort">
                            {effort.changes === 0 ? 'Direct (0 changes)' : `${effort.changes} ${effort.changes === 1 ? 'change' : 'changes'}`}{' '}
                            <span aria-hidden="true">·</span>{' '}
                            {effort.stairsCount === 0 || (journey.changes === 0 && stepFree)
                              ? 'Step-free lift'
                              : effort.stairsCount === 1
                              ? 'Lift / stairs access'
                              : `${effort.stairsCount} stairs`}{' '}
                            <span aria-hidden="true">·</span> {effort.walkingMinutes} min walk
                            {legs.some((l) => l.railType === 'bullet') && (
                              <>
                                {' '}
                                <span aria-hidden="true">·</span>{' '}
                                {firstLeg.from === 'BSR' && scenario?.initialPlatform
                                  ? `Platform ${scenario.initialPlatform} · Coaches ${(scenario.formation || ['C1', 'C2', 'C3', 'C4']).join('–')}`
                                  : 'Coaches EC · CC'}
                              </>
                            )}
                          </p>
                        )}
                        <TrainTimetable legs={legs} interchange={journey.interchange} />
                        <div className="journey-option-actions">
                          {selected && (
                            <button
                              type="button"
                              className="btn-outline journey-route-jump"
                              onClick={() => document.getElementById('selected-journey-title')?.focus()}
                            >
                              View route <span aria-hidden="true">↓</span>
                            </button>
                          )}
                          {!playable || journey.planningOnly ? (
                            <button
                              type="button"
                              className="btn-outline"
                              onClick={() => {
                                const params = new URLSearchParams({ from: 'BSR', to: 'ADI', date, mode, party });
                                navigate('/results?' + params.toString());
                              }}
                            >
                              <span>Search bookable BSR–ADI</span>
                              <Icon name="chevron-right" size={16} />
                            </button>
                          ) : (
                            <button type="button" className="btn-outline" onClick={() => handleContinue(journey)}>
                              <span>{t('results.continueSeats')}</span>
                              <Icon name="chevron-right" size={16} />
                            </button>
                          )}
                        </div>
                      </div>
                    </article>
                  );
                })
              )}

              {excluded.length > 0 && (
                <details className="card results-excluded">
                  <summary>Why {excluded.length} option{excluded.length === 1 ? ' was' : 's were'} excluded</summary>
                  <ul>
                    {excluded.map((entry, index) => (
                      <li key={index}>
                        <strong>{entry.journeyId || entry.id}</strong> ({entry.reason.replace(/_/g, ' ')}): {entry.detail}
                      </li>
                    ))}
                  </ul>
                </details>
              )}
            </section>

            {selectedJourney && selectedLegs && departure && arrival && (
              <section id="selected-journey" className="card journey-panel selected-journey" aria-labelledby="selected-journey-title">
                <header className="selected-journey-heading">
                  <div className="journey-label">Selected route</div>
                  <h2 id="selected-journey-title" tabIndex={-1}>
                    {selectedJourney.changes === 0
                      ? selectedLegs.every((l) => l.railType === 'bullet')
                        ? 'Direct Bullet journey'
                        : 'Direct Feeder journey'
                      : selectedLegs.some((l) => l.railType !== 'bullet')
                      ? <>Feeder → Bullet at {cityName(departure.to)}</>
                      : <>Connecting Bullet at {cityName(departure.to)}</>}
                  </h2>
                  <p>
                    {selectedLegs.map((leg) => leg.serviceId).join(' + ')} <span aria-hidden="true">·</span> {fmtDuration(selectedJourney.duration)}
                    {selectedLegs.some((l) => l.railType === 'bullet') && (
                      <>
                        {' '}
                        <span aria-hidden="true">·</span>{' '}
                        {departure.from === 'BSR' && scenario?.initialPlatform
                          ? `Platform ${scenario.initialPlatform} · Coaches ${(scenario.formation || ['C1', 'C2', 'C3', 'C4']).join('–')}`
                          : 'Coaches EC · CC'}
                      </>
                    )}
                  </p>
                </header>
                <RouteMap
                  legs={selectedLegs}
                  serviceName={selectedLegs.map((leg) => leg.serviceId).join(' + ')}
                  dep={departure.dep}
                  suratTime={suratStopTime}
                  arr={arrival.arr}
                  firstMileLabel={firstMileLabel}
                  lastMileLabel={lastMileLabel}
                  interactive
                  showDeviceOption={false}
                />
                <p className="selected-journey-explanation">{selectedJourney.explain}</p>

                <section className="selected-journey-section" aria-labelledby="journey-timeline-heading">
                  <h3 id="journey-timeline-heading">Door to door timeline</h3>
                  <ol className="journey-timeline">
                    <li>
                      <strong>Home to {cityName(from)}</strong>
                      <p>
                        {selectedJourney.firstMileOption?.mode === 'station'
                          ? 'Already at Boisar East entrance'
                          : selectedJourney.firstMileOption?.reachable === false
                          ? selectedJourney.firstMileOption?.reason
                          : <>Leave home by {selectedJourney.firstMileOption?.leaveBy || '07:35'} ({selectedJourney.firstMileOption?.name || firstMile})</>}
                      </p>
                    </li>
                    {selectedLegs.map((leg, index) => (
                      <li key={leg.serviceId + leg.from}>
                        {index > 0 && selectedJourney.interchange != null && (
                          <p className="journey-timeline-transfer">{t('results.changeWait', { minutes: selectedJourney.interchange })}</p>
                        )}
                        <strong>{leg.serviceId} <span aria-hidden="true">·</span> {leg.railType === 'bullet' ? 'Bullet Train' : 'Feeder to Bullet'}</strong>
                        <p>{cityName(leg.from)} <time dateTime={leg.dep}>{leg.dep}</time> → {cityName(leg.to)} <time dateTime={leg.arr}>{leg.arr}</time> <span aria-hidden="true">·</span> {fmtFare(leg.fare)}</p>
                      </li>
                    ))}
                    <li>
                      <strong>{selectedJourney.lastMileOption?.mode === 'none' ? 'Station arrival' : <>{cityName(to)} to home</>}</strong>
                      <p>
                        {selectedJourney.lastMileOption?.mode === 'none'
                          ? <>Arrive at {cityName(to)} station at {arrival.arr}</>
                          : <>Exit 2, Bay B. Home arrival {selectedJourney.lastMileOption?.homeArrival || arrival.arr} ({selectedJourney.lastMileOption?.name || lastMile}).</>}
                      </p>
                    </li>
                  </ol>
                </section>

                <section className="selected-journey-section" aria-labelledby="journey-fare-heading">
                  <h3 id="journey-fare-heading">Fare breakdown</h3>
                  <dl className="journey-fares">
                    <div><dt>{t('results.railPayable')}</dt><dd>{fmtFare(selectedJourney.railFare)}</dd></div>
                    {selectedJourney.externalFareEstimate > 0 && (
                      <>
                        <div><dt>Feeder travel (est.)</dt><dd>{fmtFare(selectedJourney.externalFareEstimate)}</dd></div>
                        <div><dt>{t('results.doorTotal')}</dt><dd>{fmtFare(selectedJourney.doorTotal)}</dd></div>
                      </>
                    )}
                  </dl>
                </section>

                {!playable || selectedJourney.planningOnly ? (
                  <button
                    type="button"
                    className="btn selected-journey-next"
                    onClick={() => {
                      const params = new URLSearchParams({ from: 'BSR', to: 'ADI', date, mode, party });
                      navigate('/results?' + params.toString());
                    }}
                  >
                    <span>Search bookable BSR–ADI</span>
                    <Icon name="chevron-right" size={16} />
                  </button>
                ) : (
                  <button type="button" className="btn selected-journey-next" onClick={() => handleContinue(selectedJourney)}>
                    <span>{t('results.continueSeats')}</span>
                    <Icon name="chevron-right" size={16} />
                  </button>
                )}
              </section>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
