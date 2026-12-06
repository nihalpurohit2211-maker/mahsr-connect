import { useEffect, useMemo, useRef, useState } from 'react';
import { api } from '../services/api';
import { useApp } from '../context/AppContext';
import StationSchematic from '../components/StationSchematic';
import Icon from '../components/Icon';
import './travel.css';
import type {
  StationExplorerResponse,
  StationExplorerSummary,
  StationInfo,
  StationRouteResponse,
} from '../types/api';

const TOKENS = {
  navy: '#10243B',
  action: '#0756C9',
  ink: '#13233B',
  muted: '#53657B',
  bg: '#F5F7FA',
  white: '#FFFFFF',
  border: '#D8E0E8',
  positive: '#16764B',
  positiveBg: '#E8F5EE',
  warning: '#A85D12',
  warningBg: '#FEF3E6',
  danger: '#B42318',
  dangerBg: '#FDECEC',
};

function defaultStartNode(data: StationExplorerResponse): string {
  const st = data.station;
  if (!st || !st.nodes?.length) return '';
  if (st.entrances?.length) {
    const first = st.entrances[0] as any;
    if (first.node || first.nodeId) return first.node || first.nodeId;
  }
  const entrance = st.nodes.find((n) => n.type === 'entrance');
  if (entrance) return entrance.id;
  return st.nodes[0].id;
}

function defaultTargetNode(data: StationExplorerResponse, startId: string): string {
  const st = data.station;
  if (!st || !st.nodes?.length) return '';
  const plat = st.nodes.find((n) => n.type === 'platform' && n.id !== startId);
  if (plat) return plat.id;
  const exit = st.nodes.find((n) => (n.type === 'exit' || n.type === 'poi') && n.id !== startId);
  if (exit) return exit.id;
  return st.nodes[st.nodes.length - 1].id;
}

export default function StationExplorer({
  id,
  navigate,
}: {
  id?: string;
  navigate: (to: string) => void;
}) {
  const { a11y, setStepFreeGlobal } = useApp();
  const initialCode = (id || 'BSR').trim().toUpperCase();

  const [selectedCode, setSelectedCode] = useState<string>(initialCode);
  const [registryStations, setRegistryStations] = useState<StationExplorerSummary[]>([]);
  const [corridorStations, setCorridorStations] = useState<StationInfo[]>([]);
  const [stationData, setStationData] = useState<StationExplorerResponse | null>(null);
  const [routeData, setRouteData] = useState<StationRouteResponse | null>(null);
  const [loadingStation, setLoadingStation] = useState<boolean>(true);
  const [loadingRoute, setLoadingRoute] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string>('');

  const [startNode, setStartNode] = useState<string>('');
  const [targetNode, setTargetNode] = useState<string>('');
  const [userLandmark, setUserLandmark] = useState<string | null>(null);
  const [clickMode, setClickMode] = useState<'start' | 'target' | 'landmark'>('target');
  const [activeFloor, setActiveFloor] = useState<string>('');

  const [stepFree, setStepFreeState] = useState<boolean>(() => a11y.stepFree ?? true);
  const [liftClosed, setLiftClosed] = useState<boolean>(false);

  // Platform & coach lookup state
  const [lookupPlatform, setLookupPlatform] = useState<string>('');
  const [lookupCoach, setLookupCoach] = useState<string>('');
  const [reverseCoachOrder, setReverseCoachOrder] = useState<boolean>(false);

  const routeReqRef = useRef<number>(0);

  useEffect(() => {
    setStepFreeState(a11y.stepFree);
  }, [a11y.stepFree]);

  useEffect(() => {
    if (id) {
      const upper = id.trim().toUpperCase();
      if (upper !== selectedCode) setSelectedCode(upper);
    }
  }, [id, selectedCode]);

  // Load station lists once
  useEffect(() => {
    let cancelled = false;
    Promise.all([api.stationExplorerList(), api.stations()])
      .then(([explorerRes, corridorRes]) => {
        if (cancelled) return;
        setRegistryStations(explorerRes?.stations || []);
        setCorridorStations(corridorRes || []);
      })
      .catch(() => {
        // Fallback handled gracefully by individual station fetch
      });
    return () => {
      cancelled = true;
    };
  }, []);

  // Load selected station details
  useEffect(() => {
    let cancelled = false;
    setLoadingStation(true);
    setErrorMsg('');
    setRouteData(null);

    api
      .stationExplorer(selectedCode)
      .then((res) => {
        if (cancelled) return;
        setStationData(res);
        if (res.available && res.station) {
          const st = res.station;
          const sId = defaultStartNode(res);
          const tId = defaultTargetNode(res, sId);
          setStartNode(sId);
          setTargetNode(tId);
          setUserLandmark(sId);
          setActiveFloor(st.floors?.[0]?.id || '');

          const firstPlat = st.platforms?.[0];
          setLookupPlatform(firstPlat?.id || '');
          setLookupCoach(firstPlat?.coachOrder?.[1] || firstPlat?.coachOrder?.[0] || '');
          setReverseCoachOrder(false);
        } else {
          setStartNode('');
          setTargetNode('');
          setUserLandmark(null);
          setActiveFloor('');
        }
      })
      .catch((err) => {
        if (cancelled) return;
        setStationData(null);
        setErrorMsg(err instanceof Error ? err.message : `Unable to load station ${selectedCode}`);
      })
      .finally(() => {
        if (!cancelled) setLoadingStation(false);
      });

    return () => {
      cancelled = true;
    };
  }, [selectedCode]);

  // Recompute route whenever start, target, stepFree, or liftClosed changes
  useEffect(() => {
    if (!stationData?.available || !startNode || !targetNode) {
      setRouteData(null);
      return;
    }
    const reqId = ++routeReqRef.current;
    setLoadingRoute(true);
    api
      .stationRoute(selectedCode, {
        startNode,
        targetNode,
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
      })
      .finally(() => {
        if (routeReqRef.current === reqId) setLoadingRoute(false);
      });
  }, [selectedCode, stationData?.available, startNode, targetNode, stepFree, liftClosed]);

  const handleSelectStation = (code: string) => {
    const upper = code.trim().toUpperCase();
    setSelectedCode(upper);
    navigate(`/stations/${encodeURIComponent(upper)}`);
  };

  const handleStepFreeToggle = (next: boolean) => {
    setStepFreeState(next);
    setStepFreeGlobal(next);
  };

  const handleNodeClick = (nodeId: string) => {
    if (clickMode === 'start') {
      setStartNode(nodeId);
      setUserLandmark(nodeId);
    } else if (clickMode === 'target') {
      setTargetNode(nodeId);
    } else {
      setUserLandmark(nodeId);
    }
  };

  // Combine registry stations + corridor-only stations without duplicates
  const allStationOptions = useMemo(() => {
    const seen = new Set<string>();
    const items: Array<{ id: string; name: string; network: string; hasIndoor: boolean }> = [];
    for (const st of registryStations) {
      seen.add(st.id.toUpperCase());
      items.push({
        id: st.id,
        name: st.name,
        network: st.network === 'conventional' ? 'Conventional' : 'HSR',
        hasIndoor: true,
      });
    }
    for (const cs of corridorStations) {
      const code = String(cs.code).toUpperCase();
      if (seen.has(code)) continue;
      seen.add(code);
      items.push({
        id: code,
        name: cs.name,
        network: 'HSR',
        hasIndoor: false,
      });
    }
    return items;
  }, [registryStations, corridorStations]);

  const station = stationData?.station;
  const platforms = station?.platforms || [];
  const activeLookupPlatform = platforms.find((p) => p.id === lookupPlatform) || platforms[0];
  const lookupCoaches = useMemo(() => {
    if (!activeLookupPlatform) return [];
    return reverseCoachOrder
      ? [...activeLookupPlatform.coachOrder].reverse()
      : activeLookupPlatform.coachOrder;
  }, [activeLookupPlatform, reverseCoachOrder]);

  const resolvedLookupZone = useMemo(() => {
    if (!activeLookupPlatform || !lookupCoach) return null;
    const idx = lookupCoaches.indexOf(lookupCoach);
    if (idx < 0) return null;
    return activeLookupPlatform.zones[idx] || null;
  }, [activeLookupPlatform, lookupCoaches, lookupCoach]);

  const handleRouteToCoach = () => {
    if (!station || !activeLookupPlatform || !resolvedLookupZone) return;
    const target = (station.nodes as any[]).find(
      (n) =>
        n.type === 'platform' &&
        (n.platform === activeLookupPlatform.id ||
          n.platform?.toUpperCase() === activeLookupPlatform.id.toUpperCase()) &&
        n.zone === resolvedLookupZone
    );
    if (target) {
      setTargetNode(target.id);
      if (target.floor) setActiveFloor(target.floor);
    }
  };

  const spokenDirections = useMemo(() => {
    if (!station) return '';
    if (!stationData?.available) {
      return `Indoor schematic is not available for ${station.name}.`;
    }
    if (!routeData) return '';
    if (!routeData.reachable) {
      return `No accessible route found at ${station.name}. ${
        routeData.requiresAssistance ? 'Please ask at the Help Desk for assistance.' : ''
      }`;
    }
    return routeData.instructions.join('. ');
  }, [station, stationData?.available, routeData]);

  return (
    <div className="travel-page">
      {/* Header Banner */}
      <section className="travel-sign" aria-label="Station Explorer header">
        <div>
          <h1 style={{ fontSize: 'clamp(1.6rem, 3.4vw, 2.4rem)' }}>
            {station ? `${station.name} (${station.id})` : `Station Explorer (${selectedCode})`}
          </h1>
          <p className="travel-sign-context">
            {station?.network === 'conventional'
              ? 'Conventional Rail Terminal · Separate from HSR network'
              : 'MAHSR High-Speed Rail Corridor · Floor-aware schematic explorer'}
          </p>
          <p className="travel-sign-route">
            Explore station levels, check step-free lift access, and look up platform zones without a ticket.
          </p>
        </div>
        <div className="travel-sign-actions">
          <button type="button" className="btn" onClick={() => navigate('/search')}>
            Plan a journey
          </button>
          <button type="button" className="btn-outline" onClick={() => navigate('/')}>
            Home
          </button>
        </div>
      </section>

      {/* Station Selector Bar */}
      <section className="travel-panel" aria-labelledby="station-selector-heading">
        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: 12,
            marginBottom: 12,
          }}
        >
          <h2 id="station-selector-heading" style={{ margin: 0 }}>
            Select station
          </h2>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', minWidth: 0 }}>
            <label htmlFor="station-picker-select" style={{ fontWeight: 600, fontSize: 13.5 }}>
              All corridor stations:
            </label>
            <select
              id="station-picker-select"
              value={selectedCode}
              onChange={(e) => handleSelectStation(e.target.value)}
              style={{
                minHeight: 44,
                minWidth: 0,
                maxWidth: '100%',
                padding: '0 12px',
                borderRadius: 6,
                border: `1px solid ${TOKENS.border}`,
                background: TOKENS.white,
                color: TOKENS.ink,
                fontSize: 14,
                fontWeight: 600,
              }}
            >
              {allStationOptions.map((opt) => (
                <option key={opt.id} value={opt.id}>
                  {opt.name} ({opt.id}) — {opt.network}
                  {opt.hasIndoor ? '' : ' [No indoor map]'}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Quick-select buttons for the 5 featured stations */}
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }} role="group" aria-label="Featured stations">
          {['BSR', 'SRT', 'M', 'MMCT', 'ADI'].map((code) => {
            const match = allStationOptions.find((s) => s.id === code);
            const active = selectedCode === code;
            return (
              <button
                key={code}
                type="button"
                aria-pressed={active}
                onClick={() => handleSelectStation(code)}
                style={{
                  minHeight: 44,
                  padding: '0 14px',
                  borderRadius: 6,
                  border: `1px solid ${active ? TOKENS.action : TOKENS.border}`,
                  background: active ? TOKENS.action : TOKENS.white,
                  color: active ? TOKENS.white : TOKENS.ink,
                  fontWeight: 600,
                  fontSize: 13.5,
                  cursor: 'pointer',
                }}
              >
                {match ? `${match.name} (${code})` : code}
              </button>
            );
          })}
        </div>
      </section>

      {errorMsg && (
        <div className="status error" role="alert">
          <strong>Unable to load station:</strong> {errorMsg}
        </div>
      )}

      {loadingStation && (
        <div className="travel-panel">
          <p style={{ margin: 0, color: TOKENS.muted }}>Loading station schematic…</p>
        </div>
      )}

      {/* Planning-only & Conventional rail notices */}
      {!loadingStation && station && (station as any).planningOnly && (
        <div className="status warn" role="status">
          <strong>Planning-only schematic:</strong>{' '}
          {(station as any).planningNote ||
            'This multi-level layout is a planning illustration only and is not a certified station plan.'}
        </div>
      )}

      {!loadingStation && station && station.network === 'conventional' && (
        <div
          className="travel-panel"
          style={{ borderLeft: `4px solid ${TOKENS.navy}` }}
          aria-label="Conventional rail network notice"
        >
          <h2 style={{ marginTop: 0, fontSize: 17 }}>Conventional Rail Identity (MMCT)</h2>
          <p style={{ margin: '0 0 10px', color: TOKENS.muted, fontSize: 14 }}>
            Mumbai Central (MMCT) is a Western Railway conventional terminal — it is a separate station
            and network from Mumbai BKC (M) HSR terminal.
          </p>
          {Array.isArray(station.connections) && station.connections.length > 0 && (
            <div style={{ display: 'grid', gap: 8 }}>
              {station.connections.map((conn: any, idx: number) => (
                <div
                  key={idx}
                  style={{
                    display: 'flex',
                    flexWrap: 'wrap',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    gap: 10,
                    padding: 12,
                    borderRadius: 6,
                    background: TOKENS.bg,
                    border: `1px solid ${TOKENS.border}`,
                  }}
                >
                  <div>
                    <div style={{ fontWeight: 700, fontSize: 14, color: TOKENS.ink }}>
                      {conn.label}{' '}
                      <span
                        style={{
                          marginLeft: 6,
                          padding: '2px 6px',
                          borderRadius: 4,
                          fontSize: 11,
                          background: TOKENS.warningBg,
                          color: TOKENS.warning,
                        }}
                      >
                        {conn.status || 'planning-only'}
                      </span>
                    </div>
                    {conn.note && (
                      <div style={{ fontSize: 13, color: TOKENS.muted, marginTop: 2 }}>{conn.note}</div>
                    )}
                  </div>
                  {conn.to && (
                    <button
                      type="button"
                      className="btn-outline"
                      style={{ minHeight: 44 }}
                      onClick={() => handleSelectStation(conn.to)}
                    >
                      Open {conn.to} schematic
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Main Workspace */}
      {!loadingStation && stationData && (
        <div className="travel-station-layout">
          {/* Left Column: Routing Controls + Step-by-step */}
          <section className="travel-panel travel-station-steps" aria-labelledby="explorer-route-title">
            <h2 id="explorer-route-title">Indoor route &amp; simulation</h2>

            {!stationData.available ? (
              <p style={{ margin: 0, color: TOKENS.muted, fontSize: 14 }}>
                Indoor routing is unavailable because this station does not have a mapped indoor graph yet.
              </p>
            ) : (
              <>
                <div style={{ display: 'grid', gap: 10 }}>
                  <div>
                    <label
                      htmlFor="explorer-start-node"
                      style={{ display: 'block', fontWeight: 600, fontSize: 13, marginBottom: 4 }}
                    >
                      Start location
                    </label>
                    <select
                      id="explorer-start-node"
                      value={startNode}
                      onChange={(e) => {
                        setStartNode(e.target.value);
                        setUserLandmark(e.target.value);
                      }}
                      style={{
                        width: '100%',
                        minHeight: 44,
                        padding: '0 10px',
                        borderRadius: 6,
                        border: `1px solid ${TOKENS.border}`,
                        background: TOKENS.white,
                        color: TOKENS.ink,
                        fontSize: 14,
                      }}
                    >
                      {station?.nodes.map((n) => (
                        <option key={n.id} value={n.id}>
                          {n.label} ({n.floor})
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label
                      htmlFor="explorer-target-node"
                      style={{ display: 'block', fontWeight: 600, fontSize: 13, marginBottom: 4 }}
                    >
                      Target destination
                    </label>
                    <select
                      id="explorer-target-node"
                      value={targetNode}
                      onChange={(e) => setTargetNode(e.target.value)}
                      style={{
                        width: '100%',
                        minHeight: 44,
                        padding: '0 10px',
                        borderRadius: 6,
                        border: `1px solid ${TOKENS.border}`,
                        background: TOKENS.white,
                        color: TOKENS.ink,
                        fontSize: 14,
                      }}
                    >
                      {station?.nodes.map((n) => (
                        <option key={n.id} value={n.id}>
                          {n.label} ({n.floor})
                        </option>
                      ))}
                    </select>
                  </div>

                  {/* Map click target mode */}
                  <div style={{ display: 'grid', gap: 4 }}>
                    <span style={{ fontWeight: 600, fontSize: 12.5, color: TOKENS.muted }}>
                      Clicking a node on the map sets:
                    </span>
                    <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                      {(
                        [
                          { id: 'target', label: 'Target' },
                          { id: 'start', label: 'Start' },
                          { id: 'landmark', label: 'My position' },
                        ] as const
                      ).map((m) => (
                        <button
                          key={m.id}
                          type="button"
                          aria-pressed={clickMode === m.id}
                          onClick={() => setClickMode(m.id)}
                          style={{
                            minHeight: 44,
                            padding: '0 12px',
                            borderRadius: 6,
                            border: `1px solid ${clickMode === m.id ? TOKENS.navy : TOKENS.border}`,
                            background: clickMode === m.id ? TOKENS.navy : TOKENS.white,
                            color: clickMode === m.id ? TOKENS.white : TOKENS.ink,
                            fontWeight: 600,
                            fontSize: 12.5,
                            cursor: 'pointer',
                          }}
                        >
                          {m.label}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Step-free & Lift closure simulation toggles */}
                <div
                  style={{
                    display: 'grid',
                    gap: 4,
                    padding: '10px 12px',
                    borderRadius: 6,
                    background: TOKENS.bg,
                    border: `1px solid ${TOKENS.border}`,
                  }}
                >
                  <label
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: 10,
                      minHeight: 44,
                      cursor: 'pointer',
                      fontWeight: 600,
                      fontSize: 14,
                    }}
                  >
                    <input
                      type="checkbox"
                      checked={stepFree}
                      onChange={(e) => handleStepFreeToggle(e.target.checked)}
                      style={{ width: 18, height: 18, accentColor: TOKENS.action }}
                    />
                    Step-free route only
                  </label>

                  <label
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: 10,
                      minHeight: 44,
                      cursor: 'pointer',
                      fontWeight: 600,
                      fontSize: 14,
                    }}
                  >
                    <input
                      type="checkbox"
                      checked={liftClosed}
                      onChange={(e) => setLiftClosed(e.target.checked)}
                      style={{ width: 18, height: 18, accentColor: TOKENS.danger }}
                    />
                    Simulate lift closure
                  </label>
                </div>

                {/* Route summary & steps */}
                {loadingRoute && (
                  <p style={{ margin: 0, fontSize: 13.5, color: TOKENS.muted }}>Computing route…</p>
                )}

                {!loadingRoute && routeData && !routeData.reachable && (
                  <div className="status error" role="alert" style={{ margin: 0 }}>
                    <strong>Route blocked:</strong>{' '}
                    {liftClosed && stepFree
                      ? 'The lift is closed and step-free mode excludes stairs/escalators.'
                      : 'No valid path exists between the selected start and target.'}
                    {routeData.helpOptions?.length > 0 && (
                      <div style={{ marginTop: 10, display: 'grid', gap: 6 }}>
                        <div style={{ fontWeight: 700, fontSize: 13 }}>Assistance &amp; Help Desk options:</div>
                        {routeData.helpOptions.map((h) => (
                          <div
                            key={h.nodeId}
                            style={{
                              display: 'flex',
                              justifyContent: 'space-between',
                              alignItems: 'center',
                              gap: 8,
                              flexWrap: 'wrap',
                            }}
                          >
                            <span style={{ fontSize: 13 }}>
                              {h.label} {h.reachable && h.totalMinutes !== null ? `(${h.totalMinutes} min)` : '(unreachable)'}
                            </span>
                            {h.reachable && (
                              <button
                                type="button"
                                className="btn-outline"
                                style={{ minHeight: 44, fontSize: 12.5 }}
                                onClick={() => setTargetNode(h.nodeId)}
                              >
                                Route to {h.label}
                              </button>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {!loadingRoute && routeData && routeData.reachable && (
                  <div style={{ display: 'grid', gap: 10 }}>
                    <div
                      style={{
                        display: 'flex',
                        flexWrap: 'wrap',
                        gap: 12,
                        padding: '10px 12px',
                        borderRadius: 6,
                        background: '#EBF3FF',
                        border: '1px solid #BBD4F7',
                        fontSize: 13.5,
                        color: TOKENS.ink,
                      }}
                    >
                      <span>
                        <strong>{routeData.totalMinutes ?? '—'} min</strong> walk
                      </span>
                      <span>
                        {routeData.totalMeters !== null ? `${routeData.totalMeters} m` : 'Distance not surveyed'}
                      </span>
                      <span>
                        Levels: <strong>{routeData.floorsTraversed.join(' → ')}</strong>
                      </span>
                    </div>

                    {routeData.floorTransitions?.length > 0 && (
                      <div style={{ fontSize: 13, color: TOKENS.muted }}>
                        Floor transitions:{' '}
                        {routeData.floorTransitions.map((ft, i) => (
                          <span key={i}>
                            {i > 0 ? ', ' : ''}
                            {ft.fromFloor} → {ft.toFloor} via {ft.via}
                          </span>
                        ))}
                      </div>
                    )}

                    <ol className="steps" aria-label="Turn-by-turn station instructions">
                      {routeData.steps.map((s) => (
                        <li key={`${s.index}-${s.nodeId}`}>
                          <span>{s.instruction}</span>{' '}
                          <small style={{ color: TOKENS.muted }}>({s.floor})</small>
                        </li>
                      ))}
                    </ol>
                  </div>
                )}
              </>
            )}
          </section>

          {/* Right Column: Floor-Aware Schematic + Platform/Coach Lookup */}
          <div className="travel-station-map" style={{ display: 'grid', gap: 16, minWidth: 0 }}>
            <StationSchematic
              stationData={stationData}
              routeData={routeData}
              activeFloor={activeFloor}
              onFloorChange={setActiveFloor}
              userLandmarkNodeId={userLandmark}
              targetNodeId={targetNode}
              stepFree={stepFree}
              liftClosed={liftClosed}
              spokenText={spokenDirections}
              onSelectNode={stationData.available ? handleNodeClick : undefined}
            />

            {stationData.available && platforms.length > 0 && (
              <section className="travel-panel" aria-labelledby="explorer-coach-title">
                <div
                  style={{
                    display: 'flex',
                    flexWrap: 'wrap',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    gap: 8,
                    marginBottom: 12,
                  }}
                >
                  <h2 id="explorer-coach-title" style={{ margin: 0 }}>
                    Platform &amp; coach lookup
                  </h2>
                  <button
                    type="button"
                    className="btn-outline"
                    style={{ minHeight: 44 }}
                    onClick={() => setReverseCoachOrder((r) => !r)}
                  >
                    {reverseCoachOrder ? 'Standard coach order' : 'Reverse coach order'}
                  </button>
                </div>

                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12, alignItems: 'flex-end', marginBottom: 14 }}>
                  <div>
                    <label
                      htmlFor="lookup-platform-select"
                      style={{ display: 'block', fontWeight: 600, fontSize: 13, marginBottom: 4 }}
                    >
                      Platform
                    </label>
                    <select
                      id="lookup-platform-select"
                      value={activeLookupPlatform?.id || ''}
                      onChange={(e) => {
                        const nextPlat = platforms.find((p) => p.id === e.target.value);
                        setLookupPlatform(e.target.value);
                        if (nextPlat?.coachOrder?.length) {
                          setLookupCoach(nextPlat.coachOrder[0]);
                        }
                      }}
                      style={{
                        minHeight: 44,
                        padding: '0 10px',
                        borderRadius: 6,
                        border: `1px solid ${TOKENS.border}`,
                        background: TOKENS.white,
                        color: TOKENS.ink,
                      }}
                    >
                      {platforms.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label
                      htmlFor="lookup-coach-select"
                      style={{ display: 'block', fontWeight: 600, fontSize: 13, marginBottom: 4 }}
                    >
                      Coach
                    </label>
                    <select
                      id="lookup-coach-select"
                      value={lookupCoach}
                      onChange={(e) => setLookupCoach(e.target.value)}
                      style={{
                        minHeight: 44,
                        padding: '0 10px',
                        borderRadius: 6,
                        border: `1px solid ${TOKENS.border}`,
                        background: TOKENS.white,
                        color: TOKENS.ink,
                      }}
                    >
                      {lookupCoaches.map((c) => (
                        <option key={c} value={c}>
                          {c}
                        </option>
                      ))}
                    </select>
                  </div>

                  <button
                    type="button"
                    className="btn"
                    style={{ minHeight: 44 }}
                    disabled={!resolvedLookupZone}
                    onClick={handleRouteToCoach}
                  >
                    <Icon name="route" size={18} />
                    Route to {lookupCoach} {resolvedLookupZone ? `(Zone ${resolvedLookupZone})` : ''}
                  </button>
                </div>

                {activeLookupPlatform && (
                  <div className="strip" aria-label="Coach to zone mapping">
                    {lookupCoaches.map((c, idx) => {
                      const z = activeLookupPlatform.zones[idx] || '?';
                      const active = c === lookupCoach;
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
                )}
              </section>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
