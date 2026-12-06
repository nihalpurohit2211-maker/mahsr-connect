import { useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import type { StationExplorerResponse, StationRouteResponse } from '../types/api';

export interface StationMapOverlayProps {
  stationData: StationExplorerResponse;
  routeData?: StationRouteResponse | null;
  userLandmarkNodeId?: string | null;
  targetNodeId?: string | null;
  bookedCoach?: string;
  bookedSeat?: string;
  liftClosed?: boolean;
  onSelectNode?: (nodeId: string) => void;
  variant?: '2d' | '3d';
}

interface RawNode {
  id: string;
  floor: string;
  x: number;
  y: number;
  label: string;
  type: string;
  accessibilityStatus: string;
  platform?: string;
  zone?: string;
}

const STATION_ART_MAPS: Record<string, { src: string; alt: string }> = {
  BSR: {
    src: '/art/stations/bsr-map.jpg',
    alt: 'Boisar High-Speed Rail Station architectural top-down wayfinding map',
  },
  SRT: {
    src: '/art/stations/srt-map.jpg',
    alt: 'Surat High-Speed Rail Station architectural top-down wayfinding map',
  },
  M: {
    src: '/art/stations/m-bkc-map.jpg',
    alt: 'Mumbai BKC High-Speed Rail Terminal architectural top-down wayfinding map',
  },
  ADI: {
    src: '/art/stations/adi-map.jpg',
    alt: 'Ahmedabad High-Speed Rail Arrival Terminal architectural top-down wayfinding map',
  },
  MMCT: {
    src: '/art/stations/mmct-map.jpg',
    alt: 'Mumbai Central Conventional Rail Terminal architectural top-down wayfinding map',
  },
};

const STATION_3D_MAPS: Record<string, { src: string; alt: string; perspective?: boolean; anchors?: Record<string, [number, number]> }> = {
  BSR: {
    src: '/art/stations/bsr-3d.jpg',
    alt: 'Boisar High-Speed Rail Station 3D isometric cutaway model',
    anchors: {
      taxi: [190, 420],
      parking: [165, 315],
      east: [325, 325],
      security: [430, 345],
      help: [395, 385],
      lift: [500, 290],
      stairs: [565, 255],
      concourse: [600, 215],
      g1: [690, 185],
      g2: [735, 235],
      p1C: [770, 140],
      p1D: [815, 125],
      p1E: [860, 110],
      p2A: [810, 240],
      p2B: [855, 220],
      p2C: [900, 200],
    },
  },
  M: {
    src: '/art/stations/m-bkc-3d.jpg',
    alt: 'Mumbai BKC High-Speed Rail Terminal 3D isometric cutaway model',
    anchors: {
      plaza: [505, 130],
      conc: [495, 235],
      esc_l1: [480, 270],
      esc_l2: [525, 330],
      lift_l1: [635, 245],
      lift_l2: [645, 345],
      p1A: [365, 405],
      p1B: [425, 425],
      p2A: [545, 455],
      p2B: [615, 430],
    },
  },
  ADI: {
    src: '/art/stations/adi-3d.jpg',
    alt: 'Ahmedabad High-Speed Rail Arrival Terminal 3D isometric cutaway model',
    anchors: {
      p1: [305, 135],
      p1A: [265, 150],
      p1B: [350, 120],
      lift: [450, 205],
      esc: [425, 255],
      concourse: [555, 285],
      exit: [640, 360],
      bus: [255, 425],
      cab: [755, 420],
    },
  },
  SRT: {
    src: '/art/stations/srt-map.jpg',
    alt: 'Surat High-Speed Rail Interchange 3D perspective architectural view',
    perspective: true,
  },
  MMCT: {
    src: '/art/stations/mmct-map.jpg',
    alt: 'Mumbai Central Conventional Rail Terminal 3D perspective architectural view',
    perspective: true,
    anchors: {
      main_entrance: [245, 290],
      suburban_entrance: [245, 110],
      taxi_stand: [140, 470],
      ticket_hall: [365, 290],
      help_desk: [355, 395],
      lift_l0: [440, 295],
      stairs_l0: [480, 195],
      lift_l1: [468, 265],
      stairs_l1: [510, 170],
      foot_overbridge: [580, 280],
      pf1_gate: [645, 130],
      pf2_gate: [645, 445],
      pf1A: [755, 85],
      pf1B: [835, 85],
      pf1C: [910, 85],
      pf2A: [755, 485],
      pf2B: [835, 485],
      pf2C: [910, 485],
    },
  },
};

const STATION_GEO_FALLBACK: Record<string, { lat: number; lng: number }> = {
  BSR: { lat: 19.8015, lng: 72.7512 },
  SRT: { lat: 21.1702, lng: 72.8311 },
  M: { lat: 19.0653, lng: 72.8644 },
  MMCT: { lat: 18.9712, lng: 72.8194 },
  ADI: { lat: 23.0225, lng: 72.5714 },
};

function escHtml(s: string): string {
  return String(s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function IllustratedStationMap({
  art,
  is3d,
  perspective,
  anchors,
  stationData,
  routeData,
  userLandmarkNodeId,
  targetNodeId,
  bookedCoach,
  bookedSeat,
  liftClosed = false,
  onSelectNode,
}: StationMapOverlayProps & {
  art: { src: string; alt: string };
  is3d?: boolean;
  perspective?: boolean;
  anchors?: Record<string, [number, number]>;
}) {
  const station = stationData?.station;
  const rawNodes = (station?.nodes || []) as RawNode[];
  const platforms = station?.platforms || [];

  const projectSvg = useMemo(() => {
    const fallbackProject = (x: number, y: number) => {
      if (rawNodes.length === 0) return { x: 500, y: 280 };
      const xs = rawNodes.map((n) => n.x);
      const ys = rawNodes.map((n) => n.y);
      const minX = Math.min(...xs);
      const maxX = Math.max(...xs);
      const minY = Math.min(...ys);
      const maxY = Math.max(...ys);
      const spanX = Math.max(120, maxX - minX);
      const spanY = Math.max(100, maxY - minY);
      return {
        x: 110 + ((x - minX) / spanX) * 780,
        y: 78 + ((y - minY) / spanY) * 404,
      };
    };
    return (x: number, y: number, nodeId?: string) => {
      if (nodeId && anchors && anchors[nodeId]) {
        return { x: anchors[nodeId][0], y: anchors[nodeId][1] };
      }
      return fallbackProject(x, y);
    };
  }, [rawNodes, anchors]);

  const routeSet = useMemo(() => new Set(routeData?.nodes || []), [routeData]);
  const startId = userLandmarkNodeId || routeData?.startNode;
  const endId = targetNodeId || routeData?.targetNode;

  const routePoints = useMemo(() => {
    if (!routeData?.reachable || !Array.isArray(routeData.coordinates) || routeData.coordinates.length < 2) {
      return '';
    }
    return routeData.coordinates
      .map((pt) => {
        const p = projectSvg(pt.x, pt.y, pt.id);
        return `${p.x.toFixed(1)},${p.y.toFixed(1)}`;
      })
      .join(' ');
  }, [routeData, projectSvg]);

  return (
    <div
      className="station-map-overlay-canvas"
      style={{
        position: 'relative',
        borderRadius: 10,
        overflow: 'hidden',
        border: '1px solid #D8E0E8',
        background: is3d ? '#E9EEF5' : '#F5F7FA',
      }}
    >
      <div
        style={{
          position: 'relative',
          width: '100%',
          aspectRatio: '1000 / 560',
          overflow: 'hidden',
        }}
      >
        <img
          src={art.src}
          alt={art.alt}
          style={{
            position: 'absolute',
            inset: 0,
            width: '100%',
            height: '100%',
            objectFit: 'contain',
            display: 'block',
            userSelect: 'none',
          }}
        />
        <svg
          viewBox="0 0 1000 560"
          preserveAspectRatio="xMidYMid meet"
          style={{
            position: 'absolute',
            inset: 0,
            width: '100%',
            height: '100%',
            display: 'block',
          }}
          role="img"
          aria-label={`${station?.name || 'Station'} interactive path overlay`}
        >
          {/* Platform highlight chips */}
          {platforms.map((plat) => {
            const pNodes = rawNodes.filter((n) => n.type === 'platform' && n.platform === plat.id);
            if (pNodes.length === 0) return null;
            const pts = pNodes.map((n) => projectSvg(n.x, n.y, n.id));
            const avgX = pts.reduce((s, p) => s + p.x, 0) / pts.length;
            const avgY = pts.reduce((s, p) => s + p.y, 0) / pts.length;
            const active = pNodes.some((n) => n.id === endId || routeSet.has(n.id));
            const hasStartOrTarget = pNodes.some((n) => n.id === endId || n.id === startId);
            const chipW = Math.max(114, Math.min(220, plat.label.length * 7.2 + 24));
            const chipX = Math.max(8, Math.min(1000 - chipW - 8, avgX - chipW / 2));
            const chipY = Math.max(8, Math.min(530, hasStartOrTarget ? avgY - 46 : avgY - 38));
            return (
              <g key={plat.id}>
                <rect
                  x={chipX}
                  y={chipY}
                  width={chipW}
                  height={22}
                  rx={5}
                  fill={active ? '#0756C9' : '#FFFFFF'}
                  stroke={active ? '#FFFFFF' : '#10243B'}
                  strokeWidth={1.5}
                />
                <text
                  x={chipX + chipW / 2}
                  y={chipY + 15}
                  textAnchor="middle"
                  fontSize="11.5"
                  fontWeight="800"
                  fill={active ? '#FFFFFF' : '#10243B'}
                >
                  {plat.label}
                </text>
              </g>
            );
          })}

          {/* Dashed route path overlay */}
          {routePoints && (
            <>
              <polyline
                points={routePoints}
                fill="none"
                stroke="#FFFFFF"
                strokeWidth={10}
                strokeLinecap="round"
                strokeLinejoin="round"
                opacity={0.92}
              />
              <polyline
                points={routePoints}
                fill="none"
                stroke="#0756C9"
                strokeWidth={5.5}
                strokeDasharray="12 8"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </>
          )}

          {/* Interactive nodes & callouts */}
          {rawNodes.map((node) => {
            const pos = projectSvg(node.x, node.y, node.id);
            const isStart = node.id === startId;
            const isTarget = node.id === endId;
            const isOnRoute = routeSet.has(node.id);
            const isLiftClosed = liftClosed && node.type === 'lift';

            if (!isStart && !isTarget && !isOnRoute && !isLiftClosed && node.type !== 'lift' && node.type !== 'help' && node.type !== 'security') {
              return null;
            }

            const dotFill = isStart
              ? '#16764B'
              : isTarget
              ? '#A85D12'
              : isLiftClosed
              ? '#B42318'
              : isOnRoute
              ? '#0756C9'
              : '#10243B';

            const clampedX = Math.max(92, Math.min(908, pos.x));

            return (
              <g
                key={node.id}
                style={{ cursor: onSelectNode ? 'pointer' : 'default' }}
                onClick={onSelectNode ? () => onSelectNode(node.id) : undefined}
              >
                <circle
                  cx={pos.x}
                  cy={pos.y}
                  r={isStart || isTarget ? 10 : 7}
                  fill={dotFill}
                  stroke="#FFFFFF"
                  strokeWidth={3}
                />
                {isStart && (() => {
                  const boxY = pos.y < 60 ? Math.min(510, pos.y + 16) : Math.max(10, pos.y - 54);
                  const startLabel = node.label.length > 22 ? `${node.label.slice(0, 21)}…` : node.label;
                  return (
                    <g>
                      <rect x={clampedX - 78} y={boxY} width={156} height={36} rx={6} fill="#0756C9" stroke="#FFFFFF" strokeWidth={1.5} />
                      <text x={clampedX} y={boxY + 15} textAnchor="middle" fontSize="11.5" fontWeight="800" fill="#FFFFFF">
                        You are here
                      </text>
                      <text x={clampedX} y={boxY + 29} textAnchor="middle" fontSize="10" fontWeight="600" fill="#EBF2FC">
                        {startLabel}
                      </text>
                    </g>
                  );
                })()}
                {isTarget && (() => {
                  const targetTitle = node.label.length > 28 ? `${node.label.slice(0, 27)}…` : node.label;
                  const targetSub = bookedCoach && bookedSeat ? `${bookedCoach} · Seat ${bookedSeat}` : 'Target destination';
                  const boxW = Math.max(168, targetTitle.length * 6.4 + 28);
                  const boxX = Math.max(8, Math.min(1000 - boxW - 8, clampedX - boxW / 2));
                  const boxY = pos.y > 475 ? Math.max(10, pos.y - 52) : Math.min(510, pos.y + 16);
                  return (
                    <g>
                      <rect x={boxX} y={boxY} width={boxW} height={36} rx={6} fill="#10243B" stroke="#FFFFFF" strokeWidth={1.5} />
                      <text x={boxX + boxW / 2} y={boxY + 15} textAnchor="middle" fontSize="11" fontWeight="800" fill="#FFFFFF">
                        {targetTitle}
                      </text>
                      <text x={boxX + boxW / 2} y={boxY + 29} textAnchor="middle" fontSize="10" fontWeight="600" fill="#DBEAFE">
                        {targetSub}
                      </text>
                    </g>
                  );
                })()}
                {!isStart && !isTarget && (isLiftClosed || node.type === 'lift' || node.type === 'help' || node.type === 'security') && (() => {
                  const badgeText = isLiftClosed ? `${node.label} (closed)` : node.label;
                  const badgeW = Math.max(114, Math.min(230, badgeText.length * 6.1 + 22));
                  const badgeX = Math.max(8, Math.min(1000 - badgeW - 8, clampedX - badgeW / 2));
                  const badgeY = Math.min(532, pos.y + 11);
                  return (
                    <g>
                      <rect x={badgeX} y={badgeY} width={badgeW} height={20} rx={4} fill="#FFFFFF" stroke={isLiftClosed ? '#B42318' : '#D8E0E8'} strokeWidth={1} />
                      <text x={badgeX + badgeW / 2} y={badgeY + 13} textAnchor="middle" fontSize="10" fontWeight="700" fill={isLiftClosed ? '#B42318' : '#13233B'}>
                        {badgeText}
                      </text>
                    </g>
                  );
                })()}
              </g>
            );
          })}
        </svg>
      </div>
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: 8,
          padding: '8px 12px',
          background: '#FFFFFF',
          borderTop: '1px solid #D8E0E8',
          fontSize: 12,
          color: '#53657B',
        }}
      >
        <span>
          <strong style={{ color: '#10243B' }}>{station?.name}</strong> ·{' '}
          {is3d ? '3D isometric cutaway model with live directional overlay (not to scale)' : 'Architectural 2D station plan with live path overlay (not to scale)'}
        </span>
        {routeData?.reachable && routeData.totalMinutes != null && (
          <strong style={{ color: '#0756C9' }}>
            {routeData.totalMinutes} min route · {routeData.totalMeters ?? '—'} m
          </strong>
        )}
      </div>
    </div>
  );
}

export default function StationMapOverlay(props: StationMapOverlayProps) {
  const {
    stationData,
    routeData,
    userLandmarkNodeId,
    targetNodeId,
    bookedCoach,
    bookedSeat,
    liftClosed = false,
    onSelectNode,
  } = props;
  const station = stationData?.station;
  const variant = props.variant || '3d';
  const art3d = station?.id ? STATION_3D_MAPS[station.id] : undefined;
  const art2d = station?.id ? STATION_ART_MAPS[station.id] : undefined;

  if (variant === '3d' && art3d) {
    return (
      <IllustratedStationMap
        {...props}
        art={art3d}
        is3d={true}
        perspective={art3d.perspective}
        anchors={art3d.anchors}
      />
    );
  }

  if (art2d) {
    return <IllustratedStationMap {...props} art={art2d} />;
  }

  return <LeafletStationMap {...props} />;
}

function LeafletStationMap(props: StationMapOverlayProps) {
  const {
    stationData,
    routeData,
    userLandmarkNodeId,
    targetNodeId,
    bookedCoach,
    bookedSeat,
    liftClosed = false,
    onSelectNode,
  } = props;
  const station = stationData?.station;
  const rawNodes = (station?.nodes || []) as RawNode[];
  const platforms = station?.platforms || [];

  const mapEl = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layerRef = useRef<L.LayerGroup | null>(null);
  const [tileError, setTileError] = useState(false);

  const center = useMemo(() => {
    const geo = station?.geo as any;
    if (geo && typeof geo.lat === 'number' && typeof (geo.lng ?? geo.lon) === 'number') {
      return { lat: geo.lat, lng: geo.lng ?? geo.lon };
    }
    return STATION_GEO_FALLBACK[station?.id || 'MMCT'] || STATION_GEO_FALLBACK.MMCT;
  }, [station?.geo, station?.id]);

  const projectPoint = useMemo(() => {
    if (rawNodes.length === 0) {
      return (_x: number, _y: number): [number, number] => [center.lat, center.lng];
    }
    const xs = rawNodes.map((n) => n.x);
    const ys = rawNodes.map((n) => n.y);
    const minX = Math.min(...xs);
    const maxX = Math.max(...xs);
    const minY = Math.min(...ys);
    const maxY = Math.max(...ys);
    const cx = (minX + maxX) / 2;
    const cy = (minY + maxY) / 2;
    const spanX = Math.max(120, maxX - minX);
    const spanY = Math.max(100, maxY - minY);
    const scaleLng = 0.0032 / spanX;
    const scaleLat = 0.0020 / spanY;
    return (x: number, y: number): [number, number] => [
      center.lat + (cy - y) * scaleLat,
      center.lng + (x - cx) * scaleLng,
    ];
  }, [rawNodes, center]);

  useEffect(() => {
    if (!mapEl.current || mapRef.current) return;
    const map = L.map(mapEl.current, {
      center: [center.lat, center.lng],
      zoom: 16,
      zoomControl: true,
      scrollWheelZoom: false,
      attributionControl: true,
    });
    const layer = L.layerGroup().addTo(map);
    mapRef.current = map;
    layerRef.current = layer;

    let errCount = 0;
    const tiles = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap</a>',
    });
    tiles.on('tileerror', () => {
      errCount += 1;
      if (errCount >= 3) setTileError(true);
    });
    tiles.on('load', () => setTileError(false));
    tiles.addTo(map);

    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(() => map.invalidateSize({ animate: false })) : null;
    ro?.observe(mapEl.current);

    return () => {
      ro?.disconnect();
      map.remove();
      mapRef.current = null;
      layerRef.current = null;
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    const layer = layerRef.current;
    if (!map || !layer || !station) return;

    layer.clearLayers();

    const [swLat, swLng] = projectPoint(
      Math.min(...rawNodes.map((n) => n.x), 0) - 45,
      Math.max(...rawNodes.map((n) => n.y), 200) + 35
    );
    const [neLat, neLng] = projectPoint(
      Math.max(...rawNodes.map((n) => n.x), 400) + 45,
      Math.min(...rawNodes.map((n) => n.y), 0) - 35
    );
    L.rectangle(
      [
        [swLat, swLng],
        [neLat, neLng],
      ],
      {
        color: '#10243B',
        weight: 1.5,
        dashArray: '5 4',
        fillColor: '#FFFFFF',
        fillOpacity: 0.72,
      }
    ).addTo(layer);

    for (const plat of platforms) {
      const pNodes = rawNodes.filter((n) => n.type === 'platform' && n.platform === plat.id);
      if (pNodes.length === 0) continue;
      const xs = pNodes.map((n) => n.x);
      const ys = pNodes.map((n) => n.y);
      const avgY = ys.reduce((a, b) => a + b, 0) / ys.length;
      const isTargetPlat = pNodes.some((n) => n.id === targetNodeId || routeData?.nodes?.includes(n.id));
      const [pSwLat, pSwLng] = projectPoint(Math.min(...xs) - 32, avgY + 18);
      const [pNeLat, pNeLng] = projectPoint(Math.max(...xs) + 32, avgY - 18);
      const platRect = L.rectangle(
        [
          [pSwLat, pSwLng],
          [pNeLat, pNeLng],
        ],
        {
          color: isTargetPlat ? '#0756C9' : '#53657B',
          weight: isTargetPlat ? 2.5 : 1.5,
          fillColor: isTargetPlat ? '#DBEAFE' : '#E2E8F0',
          fillOpacity: 0.88,
        }
      ).addTo(layer);
      platRect.bindTooltip(plat.label, {
        permanent: !isTargetPlat,
        direction: 'bottom',
        className: 'st-map-plat-tip',
      });
    }

    if (routeData?.reachable && Array.isArray(routeData.coordinates) && routeData.coordinates.length >= 2) {
      const latLngs = routeData.coordinates.map((pt) => projectPoint(pt.x, pt.y));
      L.polyline(latLngs, { color: '#FFFFFF', weight: 8, opacity: 0.9, lineCap: 'round', lineJoin: 'round' }).addTo(layer);
      L.polyline(latLngs, {
        color: '#0756C9',
        weight: 4.5,
        opacity: 1,
        dashArray: '9 7',
        lineCap: 'round',
        lineJoin: 'round',
      }).addTo(layer);
    }

    const routeSet = new Set(routeData?.nodes || []);
    const startId = userLandmarkNodeId || routeData?.startNode;
    const endId = targetNodeId || routeData?.targetNode;

    for (const node of rawNodes) {
      const [lat, lng] = projectPoint(node.x, node.y);
      const isStart = node.id === startId;
      const isTarget = node.id === endId;
      const isOnRoute = routeSet.has(node.id);
      const isLiftClosed = liftClosed && node.type === 'lift';

      if (isStart) {
        const marker = L.marker([lat, lng], {
          icon: L.divIcon({
            className: 'st-map-callout-wrap',
            html: `<div class="st-map-callout st-map-callout--start"><strong>You are here</strong><span>${escHtml(node.label)}</span></div>`,
            iconSize: [140, 40],
            iconAnchor: [70, 42],
          }),
        }).addTo(layer);
        if (onSelectNode) marker.on('click', () => onSelectNode(node.id));
        L.circleMarker([lat, lng], { radius: 7, color: '#FFFFFF', weight: 2.5, fillColor: '#16764B', fillOpacity: 1 }).addTo(layer);
        continue;
      }

      if (isTarget) {
        const sub = bookedCoach && bookedSeat ? `${bookedCoach} · Seat ${bookedSeat}` : 'Target destination';
        const marker = L.marker([lat, lng], {
          icon: L.divIcon({
            className: 'st-map-callout-wrap',
            html: `<div class="st-map-callout st-map-callout--target"><strong>${escHtml(node.label)}</strong><span>${escHtml(sub)}</span></div>`,
            iconSize: [156, 40],
            iconAnchor: [78, 42],
          }),
        }).addTo(layer);
        if (onSelectNode) marker.on('click', () => onSelectNode(node.id));
        L.circleMarker([lat, lng], { radius: 8, color: '#FFFFFF', weight: 2.5, fillColor: '#A85D12', fillOpacity: 1 }).addTo(layer);
        continue;
      }

      if (isLiftClosed || node.type === 'lift' || node.type === 'stairs' || node.type === 'help' || node.type === 'security' || isOnRoute) {
        const fill = isLiftClosed ? '#B42318' : isOnRoute ? '#0756C9' : '#10243B';
        const dot = L.circleMarker([lat, lng], {
          radius: isOnRoute ? 5.5 : 4.5,
          color: '#FFFFFF',
          weight: 2,
          fillColor: fill,
          fillOpacity: 0.95,
        }).addTo(layer);
        dot.bindTooltip(isLiftClosed ? `${node.label} (closed)` : node.label, { direction: 'bottom' });
        if (onSelectNode) dot.on('click', () => onSelectNode(node.id));
      }
    }

    map.setView([center.lat, center.lng], 16, { animate: false });
  }, [station, rawNodes, platforms, routeData, userLandmarkNodeId, targetNodeId, bookedCoach, bookedSeat, liftClosed, center, projectPoint, onSelectNode]);

  return (
    <div style={{ position: 'relative', borderRadius: 10, overflow: 'hidden', border: '1px solid #D8E0E8' }}>
      <div
        ref={mapEl}
        style={{ width: '100%', height: 340, background: '#E9EEF5' }}
        role="application"
        aria-label={`${station?.name || 'Station'} street map with indoor path overlay`}
      />
      <div
        style={{
          position: 'absolute',
          top: 10,
          left: 52,
          zIndex: 500,
          background: '#FFFFFF',
          border: '1px solid #D8E0E8',
          borderRadius: 6,
          padding: '4px 10px',
          fontSize: 11.5,
          fontWeight: 700,
          color: '#10243B',
          pointerEvents: 'none',
        }}
      >
        {tileError ? 'Map tiles offline — switch to Floor Schematic' : `${station?.name} · Map + Path Overlay`}
      </div>
      <button
        type="button"
        onClick={() => mapRef.current?.setView([center.lat, center.lng], 16, { animate: false })}
        style={{
          position: 'absolute',
          top: 10,
          right: 10,
          zIndex: 500,
          minHeight: 32,
          padding: '4px 10px',
          borderRadius: 6,
          border: '1px solid #D8E0E8',
          background: '#FFFFFF',
          color: '#13233B',
          fontSize: 12,
          fontWeight: 650,
          cursor: 'pointer',
        }}
      >
        Center station
      </button>
    </div>
  );
}
