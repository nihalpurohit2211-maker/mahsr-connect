import { useEffect, useMemo, useRef, useState } from 'react';
import { useApp } from '../context/AppContext';
import { api } from '../services/api';
import './travel.css';
import Alerts from '../components/Alerts';
import StationSchematic from '../components/StationSchematic';
import type {
  Scenario,
  StationExplorerResponse,
  StationRouteResponse,
} from '../types/api';

function toMinutes(hhmm: string): number {
  const m = /^(\d{1,2}):(\d{2})$/.exec((hhmm || '').trim());
  if (!m) return 0;
  return parseInt(m[1], 10) * 60 + parseInt(m[2], 10);
}

function resolveStartNode(stationData: StationExplorerResponse | null, stationCode: string): string {
  const st = stationData?.station;
  if (!st || !st.nodes?.length) return stationCode === 'BSR' ? 'east' : '';
  if (stationCode === 'BSR' && st.nodes.some((n) => n.id === 'east')) return 'east';
  if (st.entrances?.length) {
    const first = st.entrances[0] as any;
    if (first.node || first.nodeId) return first.node || first.nodeId;
  }
  const entrance = st.nodes.find((n) => n.type === 'entrance');
  if (entrance) return entrance.id;
  return st.nodes[0].id;
}

export default function StationBoarding({
  id,
  navigate,
}: {
  id: string;
  navigate: (to: string) => void;
}) {
  const {
    scenario,
    trip,
    refreshTrip,
    clock,
    demoState,
    demoActions,
    speak,
    stopSpeaking,
    speaking,
    ttsSupported,
    lastSpoken,
    lang,
    t,
    a11y,
    setStepFreeGlobal,
  } = useApp();

  const [busy, setBusy] = useState(true);
  const [stepFree, setStepFreeState] = useState(() => a11y.stepFree ?? true);
  useEffect(() => {
    setStepFreeState(a11y.stepFree);
  }, [a11y.stepFree]);
  const setStepFree = (next: boolean) => {
    setStepFreeState(next);
    setStepFreeGlobal(next);
  };

  const [reverseOrder, setReverseOrder] = useState(false);
  const [boardingBusy, setBoardingBusy] = useState(false);
  const [imgError, setImgError] = useState(false);
  const [selectedLegIdx, setSelectedLegIdx] = useState(0);

  const [stationData, setStationData] = useState<StationExplorerResponse | null>(null);
  const [routeData, setRouteData] = useState<StationRouteResponse | null>(null);
  const [activeFloor, setActiveFloor] = useState<string>('');
  const routeReqRef = useRef<number>(0);

  useEffect(() => {
    setBusy(true);
    refreshTrip(id)
      .catch(() => {})
      .finally(() => setBusy(false));
  }, [id, refreshTrip]);

  const rawLegs = trip?.legs || [];
  const uniqueLegs = useMemo(
    () =>
      rawLegs.filter(
        (l, i, arr) =>
          arr.findIndex(
            (x) => x.serviceId === l.serviceId && x.dep === l.dep && x.arr === l.arr
          ) === i
      ),
    [rawLegs]
  );
  const leg = uniqueLegs[selectedLegIdx] || uniqueLegs[0];
  const stationCode = String(leg?.fromStation || leg?.from || 'BSR').toUpperCase();
  const bookedCoach = leg?.coach || 'C2';
  const bookedSeat = leg?.seat || '12A';
  const platform = trip?.platform ?? demoState.platform ?? scenario?.initialPlatform ?? 1;
  const previousPlatform =
    trip?.previousPlatform !== undefined ? trip.previousPlatform : demoState.previousPlatform;
  const liftClosed = Boolean(trip?.liftClosed ?? demoState.liftClosed);

  // Fetch station schematic from backend registry
  useEffect(() => {
    let cancelled = false;
    api
      .stationExplorer(stationCode)
      .then((res) => {
        if (cancelled) return;
        setStationData(res);
        if (res.available && res.station?.floors?.length) {
          setActiveFloor(res.station.floors[0].id);
        }
      })
      .catch(() => {
        if (!cancelled) setStationData(null);
      });
    return () => {
      cancelled = true;
    };
  }, [stationCode]);

  const platformMeta = useMemo(() => {
    const plats = stationData?.station?.platforms || [];
    return (
      plats.find(
        (p) =>
          p.id.toUpperCase() === `P${platform}` ||
          p.id.toUpperCase() === `PF${platform}` ||
          p.id === String(platform)
      ) || null
    );
  }, [stationData, platform]);

  const formation = platformMeta?.coachOrder || scenario?.formation || ['C1', 'C2', 'C3', 'C4'];
  const cars = reverseOrder ? [...formation].reverse() : formation;
  const zoneOrder =
    platformMeta?.zones ||
    scenario?.platformZoneOrder?.[String(platform)] ||
    (platform === 2 ? ['A', 'B', 'C', 'D'] : ['C', 'D', 'E', 'F']);
  const coachIdx = cars.indexOf(bookedCoach);
  const zone = coachIdx >= 0 ? zoneOrder[coachIdx] : trip?.zone || 'D';

  const startNode = useMemo(
    () => resolveStartNode(stationData, stationCode),
    [stationData, stationCode]
  );

  // Compute route via backend graph engine
  useEffect(() => {
    if (!stationData?.available || !startNode) {
      setRouteData(null);
      return;
    }
    const reqId = ++routeReqRef.current;
    api
      .stationRoute(stationCode, {
        startNode,
        platform,
        zone,
        coach: reverseOrder ? undefined : bookedCoach,
        stepFree,
        liftClosed,
      })
      .then((res) => {
        if (routeReqRef.current !== reqId) return;
        setRouteData(res);
      })
      .catch(() => {
        if (routeReqRef.current !== reqId) return;
        setRouteData(null);
      });
  }, [stationCode, stationData?.available, startNode, platform, zone, bookedCoach, reverseOrder, stepFree, liftClosed]);

  const accessible = Boolean(routeData?.reachable);
  const walkMinutes = accessible && routeData?.totalMinutes != null ? Math.round(routeData.totalMinutes) : 0;
  const boardingCloses = scenario?.boardingCloses || '08:25';
  const marginMinutes = Math.max(0, toMinutes(boardingCloses) - (toMinutes(clock) + walkMinutes));

  const orderedSteps = useMemo(() => {
    if (!accessible || !routeData?.steps) return [];
    const steps = routeData.steps.map((s) =>
      s.nodeId === routeData.targetNode
        ? `Platform ${platform} · Zone ${zone} (board Coach ${bookedCoach}, Seat ${bookedSeat})`
        : s.instruction
    );
    steps.push(`Board Coach ${bookedCoach} and take Seat ${bookedSeat}`);
    return steps;
  }, [accessible, routeData, platform, zone, bookedCoach, bookedSeat]);

  const helpFallback = useMemo(() => {
    const opts = routeData?.helpOptions || [];
    return opts.find((h) => h.reachable) || opts[0] || null;
  }, [routeData]);

  const spokenText = useMemo(() => {
    const platNote =
      previousPlatform != null && previousPlatform !== platform
        ? `Platform changed from ${previousPlatform} to ${platform}. `
        : '';
    if (!accessible) {
      const helpNote = helpFallback
        ? `Follow ${helpFallback.label} directions: ${helpFallback.instructions.join(', ')}.`
        : 'Please ask at the Help Desk near Security for station assistance.';
      return `${platNote}Step-free route is unavailable because the station lift is closed. ${helpNote}`;
    }
    const viaLift = routeData?.floorTransitions?.some((ft) => ft.via === 'lift');
    const via = viaLift ? 'Take the lift' : 'Follow the concourse route';
    return `${platNote}Stand in Zone ${zone} on Platform ${platform}. ${via} to Platform ${platform}, Zone ${zone} for Coach ${bookedCoach}, Seat ${bookedSeat}. ${walkMinutes} minute walk, ${marginMinutes} minutes spare before ${boardingCloses}.`;
  }, [
    previousPlatform,
    platform,
    accessible,
    helpFallback,
    routeData,
    zone,
    bookedCoach,
    bookedSeat,
    walkMinutes,
    marginMinutes,
    boardingCloses,
  ]);

  const onBoard = async () => {
    setBoardingBusy(true);
    try {
      await demoActions.boardTrain(id);
    } catch {
      // allow navigation even if demo event already applied
    } finally {
      setBoardingBusy(false);
    }
    navigate(`/onboard/${id}`);
  };

  if (busy || !trip || !scenario) {
    return (
      <div className="card">
        <div className="card-body empty">Loading station directions…</div>
      </div>
    );
  }

  const stationName = stationData?.station?.name || (stationCode === 'BSR' ? 'Boisar' : stationCode);
  const pois = stationData?.station?.pois || [];
  const legacyAmenities = Object.values((scenario as Scenario | null)?.stationMap?.amenities || {});

  return (
    <div className="travel-page">
      <section className="travel-section" aria-label="Station and boarding directions">
        <div className="travel-sign">
          <div>
            <h1>
              {lang === 'en'
                ? `Platform ${platform} · Zone ${zone}`
                : `${t('trip.platformZone', { platform, zone })} (${platform} · ${zone})`}
            </h1>
            <p className="travel-sign-context">
              {lang === 'en' ? `${stationName} station` : t('station.title', { platform })} · Train{' '}
              {leg?.serviceId || 'H1'} · Coach {bookedCoach} · Seat {bookedSeat}
            </p>
            <p className="travel-sign-route tabular">
              Boarding closes {boardingCloses} IST ·{' '}
              {accessible
                ? lang === 'en'
                  ? `${walkMinutes} min walk · ${marginMinutes} min spare`
                  : `${t('trip.walkSpare', { walk: walkMinutes, spare: marginMinutes })} (${walkMinutes} / ${marginMinutes} min)`
                : 'Assistance required'}
            </p>
          </div>
          <div className="travel-sign-actions">
            <button type="button" className="btn" disabled={boardingBusy} onClick={onBoard}>
              {boardingBusy ? 'Boarding…' : t('station.imOnBoard')}
            </button>
            <button
              type="button"
              className={speaking ? 'btn' : 'btn-ghost'}
              onClick={() => (speaking ? stopSpeaking() : speak(spokenText))}
            >
              {speaking ? t('trip.stopReading') : t('trip.speak')}
            </button>
            <button
              type="button"
              className="btn-outline"
              onClick={() => navigate(`/trip/${id}`)}
            >
              Back to My Trip
            </button>
          </div>
        </div>

        <div className="travel-body">
          {uniqueLegs.length > 1 && (
            <div
              role="group"
              aria-label="Select trip leg"
              style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 16 }}
            >
              {uniqueLegs.map((l, idx) => (
                <button
                  key={`${l.serviceId}-${idx}`}
                  type="button"
                  className={idx === selectedLegIdx ? 'btn' : 'btn-outline'}
                  aria-pressed={idx === selectedLegIdx}
                  onClick={() => setSelectedLegIdx(idx)}
                >
                  Leg {idx + 1}: {l.serviceId} ({l.fromStation || ''} → {l.toStation || ''})
                </button>
              ))}
            </div>
          )}

          {/* Superseded platform warning */}
          {previousPlatform != null && previousPlatform !== platform && (
            <div className="status warn" role="status" style={{ marginTop: 0, marginBottom: 16 }}>
              <strong>Platform updated:</strong>{' '}
              <span style={{ textDecoration: 'line-through', opacity: 0.75 }}>
                {lang === 'en'
                  ? `Platform ${previousPlatform} (superseded)`
                  : `${t('trip.superseded', { prev: previousPlatform })} (${previousPlatform})`}
              </span>{' '}
              →{' '}
              <strong>
                {lang === 'en'
                  ? `Platform ${platform} · Zone ${zone}`
                  : `${t('trip.platformZone', { platform, zone })} (${platform} · ${zone})`}
              </strong>
              . Gate, map, coach strip, and voice directions have all updated.
            </div>
          )}

          {/* Assistance required notice if step-free blocked */}
          {routeData && !accessible && (
            <div className="status error" role="alert" style={{ marginTop: 0, marginBottom: 16 }}>
              <strong>Assistance required:</strong> The station lift is closed and step-free mode
              excludes stairs, so no step-free route remains. Please contact the{' '}
              <strong>{helpFallback?.label || 'Help Desk'}</strong> for staff assistance, or uncheck
              step-free mode if stairs are usable.
              {helpFallback && helpFallback.instructions.length > 0 && (
                <ol style={{ margin: '8px 0 0 18px', padding: 0 }}>
                  {helpFallback.instructions.map((step, i) => (
                    <li key={i}>{step}</li>
                  ))}
                </ol>
              )}
            </div>
          )}

          <div className="travel-station-layout">
            <section className="travel-panel travel-station-steps" aria-labelledby="station-steps-title">
              <h2 id="station-steps-title">Walking directions</h2>
              <div className="travel-station-controls">
                <label
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 10,
                    cursor: 'pointer',
                    fontWeight: 600,
                    minHeight: 44,
                  }}
                >
                  <input
                    type="checkbox"
                    checked={stepFree}
                    onChange={(e) => setStepFree(e.target.checked)}
                    style={{ width: 18, height: 18, accentColor: 'var(--teal)' }}
                  />
                  Step-free route
                </label>
              </div>

              {accessible ? (
                <ol className="steps">
                  {orderedSteps.map((step, idx) => (
                    <li key={`${idx}-${step}`}>{step}</li>
                  ))}
                </ol>
              ) : (
                <p className="travel-route-blocked">
                  {helpFallback
                    ? `Request assistance at ${helpFallback.label}.`
                    : 'Request assistance at the Help Desk.'}
                </p>
              )}

              <div className="status" style={{ marginTop: 0 }} aria-live="polite">
                <strong>Instruction text:</strong> {lastSpoken || spokenText}
                {!ttsSupported && ' (Speech synthesis unavailable — text fallback active.)'}
              </div>

              <details className="travel-simulation">
                <summary>Simulate a station change</summary>
                <div className="travel-cluster">
                  <button
                    type="button"
                    className="btn-outline"
                    onClick={() => demoActions.changePlatform(id)}
                  >
                    {platform === 1 ? 'Simulate Platform 2 change' : 'Restore Platform 1'}
                  </button>
                  <button
                    type="button"
                    className="btn-outline"
                    onClick={() => demoActions.toggleLift(id)}
                  >
                    {liftClosed ? 'Reopen lift' : 'Simulate lift closed'}
                  </button>
                </div>
              </details>
            </section>

            <section className="travel-panel travel-station-map" aria-labelledby="station-map-title">
              <h2 id="station-map-title">Station map</h2>
              <p className="travel-subheading">
                {stationName} · Platform {platform}, Zone {zone}
              </p>

              {stationData ? (
                <StationSchematic
                  stationData={stationData}
                  routeData={routeData}
                  activeFloor={activeFloor}
                  onFloorChange={setActiveFloor}
                  userLandmarkNodeId={startNode}
                  targetNodeId={routeData?.targetNode || `p${platform}${zone}`}
                  bookedCoach={bookedCoach}
                  bookedSeat={bookedSeat}
                  stepFree={stepFree}
                  liftClosed={liftClosed}
                  spokenText={spokenText}
                />
              ) : (
                <p style={{ color: 'var(--text-muted)' }}>Loading station schematic…</p>
              )}

              {/* Amenities strip */}
              <div className="breakdown" style={{ marginBottom: 0 }}>
                <h3>Station amenities</h3>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                  {pois.length > 0
                    ? pois.map((p: any) => (
                        <span key={p.id} className="chip">
                          {p.label}
                        </span>
                      ))
                    : legacyAmenities.map((item: any, i: number) => (
                        <span key={i} className="chip">
                          {item.label}
                        </span>
                      ))}
                </div>
              </div>

              {/* Context-only concourse artwork for Boisar */}
              {stationCode === 'BSR' && !imgError && (
                <figure
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 12,
                    padding: 10,
                    border: '1px solid var(--border)',
                    borderRadius: 8,
                    background: 'var(--bg)',
                  }}
                >
                  <img
                    src="/art/boisar-station.jpg"
                    alt="Boisar station entrance and platforms"
                    onError={() => setImgError(true)}
                    style={{
                      width: 112,
                      height: 72,
                      objectFit: 'cover',
                      borderRadius: 6,
                      flexShrink: 0,
                    }}
                  />
                  <figcaption style={{ fontSize: 13, color: 'var(--text-muted)' }}>
                    <strong>Illustrative concourse</strong> — visual context only. Follow the
                    live indoor diagram and ordered steps for your gate and zone.
                  </figcaption>
                </figure>
              )}
            </section>

            <section className="travel-panel travel-station-coaches" aria-labelledby="station-coach-title">
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  gap: 8,
                  flexWrap: 'wrap',
                }}
              >
                <h2 id="station-coach-title">Coaches on Platform {platform}</h2>
                <button
                  type="button"
                  className="btn-outline"
                  style={{ padding: '4px 10px', fontSize: 12.5, minHeight: 44 }}
                  onClick={() => setReverseOrder((r) => !r)}
                >
                  {reverseOrder ? 'Standard order' : 'Reverse coach order'}
                </button>
              </div>
              <div className="strip" aria-label="Coach to zone mapping">
                {cars.map((c, idx) => {
                  const z = zoneOrder[idx] || '?';
                  const active = c === bookedCoach;
                  return (
                    <div
                      key={c}
                      className={`zone ${active ? 'active' : ''}`}
                      aria-current={active ? 'true' : undefined}
                    >
                      <div>{c}</div>
                      <b className="tabular">{z}</b>
                    </div>
                  );
                })}
              </div>
              <div style={{ fontSize: 13, color: 'var(--text-muted)' }}>
                Coach <strong>{bookedCoach}</strong> → <strong>Zone {zone}</strong> · Seat{' '}
                <strong>{bookedSeat}</strong>
                {previousPlatform != null && previousPlatform !== platform && (
                  <span style={{ marginLeft: 8, textDecoration: 'line-through' }}>
                    (was P{previousPlatform})
                  </span>
                )}
              </div>
            </section>
          </div>
        </div>
      </section>

      <Alerts tripId={id} />
    </div>
  );
}
