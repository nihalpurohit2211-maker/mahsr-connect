import { useCallback, useEffect, useMemo, useState } from 'react';
import { api } from '../services/api';
import { useApp } from '../context/AppContext';
import './travel.css';
import Alerts from '../components/Alerts';
import Icon from '../components/Icon';
import RouteMap from '../components/RouteMap';
import PhoneAlertsCard from '../components/PhoneAlertsCard';
import ShareOfflineCard from '../components/ShareOfflineCard';
import { getBookingStops } from '../utils/pickup';
import type { BookingLeg, ConvenienceScore, Scenario } from '../types/api';

const STOPS: Record<string, string> = {
  M: 'Mumbai BKC',
  THN: 'Thane',
  VIR: 'Virar',
  BSR: 'Boisar',
  VAP: 'Vapi',
  BLM: 'Bilimora',
  SRT: 'Surat',
  BRC: 'Bharuch',
  VDD: 'Vadodara',
  AND: 'Anand',
  ADI: 'Ahmedabad',
  SBR: 'Sabarmati',
};

interface AlternativeCandidateView {
  id: string;
  title: string;
  dep: string;
  arr: string;
  railFare?: number;
  timeDeltaMinutes: number;
  fareDeltaInr: number;
  eligible: boolean;
  convenience?: ConvenienceScore;
  note?: string;
}

function toMinutes(hhmm: string): number {
  const m = /^(\d{1,2}):(\d{2})$/.exec((hhmm || '').trim());
  if (!m) return 0;
  return parseInt(m[1], 10) * 60 + parseInt(m[2], 10);
}

function addMinutes(hhmm: string, mins: number): string {
  if (!mins) return hhmm;
  let t = toMinutes(hhmm) + mins;
  while (t < 0) t += 1440;
  t = t % 1440;
  return `${String(Math.floor(t / 60)).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}`;
}

function dijkstraStation(
  scenario: Scenario | null,
  start: string,
  goal: string,
  stepFree: boolean,
  liftClosed: boolean
): { dist: number; path: string[] } {
  if (!scenario?.stationMap?.nodes || !scenario?.stationMap?.edges) {
    return { dist: 10, path: ['east', 'security', 'lift', 'concourse', 'g2', goal] };
  }
  const nodes = scenario.stationMap.nodes as Record<string, [number, number]>;
  const edges = scenario.stationMap.edges as [string, string, number, boolean][];
  const adj: Record<string, Array<{ to: string; min: number }>> = {};
  for (const n of Object.keys(nodes)) adj[n] = [];
  for (const [f, t, min, sf] of edges) {
    if (stepFree && !sf) continue;
    if (liftClosed && (f === 'lift' || t === 'lift')) continue;
    if (adj[f] && adj[t]) {
      adj[f].push({ to: t, min });
      adj[t].push({ to: f, min });
    }
  }
  const dist: Record<string, number> = {};
  const prev: Record<string, string> = {};
  for (const n of Object.keys(adj)) dist[n] = Infinity;
  if (!(start in dist) || !(goal in dist)) return { dist: Infinity, path: [] };
  dist[start] = 0;
  const pq: Array<{ n: string; d: number }> = [{ n: start, d: 0 }];
  while (pq.length > 0) {
    pq.sort((a, b) => a.d - b.d);
    const cur = pq.shift()!;
    if (cur.d > dist[cur.n]) continue;
    if (cur.n === goal) break;
    for (const nb of adj[cur.n]) {
      const nd = cur.d + nb.min;
      if (nd < dist[nb.to]) {
        dist[nb.to] = nd;
        prev[nb.to] = cur.n;
        pq.push({ n: nb.to, d: nd });
      }
    }
  }
  if (dist[goal] === Infinity) return { dist: Infinity, path: [] };
  const path: string[] = [];
  let cur = goal;
  while (cur !== start) {
    path.push(cur);
    cur = prev[cur];
    if (!cur) return { dist: Infinity, path: [] };
  }
  path.push(start);
  path.reverse();
  return { dist: dist[goal], path };
}

export default function MyTrip({ id, navigate }: { id?: string; navigate: (to: string) => void }) {
  const {
    scenario,
    activeTripId,
    trip,
    tripEvents,
    refreshTrip,
    clock,
    demoState,
    a11y,
    speak,
    stopSpeaking,
    speaking,
    ttsSupported,
    lastSpoken,
    lang,
    t,
  } = useApp();

  const [busy, setBusy] = useState(true);
  const [error, setError] = useState('');
  const [reverseOrder, setReverseOrder] = useState(false);
  const [acceptedAlt, setAcceptedAlt] = useState<string | null>(null);
  const [selectedCandidate, setSelectedCandidate] = useState<string | null>(null);
  const [altLoading, setAltLoading] = useState(false);
  const [altError, setAltError] = useState('');
  const [candidates, setCandidates] = useState<AlternativeCandidateView[]>([]);

  const resolvedTripId = useMemo(() => {
    if (id && id !== 'new') return id;
    if (activeTripId) return activeTripId;
    return null;
  }, [id, activeTripId]);

  const pickupPlan = useMemo(() => getBookingStops(resolvedTripId), [resolvedTripId]);

  useEffect(() => {
    if (!resolvedTripId) {
      setBusy(false);
      return;
    }
    setBusy(true);
    setError('');
    refreshTrip(resolvedTripId)
      .then(() => setBusy(false))
      .catch((e: any) => {
        setError(e?.message || 'Trip not found');
        setBusy(false);
      });
  }, [resolvedTripId, refreshTrip]);

  const legs: BookingLeg[] = trip?.legs || [];
  const uniqueLegs = useMemo(() => {
    return legs.filter(
      (l, i, arr) =>
        arr.findIndex(
          (x) => x.serviceId === l.serviceId && x.dep === l.dep && x.arr === l.arr
        ) === i
    );
  }, [legs]);

  const first = uniqueLegs[0] || legs[0];
  const last = uniqueLegs[uniqueLegs.length - 1] || legs[legs.length - 1];

  const platform = trip?.platform ?? demoState.platform ?? scenario?.initialPlatform ?? 1;
  const previousPlatform =
    trip?.previousPlatform !== undefined ? trip.previousPlatform : demoState.previousPlatform;
  const platformChanged = previousPlatform != null && previousPlatform !== platform;
  const delayMinutes = trip?.delayMinutes ?? demoState.delayMinutes ?? 0;
  const liftClosed = Boolean(trip?.liftClosed ?? demoState.liftClosed);
  const connectionUnavailable = Boolean(
    trip?.connectionUnavailable ?? demoState.connectionUnavailable
  );

  const hasDisruption =
    delayMinutes > 0 || platformChanged || liftClosed || connectionUnavailable;

  const disruptionReason = useMemo(() => {
    const reasons: string[] = [];
    if (delayMinutes > 0) reasons.push(`delay_${delayMinutes}m`);
    if (platformChanged) reasons.push('platform_change');
    if (liftClosed) reasons.push('lift_closed');
    if (connectionUnavailable) reasons.push('connection_unavailable');
    return reasons.join(',') || 'disruption_review';
  }, [delayMinutes, platformChanged, liftClosed, connectionUnavailable]);

  const fetchAlternatives = useCallback(async () => {
    if (!resolvedTripId) return;
    setAltLoading(true);
    setAltError('');
    try {
      const res: any = await api.tripAlternatives(resolvedTripId, {
        stepFreeRequired: a11y.stepFree,
        reason: disruptionReason,
      });
      const rawList: any[] = Array.isArray(res?.candidates) ? res.candidates : [];
      const mapped: AlternativeCandidateView[] = rawList.map((c: any, idx: number) => {
        const cLegs = Array.isArray(c.legs) ? c.legs : [];
        const legLabel =
          cLegs.length > 0
            ? cLegs.map((l: any) => l.serviceId).join(' → ')
            : c.label || c.journeyId || `Option ${idx + 1}`;
        return {
          id: String(c.journeyId || c.id || `alt-${idx}`),
          title: legLabel,
          dep: c.dep || cLegs[0]?.dep || '—',
          arr: c.arr || cLegs[cLegs.length - 1]?.arr || '—',
          railFare: typeof c.railFare === 'number' ? c.railFare : undefined,
          timeDeltaMinutes: Number(c.timeDeltaMinutes || 0),
          fareDeltaInr: Number(c.fareDeltaInr || 0),
          eligible: Boolean(c.eligible),
          convenience: c.convenience,
          note:
            c.note ||
            c.reason ||
            'Planning-only candidate. No automatic rebooking or ticket exchange is performed.',
        };
      });
      setCandidates(mapped);
    } catch (e: any) {
      setAltError(e?.message || 'Could not load planning-only alternatives.');
    } finally {
      setAltLoading(false);
    }
  }, [resolvedTripId, a11y.stepFree, disruptionReason]);

  useEffect(() => {
    if (resolvedTripId && trip && hasDisruption) {
      fetchAlternatives();
    } else {
      setCandidates([]);
    }
  }, [resolvedTripId, trip, hasDisruption, fetchAlternatives]);

  const formation = scenario?.formation || ['C1', 'C2', 'C3', 'C4'];
  const cars = reverseOrder ? [...formation].reverse() : formation;
  const zoneOrder =
    scenario?.platformZoneOrder?.[String(platform)] ||
    (platform === 2 ? ['A', 'B', 'C', 'D'] : ['C', 'D', 'E', 'F']);
  const bookedCoach = first?.coach || 'C2';
  const bookedSeat = first?.seat || '12A';
  const coachIdx = cars.indexOf(bookedCoach);
  const zone = coachIdx >= 0 ? zoneOrder[coachIdx] : trip?.zone || 'D';

  // Determine trip phase
  const hasBoardingEvent = tripEvents.some(
    (e) => e.type === 'boarding' || e.type === 'platform_change'
  );
  const hasBoardedEvent = tripEvents.some((e) => e.type === 'board');
  const hasArrivedEvent = tripEvents.some((e) => e.type === 'arrive' || e.type === 'arrival');
  const nowMin = toMinutes(clock);

  const phase: 'home' | 'station' | 'onboard' | 'arrival' =
    trip?.status === 'arrived' || hasArrivedEvent
      ? 'arrival'
      : trip?.status === 'boarded' || hasBoardedEvent
      ? 'onboard'
      : hasBoardingEvent || nowMin >= toMinutes('08:05') || trip?.status === 'at station'
      ? 'station'
      : 'home';

  // Station walk time & margin
  const boardingCloses = scenario?.boardingCloses || '08:25';
  const stationWalk = useMemo(
    () => dijkstraStation(scenario, 'east', `p${platform}${zone}`, true, liftClosed),
    [scenario, platform, zone, liftClosed]
  );
  const walkMins = Number.isFinite(stationWalk.dist) ? Math.round(stationWalk.dist) : 10;
  const marginMins = Math.max(0, toMinutes(boardingCloses) - (nowMin + walkMins));

  // First-mile feeder calculation
  const firstMile = scenario?.firstMile;
  const busWalk = firstMile?.bus?.walkMinutes ?? 6;
  const busBuffer = firstMile?.bus?.bufferMinutes ?? 2;
  const busDepartArrive = firstMile?.bus?.departArrive || [
    ['07:43', '07:58'],
    ['07:57', '08:12'],
    ['08:07', '08:22'],
  ];
  const recommendedBus =
    busDepartArrive.find(
      ([dep, arr]) =>
        toMinutes(dep) - busWalk >= nowMin && toMinutes(arr) <= toMinutes(boardingCloses)
    ) ||
    busDepartArrive.find(([, arr]) => toMinutes(arr) <= toMinutes(boardingCloses)) ||
    busDepartArrive[1];
  const earlierBus = busDepartArrive[0];
  const leaveByTime = recommendedBus ? addMinutes(recommendedBus[0], -busWalk) : '07:51';

  // Last-mile bus replacement calculation
  const lastMile = scenario?.lastMile;
  const baseArr = last?.arr || '11:00';
  const delayedArr = addMinutes(baseArr, delayMinutes);
  const exitWalk = lastMile?.exitWalkMinutes ?? scenario?.arrival?.minutes ?? 4;
  const busRide = lastMile?.bus?.rideMinutes ?? 20;
  const busWalkHome = lastMile?.bus?.walkHomeMinutes ?? 5;
  const busDepartures = lastMile?.bus?.departures || ['11:06', '11:26', '11:46'];

  const normalReachTime = toMinutes(baseArr) + exitWalk;
  const actualReachTime = toMinutes(delayedArr) + exitWalk;
  const normalBusDep =
    busDepartures.find((d) => toMinutes(d) >= normalReachTime) || busDepartures[0];
  const actualBusDep =
    busDepartures.find((d) => toMinutes(d) >= actualReachTime) ||
    busDepartures[busDepartures.length - 1];
  const missedBus = delayMinutes > 0 && actualBusDep !== normalBusDep;
  const homeEta = addMinutes(actualBusDep, busRide + busWalkHome);

  // Spoken instruction text
  const currentInstruction = useMemo(() => {
    if (phase === 'home') {
      return `Leave home by ${leaveByTime} for ${firstMile?.bus?.name || 'Local B1'} at ${
        recommendedBus?.[0] || '07:57'
      }, arriving Boisar East entrance at ${
        recommendedBus?.[1] || '08:12'
      }. Walk ${busWalk} minutes to the bus stop. Boarding closes at ${boardingCloses}.`;
    }
    if (phase === 'station') {
      const platChange = platformChanged
        ? `Platform changed from ${previousPlatform} to ${platform}. `
        : '';
      if (liftClosed) {
        return `${platChange}Platform ${platform}, Zone ${zone} for Coach ${bookedCoach}, Seat ${bookedSeat}. Station lift is closed; use stairs or ask at the Help Desk for assistance.`;
      }
      return `${platChange}Platform ${platform}, Zone ${zone}. Take the lift to Gate ${platform} for Coach ${bookedCoach}, Seat ${bookedSeat}. ${walkMins} minute walk, ${marginMins} minutes spare before ${boardingCloses}.`;
    }
    if (phase === 'onboard') {
      const nextStop =
        nowMin < toMinutes(first?.arr || '09:40') && uniqueLegs.length === 1 && first?.serviceId === 'H1'
          ? 'Surat'
          : STOPS[last?.toStation || 'ADI'] || 'Ahmedabad';
      const delayPart =
        delayMinutes > 0
          ? ` Running ${delayMinutes} minutes late. Expected arrival ${delayedArr}.`
          : ` On schedule, arriving ${delayedArr}.`;
      const busPart = missedBus
        ? ` ${delayMinutes} minute rail delay means you will miss the ${normalBusDep} ${
            lastMile?.bus?.name || 'Local A2'
          } bus; next bus is ${actualBusDep}, home ETA ${homeEta}.`
        : '';
      return `You are on board Coach ${bookedCoach}, Seat ${bookedSeat}. Next stop ${nextStop}.${delayPart}${busPart}`;
    }
    return `Arrived at ${STOPS[last?.toStation || 'ADI'] || 'Ahmedabad'}. Follow signs to ${
      scenario?.arrival?.exit || 'Exit 2'
    }, ${scenario?.arrival?.pickup || 'Bay B'} (${exitWalk} minute walk). Next ${
      lastMile?.bus?.name || 'Local A2'
    } bus departs at ${actualBusDep}, home ETA ${homeEta}.`;
  }, [
    phase,
    leaveByTime,
    firstMile,
    recommendedBus,
    busWalk,
    boardingCloses,
    platformChanged,
    previousPlatform,
    platform,
    zone,
    bookedCoach,
    bookedSeat,
    liftClosed,
    walkMins,
    marginMins,
    nowMin,
    first,
    uniqueLegs.length,
    last,
    delayMinutes,
    delayedArr,
    missedBus,
    normalBusDep,
    lastMile,
    actualBusDep,
    homeEta,
    scenario,
    exitWalk,
  ]);

  if (busy) {
    return (
      <div className="card">
        <div className="card-body empty">Loading your trip…</div>
      </div>
    );
  }

  if (!resolvedTripId) {
    return (
      <section className="travel-panel travel-empty" aria-labelledby="no-trip">
        <span className="travel-sim-badge travel-mb-sm">
          <Icon name="route" size={14} />
          Smart My Trips
        </span>
        <h1 id="no-trip">No active trip yet</h1>
        <div>
          <p className="travel-mb-md">
            Find a train and book a seat to see live platform, coach, timeline, readiness checklist,
            and onward guidance here.
          </p>
          <div className="travel-cluster">
            <button type="button" className="btn" onClick={() => navigate('/search')}>
              <Icon name="search" size={18} />
              Find a train
            </button>
            <button type="button" className="btn-outline" onClick={() => navigate('/plan')}>
              <Icon name="mic" size={18} />
              Help me plan
            </button>
            <button type="button" className="btn-outline" onClick={() => navigate('/history')}>
              <Icon name="clock" size={18} />
              Journey history
            </button>
          </div>
        </div>
      </section>
    );
  }

  if (error || !trip) {
    return (
      <div className="card">
        <div className="card-body empty">
          <h3>Could not load trip</h3>
          <p className="travel-text-danger travel-mb-md">{error || 'Trip not found'}</p>
          <div className="travel-cluster">
            <button type="button" className="btn" onClick={() => navigate('/search')}>
              <Icon name="search" size={18} />
              Find a train
            </button>
            <button type="button" className="btn-outline" onClick={() => navigate('/history')}>
              Journey history
            </button>
          </div>
        </div>
      </div>
    );
  }

  const routeLegsForMap = uniqueLegs.map((l) => ({
    serviceId: l.serviceId,
    railType: /^[RL]/.test(l.serviceId) ? ('regular' as const) : ('bullet' as const),
    from: l.fromStation || l.from || 'BSR',
    to: l.toStation || l.to || 'ADI',
    dep: l.dep || '08:30',
    arr: l.arr || '11:00',
    fare: l.fare || 0,
  }));

  const stageLabel =
    phase === 'home'
      ? 'Upcoming · Pre-departure'
      : phase === 'station'
      ? 'At Boisar station · Boarding'
      : phase === 'onboard'
      ? 'On board · Live'
      : 'Arrived at destination';

  const phaseOrder = { home: 0, station: 1, onboard: 2, arrival: 3 }[phase];
  const exitLabel = scenario?.arrival?.exit || 'Exit 2';
  const pickupBay = scenario?.arrival?.pickup || 'Bay B';

  const isJourneyModeActive = phase === 'onboard' || demoState.stageIndex >= 2;
  const ob = trip?.onboardProgress;
  const originCode = first?.fromStation || first?.from || 'BSR';
  const destCode = last?.toStation || last?.to || 'ADI';
  const destName = STOPS[destCode] || destCode;
  const jmNextStation =
    ob?.nextStop ||
    (uniqueLegs.length === 1 && first?.serviceId === 'H1' && nowMin < toMinutes('09:40')
      ? 'Surat'
      : destName);
  const jmCurrentLocation =
    ob?.section ||
    (phase === 'arrival'
      ? `${destName} (${exitLabel}, ${pickupBay})`
      : phase === 'onboard'
      ? `En route ${STOPS[originCode] || originCode} → ${jmNextStation}`
      : `${STOPS[originCode] || originCode} (Platform ${platform}, Zone ${zone})`);
  const jmNextEta =
    (delayMinutes > 0 ? ob?.delayedEta : ob?.eta) ||
    (jmNextStation === 'Surat' ? addMinutes('09:40', delayMinutes) : delayedArr);

  const chronologicalSteps = [
    {
      time: leaveByTime,
      title: `Leave home for ${firstMile?.bus?.name || 'Local B1'} (${recommendedBus?.[0] || '07:57'})`,
      detail: pickupPlan?.pickup
        ? `Pickup: ${pickupPlan.pickup} · ${busWalk} min walk to stop`
        : `${busWalk} min walk to stop · Arrives East entrance ${recommendedBus?.[1] || '08:12'}`,
      state: phaseOrder > 0 ? 'done' : 'active',
    },
    {
      time: boardingCloses,
      title: `Board at Platform ${platform}, Zone ${zone} (closes ${boardingCloses})`,
      detail: `Coach ${bookedCoach}, Seat ${bookedSeat} · ${
        liftClosed ? 'Lift closed (use stairs / Help Desk)' : `${walkMins} min step-free walk`
      }`,
      state: phaseOrder > 1 ? 'done' : phaseOrder === 1 ? 'active' : 'upcoming',
    },
    ...uniqueLegs.map((leg) => ({
      time: leg.dep || '08:30',
      title: `${leg.serviceId}: ${STOPS[leg.fromStation || leg.from || 'BSR'] || leg.fromStation} to ${
        STOPS[leg.toStation || leg.to || 'ADI'] || leg.toStation
      }`,
      detail: `Scheduled ${leg.dep} – ${leg.arr}${
        delayMinutes > 0 ? ` · Live +${delayMinutes} min (${addMinutes(leg.arr || '11:00', delayMinutes)})` : ' · On schedule'
      }`,
      state: phaseOrder > 2 ? 'done' : phaseOrder === 2 ? 'active' : 'upcoming',
    })),
    {
      time: delayedArr,
      title: `Arrive ${STOPS[last?.toStation || 'ADI'] || 'Ahmedabad'} · ${exitLabel}, ${pickupBay}`,
      detail: `Onward ${lastMile?.bus?.name || 'Local A2'} at ${actualBusDep} (estimated) · Home ETA ${homeEta}`,
      state: phaseOrder === 3 ? 'active' : 'upcoming',
    },
  ];

  return (
    <div className="travel-page">
      <ol className="travel-stages" aria-label="Journey stages">
        {([
          ['home', 'To the station'],
          ['station', 'Boarding'],
          ['onboard', 'On board'],
          ['arrival', 'Arrival'],
        ] as const).map(([key, label]) => (
          <li key={key} aria-current={key === phase ? 'step' : undefined}>{label}</li>
        ))}
      </ol>

      <section className="travel-section" aria-label="Current journey instruction">
        <div className="travel-sign">
          <div>
            <span className="travel-sim-badge travel-mb-sm">
              <Icon name="clock" size={14} />
              Simulated live updates · {clock} IST
            </span>
            <h1>
              {phase === 'home' && `Leave by ${leaveByTime}`}
              {phase === 'station' &&
                (lang === 'en'
                  ? `Platform ${platform} · Zone ${zone}`
                  : `${t('trip.platformZone', { platform, zone })} (${platform} · ${zone})`)}
              {phase === 'onboard' &&
                `Next stop: ${
                  uniqueLegs.length === 1 &&
                  first?.serviceId === 'H1' &&
                  nowMin < toMinutes('09:40')
                    ? 'Surat'
                    : STOPS[last?.toStation || 'ADI'] || 'Ahmedabad'
                }`}
              {phase === 'arrival' && `${exitLabel} · ${pickupBay}`}
            </h1>
            <p className="travel-sign-context">
              {stageLabel} · {trip.date} · Booking {resolvedTripId}
            </p>
            <p className="travel-sign-route tabular">
              {uniqueLegs
                .map(
                  (l) =>
                    `${l.serviceId} (${STOPS[l.fromStation || 'BSR'] || l.fromStation} ${l.dep} to ${
                      STOPS[l.toStation || 'ADI'] || l.toStation
                    } ${l.arr})`
                )
                .join(' · ')}
            </p>
          </div>
          <div className="travel-sign-actions">
            {(phase === 'home' || phase === 'station') && (
              <button
                type="button"
                className="btn"
                onClick={() => navigate(`/station/${resolvedTripId}`)}
              >
                <Icon name="location" size={18} />
                {t('trip.stationMapBtn')}
              </button>
            )}
            {phase === 'onboard' && (
              <button
                type="button"
                className="btn"
                onClick={() => navigate(`/onboard/${resolvedTripId}`)}
              >
                <Icon name="train" size={18} />
                Open Onboard view
              </button>
            )}
            {phase === 'arrival' && (
              <button
                type="button"
                className="btn"
                onClick={() => navigate(`/arrival/${resolvedTripId}`)}
              >
                <Icon name="location" size={18} />
                Open Arrival &amp; onward
              </button>
            )}
            <button
              type="button"
              className="btn-outline"
              onClick={() => navigate(`/ticket/${resolvedTripId}`)}
            >
              <Icon name="ticket" size={18} />
              {t('trip.openTicketBtn')}
            </button>
            {(phase === 'onboard' || phase === 'arrival') && (
              <button
                type="button"
                className="btn-outline"
                onClick={() => navigate(`/station/${resolvedTripId}`)}
              >
                <Icon name="location" size={18} />
                {t('trip.stationMapBtn')}
              </button>
            )}
            <button
              type="button"
              className={speaking ? 'btn' : 'btn-ghost'}
              onClick={() => (speaking ? stopSpeaking() : speak(currentInstruction))}
            >
              <Icon name={speaking ? 'audio-off' : 'audio'} size={18} />
              {speaking ? t('trip.stopReading') : t('trip.speak')}
            </button>
          </div>
        </div>

        <div className="travel-body">
          {/* Journey Mode Active Banner (PS §3F) */}
          {isJourneyModeActive && (
            <section className="travel-panel travel-mb-md" aria-label="Journey Mode Active">
              <div className="travel-row-between travel-mb-sm">
                <div className="travel-inline-icon">
                  <span className="travel-sim-badge">
                    <Icon name="train" size={14} />
                    Journey Mode Active
                  </span>
                  <span className="travel-text-muted tabular">
                    {delayMinutes > 0 ? `+${delayMinutes} min delay` : 'Live · On schedule'}
                  </span>
                </div>
                <button
                  type="button"
                  className="btn"
                  onClick={() => navigate(`/onboard/${resolvedTripId}`)}
                >
                  <Icon name="train" size={18} />
                  Open Live Journey Mode
                </button>
              </div>
              <div className="breakdown travel-mb-0">
                <div className="breakdown-row">
                  <span>Current Location → Next Station → ETA</span>
                  <strong className="tabular">
                    {jmCurrentLocation} → {jmNextStation} → {jmNextEta} IST
                  </strong>
                </div>
                <div className="breakdown-row travel-no-border">
                  <span>Destination · Coach · Seat</span>
                  <strong className="tabular">
                    {destName} · Coach {bookedCoach} · Seat {bookedSeat}
                  </strong>
                </div>
              </div>
            </section>
          )}

          {/* Superseded Platform Banner */}
          {platformChanged && (
            <div className="status warn travel-mt-0 travel-mb-md" role="status">
              <span className="travel-inline-icon">
                <Icon name="alert" size={18} />
                <span>
                  <strong>Platform changed:</strong>{' '}
                  <span className="travel-strike">
                    {lang === 'en'
                      ? `Platform ${previousPlatform} (superseded)`
                      : `${t('trip.superseded', { prev: previousPlatform })} (${previousPlatform})`}
                  </span>{' '}
                  to{' '}
                  <strong>
                    {lang === 'en'
                      ? `Platform ${platform} · Zone ${zone}`
                      : `${t('trip.platformZone', { platform, zone })} (${platform} · ${zone})`}
                  </strong>
                  . Old directions are no longer current.
                </span>
              </span>
            </div>
          )}

          {/* Disruption Recovery Panel (Delay / Platform Change / Lift Closed / Connection Unavailable) */}
          {hasDisruption && (
            <section className="travel-disruption-panel travel-mb-md" aria-labelledby="disruption-recovery-title">
              <div className="travel-row-between travel-mb-sm">
                <div className="travel-inline-icon">
                  <Icon name="alert" size={20} />
                  <h2 id="disruption-recovery-title" className="travel-mb-0">
                    Disruption recovery · Planning-only alternatives
                  </h2>
                </div>
                <button
                  type="button"
                  className="btn-outline travel-btn-compact"
                  onClick={fetchAlternatives}
                  disabled={altLoading}
                >
                  {altLoading ? 'Checking…' : 'Refresh alternatives'}
                </button>
              </div>
              <p className="travel-text-muted travel-mb-sm">
                Active disruption detected (
                {[
                  delayMinutes > 0 ? `+${delayMinutes} min delay` : null,
                  platformChanged ? `Platform ${previousPlatform} to ${platform}` : null,
                  liftClosed ? 'Station lift closed' : null,
                  connectionUnavailable ? 'Onward connection unavailable' : null,
                ]
                  .filter(Boolean)
                  .join(' · ')}
                ). Candidates below are <strong>planning-only</strong> — no automatic rebooking or ticket exchange is performed without your explicit confirmation.
              </p>

              {altError && (
                <div className="status error travel-mt-0 travel-mb-sm" role="alert">
                  {altError}
                </div>
              )}

              {candidates.length > 0 && (
                <div className="travel-stack-sm">
                  {candidates.map((cand) => {
                    const selected = selectedCandidate === cand.id;
                    return (
                      <div
                        key={cand.id}
                        className={`travel-alt-card ${selected ? 'travel-alt-card--selected' : ''}`}
                      >
                        <div>
                          <div className="travel-inline-icon">
                            <strong>{cand.title}</strong>
                            <span className="travel-sim-badge">Planning-only</span>
                          </div>
                          <div className="travel-text-muted tabular">
                            {cand.dep} – {cand.arr}
                            {cand.railFare != null ? ` · ₹${cand.railFare}` : ''}
                            {cand.timeDeltaMinutes !== 0
                              ? ` · ${cand.timeDeltaMinutes > 0 ? '+' : ''}${cand.timeDeltaMinutes} min`
                              : ''}
                            {cand.fareDeltaInr !== 0
                              ? ` · ${cand.fareDeltaInr > 0 ? '+₹' : '-₹'}${Math.abs(cand.fareDeltaInr)}`
                              : ''}
                            {!cand.eligible ? ' · Ineligible for current profile' : ''}
                          </div>
                          {cand.note && <div className="travel-text-note">{cand.note}</div>}
                        </div>
                        <div className="travel-actions-row">
                          <button
                            type="button"
                            className={selected ? 'btn' : 'btn-outline'}
                            disabled={!cand.eligible}
                            onClick={() => setSelectedCandidate(cand.id)}
                          >
                            {selected ? 'Selected (planning-only)' : 'Review option'}
                          </button>
                          {selected && (
                            <button
                              type="button"
                              className="btn-outline travel-btn-compact"
                              onClick={() => navigate('/search')}
                            >
                              Book new in Search
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {connectionUnavailable && (
                <div className="travel-stack-sm travel-mt-md">
                  <div className="eyebrow">Onward last-mile options (planning-only)</div>
                  {[
                    {
                      id: 'alt-bus-later',
                      title: `${lastMile?.bus?.name || 'Local A2'} next accessible bus (${addMinutes(
                        actualBusDep,
                        20
                      )})`,
                      detail: `Step-free low-floor bus from ${pickupBay} · Estimated ₹${
                        lastMile?.bus?.fare ?? 30
                      } · Home ETA ${addMinutes(homeEta, 20)}`,
                    },
                    {
                      id: 'alt-cab',
                      title: `Step-free cab pickup at ${exitLabel}, ${pickupBay}`,
                      detail: `Estimated ~₹${lastMile?.cab?.estimatedFare ?? 180} · ${
                        lastMile?.cab?.driveMinutes ?? 18
                      } min drive · External Rapido handoff`,
                    },
                  ].map((alt) => (
                    <div
                      key={alt.id}
                      className={`travel-alt-card ${acceptedAlt === alt.id ? 'travel-alt-card--selected' : ''}`}
                    >
                      <div>
                        <strong>{alt.title}</strong>
                        <div className="travel-text-muted">{alt.detail}</div>
                      </div>
                      <button
                        type="button"
                        className={acceptedAlt === alt.id ? 'btn' : 'btn-outline'}
                        onClick={() => setAcceptedAlt(alt.id)}
                      >
                        {acceptedAlt === alt.id ? 'Accepted (planning-only)' : 'Accept alternative'}
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </section>
          )}

          {/* Pickup and drop-off plan chosen at booking */}
          {pickupPlan && (
            <div className="travel-panel travel-mb-md" aria-labelledby="trip-stops-title">
              <h2 id="trip-stops-title">Pickup and drop-off</h2>
              <div className="breakdown travel-mt-sm">
                <div className="breakdown-row">
                  <span>Pickup · to {STOPS[first?.fromStation || 'BSR'] || first?.fromStation}</span>
                  <strong>{pickupPlan.pickup || 'Not set'}</strong>
                </div>
                <div className="breakdown-row">
                  <span>Drop-off · from {STOPS[last?.toStation || 'ADI'] || last?.toStation}</span>
                  <strong>{pickupPlan.dropoff || 'Not set'}</strong>
                </div>
                {pickupPlan.scheduleEnabled && pickupPlan.pickupTime && (
                  <div className="breakdown-row travel-no-border">
                    <span>Scheduled pickup (demo)</span>
                    <strong className="tabular">{pickupPlan.pickupTime}</strong>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Phase-specific primary guidance */}
          {phase === 'home' && (
            <div className="travel-columns travel-columns--trip">
              <div className="breakdown travel-mb-0">
                <h2>
                  {firstMile?.bus?.name || 'Local B1'} at {recommendedBus?.[0] || '07:57'}
                </h2>
                <p className="travel-subheading">Feeder to Boisar station</p>
                <p className="travel-mb-sm">
                  Walk {busWalk} min to stop ({busBuffer} min buffer) · Arrives East entrance{' '}
                  <strong className="tabular">{recommendedBus?.[1] || '08:12'}</strong> · Estimated fare{' '}
                  <strong className="tabular">₹{firstMile?.bus?.fare ?? 20}</strong>
                </p>
                <div className="call travel-mt-0 travel-mb-0">
                  Boarding closes at <span className="tabular">{boardingCloses}</span>. Leave home by{' '}
                  <span className="tabular">{leaveByTime}</span>.
                </div>
              </div>

              <div className="breakdown travel-mb-0">
                <h2>Other ways to the station</h2>
                <div className="breakdown-row">
                  <span>Earlier feeder ({firstMile?.bus?.name || 'Local B1'})</span>
                  <span className="tabular">
                    {earlierBus?.[0] || '07:43'} – {earlierBus?.[1] || '07:58'} (leave{' '}
                    {addMinutes(earlierBus?.[0] || '07:43', -busWalk)})
                  </span>
                </div>
                <div className="breakdown-row travel-no-border">
                  <span>
                    Cab estimate (~₹{firstMile?.cab?.estimatedFare ?? 130} ·{' '}
                    {firstMile?.cab?.pickupMinutes ?? 5} min pickup +{' '}
                    {firstMile?.cab?.driveMinutes ?? 15} min drive)
                  </span>
                  <a
                    href={lastMile?.cab?.externalUrl || 'https://www.rapido.bike/'}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="btn-outline travel-btn-compact"
                  >
                    Open Rapido (external)
                  </a>
                </div>
                <p className="travel-text-note">
                  External link only — no cab availability or booking confirmation claimed.
                </p>
              </div>
            </div>
          )}

          {phase === 'station' && (
            <div className="travel-stack-md">
              <div className="travel-columns travel-columns--trip">
                <div className="breakdown travel-mb-0">
                  <div className="eyebrow">Step-free station route</div>
                  {liftClosed ? (
                    <div className="status error travel-mt-0" role="alert">
                      <strong>Assistance required:</strong> Station lift is closed. No step-free
                      route remains — use stairs or ask at the Help Desk near Security.
                    </div>
                  ) : (
                    <>
                      <h2 className="travel-mb-sm">
                        {lang === 'en'
                          ? `Take the lift to Gate ${platform}`
                          : `${t('trip.takeLift', { gate: platform })} · ${platform}`}
                      </h2>
                      <p className="tabular travel-text-positive">
                        {lang === 'en'
                          ? `${walkMins} min walk · ${marginMins} min spare before ${boardingCloses}`
                          : `${t('trip.walkSpare', { walk: walkMins, spare: marginMins })} (${walkMins} / ${marginMins} min · ${boardingCloses})`}
                      </p>
                    </>
                  )}
                  <div className="travel-mt-sm">
                    <strong>Ticket:</strong> Coach {bookedCoach} · Seat {bookedSeat} ·{' '}
                    {first?.serviceId}
                  </div>
                </div>

                <div className="breakdown travel-mb-0">
                  <div className="travel-row-between">
                    <div className="eyebrow travel-mb-0">
                      Coach formation · Platform {platform}
                    </div>
                    <button
                      type="button"
                      className="btn-outline travel-btn-compact"
                      onClick={() => setReverseOrder((r) => !r)}
                    >
                      {reverseOrder ? 'Standard coach order' : 'Reverse coach order'}
                    </button>
                  </div>
                  <div className="strip" aria-label="Coach positions by platform zone">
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
                  <p className="travel-text-muted">
                    Your booked coach <strong>{bookedCoach}</strong> boards at{' '}
                    <strong>Zone {zone}</strong>.
                  </p>
                </div>
              </div>
            </div>
          )}

          {(phase === 'onboard' || phase === 'arrival') && (
            <div className="travel-stack-md">
              <div className="breakdown travel-mb-0">
                <div className="breakdown-row">
                  <span>Coach &amp; seat</span>
                  <strong className="tabular">
                    {bookedCoach} · Seat {bookedSeat}
                  </strong>
                </div>
                <div className="breakdown-row">
                  <span>Scheduled vs live ETA ({STOPS[last?.toStation || 'ADI'] || 'Ahmedabad'})</span>
                  <span className="tabular">
                    {baseArr} →{' '}
                    <strong className={delayMinutes > 0 ? 'travel-text-danger' : 'travel-text-positive'}>
                      {delayedArr}
                    </strong>{' '}
                    {delayMinutes > 0 ? `(+${delayMinutes} min)` : '(On time)'}
                  </span>
                </div>
                <div className="breakdown-row travel-no-border">
                  <span>Arrival exit &amp; pickup bay</span>
                  <strong>
                    {exitLabel} · {pickupBay} ({exitWalk} min walk)
                  </strong>
                </div>
              </div>

              {missedBus ? (
                <div className="status warn travel-mt-0" role="status">
                  <strong>Onward bus impact:</strong> {delayMinutes} min rail delay → missed{' '}
                  {normalBusDep} {lastMile?.bus?.name || 'Local A2'} → next bus {actualBusDep}, home
                  ETA {homeEta}.
                </div>
              ) : (
                <div className="call travel-mt-0">
                  Onward {lastMile?.bus?.name || 'Local A2'} departs at{' '}
                  <span className="tabular">{actualBusDep}</span> from {pickupBay} · Home ETA{' '}
                  <span className="tabular">{homeEta}</span>.
                </div>
              )}
            </div>
          )}

          {/* Chronological Journey Timeline & Readiness Checklist */}
          <div className="travel-columns travel-mt-md">
            <section className="travel-panel" aria-labelledby="trip-timeline-title">
              <h2 id="trip-timeline-title">Chronological timeline</h2>
              <ol className="travel-timeline-list">
                {chronologicalSteps.map((step, idx) => (
                  <li
                    key={`${step.time}-${idx}`}
                    className={`travel-timeline-step travel-timeline-step--${step.state}`}
                  >
                    <span className="tabular travel-text-muted">{step.time}</span>
                    <span className="travel-timeline-dot" aria-hidden="true" />
                    <div>
                      <strong>{step.title}</strong>
                      <div className="travel-text-muted">{step.detail}</div>
                    </div>
                  </li>
                ))}
              </ol>
            </section>

            <section className="travel-panel" aria-labelledby="trip-readiness-title">
              <h2 id="trip-readiness-title">Journey readiness checklist</h2>
              <ul className="travel-checklist">
                <li className="travel-checklist-item">
                  <span className="travel-inline-icon">
                    <Icon name="check" size={18} />
                    <span>
                      <strong>Ticket &amp; QR ready:</strong> Coach {bookedCoach}, Seat {bookedSeat}
                    </span>
                  </span>
                  <button
                    type="button"
                    className="btn-outline travel-btn-compact"
                    onClick={() => navigate(`/ticket/${resolvedTripId}`)}
                  >
                    Open QR
                  </button>
                </li>
                <li className={liftClosed ? 'travel-checklist-item travel-checklist-item--warn' : 'travel-checklist-item'}>
                  <span className="travel-inline-icon">
                    <Icon name={liftClosed ? 'alert' : 'lift'} size={18} />
                    <span>
                      <strong>Platform {platform}, Zone {zone}:</strong>{' '}
                      {liftClosed ? 'Lift closed — assistance needed' : `${walkMins} min station walk`}
                    </span>
                  </span>
                  <button
                    type="button"
                    className="btn-outline travel-btn-compact"
                    onClick={() => navigate(`/station/${resolvedTripId}`)}
                  >
                    Station map
                  </button>
                </li>
                <li className="travel-checklist-item">
                  <span className="travel-inline-icon">
                    <Icon name="grid" size={18} />
                    <span>
                      <strong>Meals, luggage &amp; assistance</strong>
                    </span>
                  </span>
                  <button
                    type="button"
                    className="btn-outline travel-btn-compact"
                    onClick={() => navigate('/services')}
                  >
                    Services
                  </button>
                </li>
                <li className="travel-checklist-item">
                  <span className="travel-inline-icon">
                    <Icon name="help" size={18} />
                    <span>
                      <strong>Need help or special assistance?</strong>
                    </span>
                  </span>
                  <button
                    type="button"
                    className="btn-outline travel-btn-compact"
                    onClick={() => navigate('/support')}
                  >
                    Support
                  </button>
                </li>
              </ul>
            </section>
          </div>

          {/* Text fallback for spoken instruction */}
          <div
            className="status travel-mt-md"
            aria-live="polite"
            aria-label="Spoken guidance text fallback"
          >
            <strong>Voice / text guide:</strong> {lastSpoken || currentInstruction}
            {!ttsSupported && ' (Browser speech synthesis unavailable — showing text fallback.)'}
          </div>
        </div>
      </section>

      {/* Alerts & Live Corridor Map */}
      <Alerts tripId={resolvedTripId} />

      <div className="travel-grid-2 travel-mt-md">
        <PhoneAlertsCard tripId={resolvedTripId} />
        <ShareOfflineCard tripId={resolvedTripId} trip={trip} />
      </div>

      <section className="travel-panel travel-corridor" aria-labelledby="trip-corridor">
        <h2 id="trip-corridor">Rail corridor</h2>
        <RouteMap
          legs={routeLegsForMap}
          delayMinutes={delayMinutes}
          interactive={true}
          showDeviceOption={true}
        />
      </section>
    </div>
  );
}
