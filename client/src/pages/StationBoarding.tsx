import { useState, useEffect } from 'react';
import { useApp } from '../context/AppContext';
import { api } from '../services/api';

function dijkstra(nodes: any, edges: any[], start: string, goal: string, stepFree: boolean) {
  const adj: Record<string, any[]> = {};
  for (const n of Object.keys(nodes)) adj[n] = [];
  for (const e of edges) {
    const [f, t, min, sf] = e;
    if (stepFree && !sf) continue;
    adj[f].push({ to: t, min });
    adj[t].push({ to: f, min });
  }
  const dist: Record<string, number> = {}; const prev: Record<string, string> = {};
  for (const n of Object.keys(adj)) dist[n] = Infinity;
  dist[start] = 0;
  const pq: { n: string; d: number }[] = [{ n: start, d: 0 }];
  while (pq.length) {
    pq.sort((a, b) => a.d - b.d);
    const cur = pq.shift()!;
    if (cur.d > dist[cur.n]) continue;
    if (cur.n === goal) break;
    for (const nb of adj[cur.n]) {
      const nd = cur.d + nb.min;
      if (nd < dist[nb.to]) { dist[nb.to] = nd; prev[nb.to] = cur.n; pq.push({ n: nb.to, d: nd }); }
    }
  }
  if (dist[goal] === Infinity) return { dist: Infinity, path: [] as string[] };
  const path: string[] = []; let cur = goal;
  while (cur !== start) { path.push(cur); cur = prev[cur]; if (!cur) return { dist: Infinity, path: [] }; }
  path.push(start); path.reverse();
  return { dist: dist[goal], path };
}

export default function StationBoarding({ id, navigate }: { id: string; navigate: (to: string) => void }) {
  const { scenario } = useApp();
  const [trip, setTrip] = useState<any>(null);
  const [busy, setBusy] = useState(true);
  const [platform, setPlatform] = useState<number | null>(null);
  const [stepFree, setStepFree] = useState(false);
  const [revised, setRevised] = useState(false);
  const [message, setMessage] = useState('');

  useEffect(() => {
    api.trip(id).then((t: any) => { setTrip(t); setPlatform(t.platform ?? scenario?.initialPlatform); }).catch(() => {}).finally(() => setBusy(false));
  }, [id]);

  const leg = trip?.legs?.[0];
  const zoneFor = (coach: string, plt?: number) => {
    const p = plt ?? platform;
    if (!p || !scenario) return '?';
    const order = scenario.platformZoneOrder[String(p)];
    const idx = scenario.formation.indexOf(coach);
    return order && idx >= 0 ? order[idx] : '?';
  };
  const zone = zoneFor(leg?.coach || 'C2');

  const onPlatformChange = () => {
    const np = platform === 1 ? 2 : 1;
    const newZone = zoneFor(leg?.coach || 'C2', np);
    setPlatform(np);
    setRevised(true);
    setMessage(`Platform changed to ${np}. Coach ${leg?.coach} is now in Zone ${newZone}. Your seat is still ${leg?.coach}/${leg?.seat}.`);
    api.demoEvent({ tripId: id, type: 'platform_change', current: String(np), previous: String(platform), serviceTime: '08:10' });
  };

  const onBoard = async () => {
    try { await api.demoEvent({ tripId: id, type: 'board', serviceTime: '08:05' }); } catch (_) {}
    navigate('/onboard/' + id);
  };

  if (busy || !trip || !scenario) return <div style={{ padding: 60, textAlign: 'center', color: '#495E65' }}>Loading station…</div>;

  const nodes = scenario.stationMap.nodes;
  const edges = scenario.stationMap.edges;
  const start = 'east';
  const target = 'p' + platform + zone;
  const { dist, path } = dijkstra(nodes, edges, start, target, stepFree);
  const accessible = dist !== Infinity;

  return (
    <div className="card">
      <div className="section" style={{ padding: '16px 22px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div>
            <h2 style={{ fontSize: 20 }}>Station &amp; boarding</h2>
            <p style={{ fontSize: 13, color: '#495E65', marginTop: 4 }}>{trip.date} · Platform {platform} · Gate {platform} · Coach {leg?.coach} · Seat {leg?.seat}</p>
          </div>
          <div style={{ textAlign: 'right' }}>
            <div style={{ fontSize: 13, color: '#495E65' }}>Boarding closes {scenario.boardingCloses}</div>
            <div style={{ fontWeight: 700, color: '#006B68' }}>{accessible ? Math.round(dist) + ' min to zone' : 'Route blocked'}</div>
          </div>
        </div>
      </div>
      <div className="card-body" style={{ display: 'grid', gridTemplateColumns: '1fr 340px', gap: 16 }}>
        <div className="map-wrap">
          <svg className="station-svg" viewBox="0 0 720 300" role="img" aria-label="Station plan">
            <rect width="720" height="300" fill="#F3F5ED" />
            {edges.map((e: any, i: number) => {
              const [f, t, min, sf] = e;
              const onPath = stepFree ? path.includes(f) && path.includes(t) : true;
              if (stepFree && !sf) return null;
              const p1 = nodes[f], p2 = nodes[t];
              return <line key={i} x1={p1[0]} y1={p1[1]} x2={p2[0]} y2={p2[1]} stroke={onPath ? '#006B68' : '#DDE5DC'} strokeWidth={onPath ? 4 : 2} strokeLinecap="round" />;
            })}
            {Object.entries(nodes).map(([n, [x, y]]: any) => {
              const isStart = n === start;
              const isTarget = n === target;
              const isPath = path.includes(n);
              const kind = n.startsWith('p') ? 'platform' : n === 'security' ? 'security' : n === 'lift' ? 'lift' : n === 'stairs' ? 'stairs' : n === 'concourse' ? 'concourse' : n === 'east' ? 'entrance' : 'other';
              let fill = '#E5E9DF'; let stroke = '#889895'; let r = 7;
              if (kind === 'platform') { fill = (n === target ? '#F7B53B' : '#334D53'); stroke = '#8E631D'; r = 9; }
              else if (kind === 'entrance') { fill = '#2161A5'; stroke = '#fff'; r = 9; }
              else if (kind === 'security') { fill = '#334D53'; stroke = '#556C73'; r = 8; }
              else if (kind === 'lift') { fill = stepFree ? '#006B68' : '#889895'; stroke = '#fff'; r = 8; }
              else if (kind === 'stairs') { fill = stepFree ? '#E3E8E4' : '#889895'; stroke = '#556C73'; r = 8; }
              else if (isPath && !kind.startsWith('p')) { fill = '#E2F0EE'; stroke = '#006B68'; }
              return <g key={n}>
                <circle cx={x} cy={y} r={r} fill={fill} stroke={stroke} strokeWidth={2} />
                <text x={x} y={y + (kind === 'platform' ? -13 : 16)} textAnchor="middle" fontSize={11} fill={kind === 'platform' ? '#fff' : '#132744'} fontWeight={kind === 'platform' ? 700 : 400}>
                  {kind === 'platform' ? n.replace('p', 'P') : n}
                </text>
              </g>;
            })}
            <text x={nodes[target][0]} y={nodes[target][1] - 24} textAnchor="middle" fontSize={13} fill="#8E631D" fontWeight={700}>Zone {zone}</text>
          </svg>
          <div style={{ fontSize: 11, color: '#495E65', marginTop: 6 }}>
            Coach position: {scenario.formation.map((c: string, i: number) => c + '→Z' + (scenario.platformZoneOrder[String(platform)][i] || '?')).join('  ')}
          </div>
        </div>
        <div>
          <div style={{ display: 'flex', gap: 10, marginBottom: 12 }}>
            <label style={{ display: 'flex', alignItems: 'center', gap: 6, cursor: 'pointer', fontSize: 13 }}>
              <input type="checkbox" checked={stepFree} onChange={(e: any) => setStepFree(e.target.checked)} /> Step-free route (lift, no stairs)
            </label>
            {platform === 1 && <button className="btn" style={{ minHeight: 36, padding: '4px 12px', fontSize: 12 }} onClick={onPlatformChange}>Simulate platform change</button>}
            {platform === 2 && <button className="btn-outline" style={{ minHeight: 36, padding: '4px 12px', fontSize: 12 }} onClick={onPlatformChange}>Restore Platform 1</button>}
          </div>
          <div className="breakdown" style={{ marginBottom: 10 }}>
            <div style={{ fontWeight: 700, marginBottom: 6 }}>Your route</div>
            <ol style={{ color: '#495E65', fontSize: 13, marginLeft: 18, lineHeight: 1.8 }}>
              {path.map((p: string, i: number) => <li key={i}>{nodes[p] ? p.toUpperCase() : p}</li>)}
              {!accessible && <li style={{ color: '#8a1f1f' }}>Accessible route unavailable — ask at the assistance point.</li>}
            </ol>
          </div>
          <div className="breakdown">
            <div style={{ fontWeight: 700, marginBottom: 6 }}>Boarding</div>
            <div style={{ color: '#495E65', fontSize: 13, marginBottom: 8 }}>{message || `Coach ${leg?.coach} is in Zone ${zone} on Platform ${platform}. Seat ${leg?.seat} is unchanged.`}</div>
            <button className="btn" disabled={!accessible} style={{ width: '100%' }} onClick={onBoard}>
              I’m on board → Journey Mode
            </button>
            <p style={{ fontSize: 11, color: '#495E65', marginTop: 6 }}>Simulated boarding. Physical location alone never confirms boarding.</p>
          </div>
        </div>
      </div>
    </div>
  );
}
