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
  stationData,
  routeData,
  userLandmarkNodeId,
  targetNodeId,
  bookedCoach,
  bookedSeat,
  liftClosed = false,
  onSelectNode,
}: StationMapOverlayProps & { art: { src: string; alt: string } }) {
  const station = stationData?.station;
  const rawNodes = (station?.nodes || []) as RawNode[];
  const platforms = station?.platforms || [];

  const projectSvg = useMemo(() => {
    if (rawNodes.length === 0) {
      return (_x: number, _y: number) => ({ x: 500, y: 280 });
    }
    const xs = rawNodes.map((n) => n.x);
    const ys = rawNodes.map((n) => n.y);
    const minX = Math.min(...xs);
    const maxX = Math.max(...xs);
    const minY = Math.min(...ys);
    const maxY = Math.max(...ys);
    const spanX = Math.max(120, maxX - minX);
    const spanY = Math.max(100, maxY - minY);
    return (x: number, y: number) => ({
      x: 110 + ((x - minX) / spanX) * 780,
      y: 78 + ((y - minY) / spanY) * 404,
    });
  }, [rawNodes]);

  const routeSet = useMemo(() => new Set(routeData?.nodes || []), [routeData]);
  const startId = userLandmarkNodeId || routeData?.startNode;
  const endId = targetNodeId || routeData?.targetNode;

  const routePoints = useMemo(() => {
    if (!routeData?.reachable || !Array.isArray(routeData.coordinates) || routeData.coordinates.length < 2) {
      return '';
    }
    return routeData.coordinates
      .map((pt) => {
        const p = projectSvg(pt.x, pt.y);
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
        background: '#F5F7FA',
      }}
    >
      <div
        style={{
          position: 'relative',
          width: '100%',
          aspectRatio: '16 / 9',
          minHeight: 280,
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
            objectFit: 'cover',
            display: 'block',
            userSelect: 'none',
          }}
        />
        <svg
          viewBox="0 0 1000 560"
          preserveAspectRatio="none"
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
            const pts = pNodes.map((n) => projectSvg(n.x, n.y));
            const avgX = pts.reduce((s, p) => s + p.x, 0) / pts.length;
            const avgY = pts.reduce((s, p) => s + p.y, 0) / pts.length;
            const active = pNodes.some((n) => n.id === endId || routeSet.has(n.id));
            return (
              <g key={plat.id}>
                <rect
                  x={avgX - 56}
                  y={avgY - 38}
                  width={112}
                  height={22}
                  rx={5}
                  fill={active ? '#0756C9' : '#FFFFFF'}
                  stroke={active ? '#FFFFFF' : '#10243B'}
                  strokeWidth={1.5}
                />
                <text
                  x={avgX}
                  y={avgY - 23}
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
            const pos = projectSvg(node.x, node.y);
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
                {isStart && (
                  <g>
                    <rect x={clampedX - 78} y={Math.max(10, pos.y - 54)} width={156} height={36} rx={6} fill="#0756C9" stroke="#FFFFFF" strokeWidth={1.5} />
                    <text x={clampedX} y={Math.max(25, pos.y - 39)} textAnchor="middle" fontSize="11.5" fontWeight="800" fill="#FFFFFF">
                      You are here
                    </text>
                    <text x={clampedX} y={Math.max(39, pos.y - 25)} textAnchor="middle" fontSize="10" fontWeight="600" fill="#EBF2FC">
                      {node.label.slice(0, 24)}
                    </text>
                  </g>
                )}
                {isTarget && (
                  <g>
                    <rect x={clampedX - 84} y={Math.min(510, pos.y + 16)} width={168} height={36} rx={6} fill="#10243B" stroke="#FFFFFF" strokeWidth={1.5} />
                    <text x={clampedX} y={Math.min(525, pos.y + 31)} textAnchor="middle" fontSize="11" fontWeight="800" fill="#FFFFFF">
                      {node.label.slice(0, 25)}
                    </text>
                    <text x={clampedX} y={Math.min(539, pos.y + 45)} textAnchor="middle" fontSize="10" fontWeight="600" fill="#DBEAFE">
                      {bookedCoach && bookedSeat ? `${bookedCoach} · Seat ${bookedSeat}` : 'Target destination'}
                    </text>
                  </g>
                )}
                {!isStart && !isTarget && (isLiftClosed || node.type === 'lift' || node.type === 'help' || node.type === 'security') && (
                  <g>
                    <rect x={clampedX - 58} y={pos.y + 11} width={116} height={20} rx={4} fill="#FFFFFF" stroke={isLiftClosed ? '#B42318' : '#D8E0E8'} strokeWidth={1} />
                    <text x={clampedX} y={pos.y + 24} textAnchor="middle" fontSize="10" fontWeight="700" fill={isLiftClosed ? '#B42318' : '#13233B'}>
                      {isLiftClosed ? `${node.label.slice(0, 13)} (closed)` : node.label.slice(0, 18)}
                    </text>
                  </g>
                )}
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
          <strong style={{ color: '#10243B' }}>{station?.name}</strong> · Architectural station illustration with live path overlay (not to scale)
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
  const art = station?.id ? STATION_ART_MAPS[station.id] : undefined;

  if (art) {
    return <IllustratedStationMap {...props} art={art} />;
  }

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
      platRect.bindTooltip(plat.label, { permanent: true, direction: 'top', className: 'st-map-plat-tip' });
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
        const sub = bookedCoach && bookedSeat ? `${bookedCoach} · ${bookedSeat}` : node.label;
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
