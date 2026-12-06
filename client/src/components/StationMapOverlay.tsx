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

export default function StationMapOverlay({
  stationData,
  routeData,
  userLandmarkNodeId,
  targetNodeId,
  bookedCoach,
  bookedSeat,
  liftClosed = false,
  onSelectNode,
}: StationMapOverlayProps) {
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
    return STATION_GEO_FALLBACK[station?.id || 'BSR'] || STATION_GEO_FALLBACK.BSR;
  }, [station?.geo, station?.id]);

  // Project indoor schematic (x, y) coordinates onto a ~320m x 220m footprint centered on the station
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

    // 1. Station concourse/building footprint polygon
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

    // 2. Platform blocks on the map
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

    // 3. Active walking path overlay (dashed blue route + white halo)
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

    // 4. Key nodes & callouts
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
    <div style={{ position: 'relative', borderRadius: 8, overflow: 'hidden', border: '1px solid #D8E0E8' }}>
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
          borderRadius: 4,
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
          borderRadius: 4,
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
