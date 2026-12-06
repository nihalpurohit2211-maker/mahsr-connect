import { useEffect, useMemo, useRef, useState } from 'react';
import { useApp } from '../context/AppContext';
import Icon from './Icon';
import StationMapOverlay from './StationMapOverlay';
import type { StationExplorerResponse, StationRouteResponse } from '../types/api';

export type FacilityFilter = 'all' | 'entrance' | 'vertical' | 'platform' | 'help' | 'poi';

export interface StationSchematicProps {
  stationData: StationExplorerResponse;
  routeData?: StationRouteResponse | null;
  activeFloor?: string;
  onFloorChange?: (floorId: string) => void;
  userLandmarkNodeId?: string | null;
  targetNodeId?: string | null;
  bookedCoach?: string;
  bookedSeat?: string;
  stepFree?: boolean;
  liftClosed?: boolean;
  spokenText?: string;
  onSelectNode?: (nodeId: string) => void;
  className?: string;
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

interface ViewBoxRect {
  minX: number;
  minY: number;
  width: number;
  height: number;
}

interface ArchZone {
  id: string;
  label: string;
  kind: 'forecourt' | 'concourse' | 'support';
  x: number;
  y: number;
  width: number;
  height: number;
}

function buildArchitecturalZones(nodes: RawNode[]): ArchZone[] {
  const zones: ArchZone[] = [];

  const clusterByDistance = (items: RawNode[], maxDist: number): RawNode[][] => {
    const visited = new Set<string>();
    const groups: RawNode[][] = [];
    for (const item of items) {
      if (visited.has(item.id)) continue;
      const queue = [item];
      const group: RawNode[] = [];
      visited.add(item.id);
      while (queue.length > 0) {
        const cur = queue.shift()!;
        group.push(cur);
        for (const other of items) {
          if (visited.has(other.id)) continue;
          const dist = Math.hypot(cur.x - other.x, cur.y - other.y);
          if (dist <= maxDist) {
            visited.add(other.id);
            queue.push(other);
          }
        }
      }
      groups.push(group);
    }
    return groups;
  };

  const makeBox = (
    id: string,
    label: string,
    kind: ArchZone['kind'],
    group: RawNode[],
    padX: number,
    padTop: number,
    padBottom: number
  ): ArchZone => {
    const minX = Math.min(...group.map((n) => n.x)) - padX;
    const maxX = Math.max(...group.map((n) => n.x)) + padX;
    const minY = Math.min(...group.map((n) => n.y)) - padTop;
    const maxY = Math.max(...group.map((n) => n.y)) + padBottom;
    return {
      id,
      label,
      kind,
      x: minX,
      y: minY,
      width: maxX - minX,
      height: maxY - minY,
    };
  };

  const forecourtNodes = nodes.filter((n) => n.type === 'entrance' || n.type === 'exit');
  clusterByDistance(forecourtNodes, 140).forEach((group, idx) => {
    const hasEntrance = group.some((n) => n.type === 'entrance');
    zones.push(
      makeBox(
        `zone-forecourt-${idx}`,
        hasEntrance ? 'FORECOURT' : 'CITY EXIT',
        'forecourt',
        group,
        38,
        30,
        34
      )
    );
  });

  const concourseNodes = nodes.filter((n) => n.type === 'concourse');
  clusterByDistance(concourseNodes, 150).forEach((group, idx) => {
    const rawLabel = group[0]?.label.toLowerCase() || '';
    const zoneLabel = rawLabel.includes('overbridge')
      ? 'FOOT OVERBRIDGE'
      : rawLabel.includes('cross')
      ? 'CROSS-PASSAGE'
      : rawLabel.includes('ticket')
      ? 'TICKET HALL'
      : 'CONCOURSE HALL';
    zones.push(makeBox(`zone-concourse-${idx}`, zoneLabel, 'concourse', group, 46, 30, 34));
  });

  const supportNodes = nodes.filter((n) => n.type === 'security' || n.type === 'help');
  clusterByDistance(supportNodes, 110).forEach((group, idx) => {
    const hasSecurity = group.some((n) => n.type === 'security');
    zones.push(
      makeBox(
        `zone-support-${idx}`,
        hasSecurity ? 'SECURITY & HELP' : 'ASSISTANCE',
        'support',
        group,
        36,
        28,
        34
      )
    );
  });

  return zones;
}

const TOKENS = {
  navy: '#10243B',
  action: '#0756C9',
  actionHover: '#0845A2',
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

function parseViewBox(vb?: string): ViewBoxRect {
  const base = (() => {
    if (!vb) return { minX: 0, minY: 0, width: 760, height: 320 };
    const parts = vb.trim().split(/\s+/).map(Number);
    if (parts.length !== 4 || parts.some((n) => !Number.isFinite(n))) {
      return { minX: 0, minY: 0, width: 760, height: 320 };
    }
    return { minX: parts[0], minY: parts[1], width: parts[2], height: parts[3] };
  })();
  return {
    minX: base.minX - 65,
    minY: base.minY - 35,
    width: base.width + 130,
    height: base.height + 70,
  };
}

function matchesFilter(node: RawNode, filter: FacilityFilter): boolean {
  if (filter === 'all') return true;
  if (filter === 'entrance') return node.type === 'entrance' || node.type === 'exit';
  if (filter === 'vertical') return node.type === 'lift' || node.type === 'stairs' || node.type === 'escalator';
  if (filter === 'platform') return node.type === 'platform' || node.type === 'gate';
  if (filter === 'help') return node.type === 'help' || node.type === 'security';
  if (filter === 'poi') return node.type === 'poi' || node.type === 'concourse';
  return true;
}

function accessibilityLabel(status: string): { text: string; bg: string; fg: string; border: string } {
  if (status === 'verified') {
    return { text: 'Step-free verified', bg: TOKENS.positiveBg, fg: TOKENS.positive, border: '#B7DFC8' };
  }
  if (status === 'unavailable') {
    return { text: 'Unavailable', bg: TOKENS.dangerBg, fg: TOKENS.danger, border: '#F5C2BE' };
  }
  return { text: 'Access unknown', bg: TOKENS.warningBg, fg: TOKENS.warning, border: '#F3D2A2' };
}

export default function StationSchematic({
  stationData,
  routeData,
  activeFloor: controlledFloor,
  onFloorChange,
  userLandmarkNodeId,
  targetNodeId,
  bookedCoach,
  bookedSeat,
  stepFree = true,
  liftClosed = false,
  spokenText,
  onSelectNode,
  className,
}: StationSchematicProps) {
  const { speak, stopSpeaking, speaking, ttsSupported, a11y } = useApp();
  const station = stationData?.station;
  const floors = station?.floors || [];
  const rawNodes = (station?.nodes || []) as RawNode[];
  const rawEdges = station?.edges || [];
  const platforms = station?.platforms || [];

  const [internalFloor, setInternalFloor] = useState<string>(() => floors[0]?.id || '');
  const [viewMode, setViewMode] = useState<'3d' | 'overlay' | 'schematic'>('3d');
  const [filter, setFilter] = useState<FacilityFilter>('all');
  const [zoom, setZoom] = useState<number>(1);
  const [pan, setPan] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [showNodeList, setShowNodeList] = useState<boolean>(false);
  const svgRef = useRef<SVGSVGElement | null>(null);
  const dragRef = useRef<{ active: boolean; startX: number; startY: number; origX: number; origY: number }>({
    active: false,
    startX: 0,
    startY: 0,
    origX: 0,
    origY: 0,
  });

  const activeFloor = controlledFloor && floors.some((f) => f.id === controlledFloor)
    ? controlledFloor
    : floors.some((f) => f.id === internalFloor)
    ? internalFloor
    : floors[0]?.id || '';

  useEffect(() => {
    setZoom(1);
    setPan({ x: 0, y: 0 });
  }, [station?.id, activeFloor]);

  const setFloor = (floorId: string) => {
    setInternalFloor(floorId);
    onFloorChange?.(floorId);
  };

  const nodeById = useMemo(() => new Map(rawNodes.map((n) => [n.id, n])), [rawNodes]);

  const currentFloorObj = floors.find((f) => f.id === activeFloor) || floors[0];
  const floorNodes = useMemo(
    () => rawNodes.filter((n) => n.floor === activeFloor),
    [rawNodes, activeFloor]
  );

  const baseBox = useMemo(() => {
    const parsed = parseViewBox(currentFloorObj?.viewBox);
    if (floorNodes.length === 0) return parsed;
    let minX = parsed.minX;
    let minY = parsed.minY;
    let maxX = parsed.minX + parsed.width;
    let maxY = parsed.minY + parsed.height;
    for (const n of floorNodes) {
      minX = Math.min(minX, n.x - 75);
      maxX = Math.max(maxX, n.x + 75);
      minY = Math.min(minY, n.y - 50);
      maxY = Math.max(maxY, n.y + 55);
    }
    return {
      minX,
      minY,
      width: maxX - minX,
      height: maxY - minY,
    };
  }, [currentFloorObj?.viewBox, floorNodes]);

  const flippedLabelIds = useMemo(() => {
    const flipped = new Set<string>();
    const nonPlatform = floorNodes.filter((n) => n.type !== 'platform');
    for (let i = 0; i < nonPlatform.length; i++) {
      const a = nonPlatform[i];
      if (flipped.has(a.id)) continue;
      for (let j = i + 1; j < nonPlatform.length; j++) {
        const b = nonPlatform[j];
        if (Math.abs(a.x - b.x) < 110 && Math.abs(a.y - b.y) < 24) {
          flipped.add(b.id);
        }
      }
    }
    return flipped;
  }, [floorNodes]);

  const scaledViewBox = useMemo(() => {
    const w = baseBox.width / zoom;
    const h = baseBox.height / zoom;
    const cx = baseBox.minX + baseBox.width / 2 + pan.x;
    const cy = baseBox.minY + baseBox.height / 2 + pan.y;
    const x = cx - w / 2;
    const y = cy - h / 2;
    return `${x.toFixed(1)} ${y.toFixed(1)} ${w.toFixed(1)} ${h.toFixed(1)}`;
  }, [baseBox, zoom, pan]);

  const archZones = useMemo(() => buildArchitecturalZones(floorNodes), [floorNodes]);

  const routeNodeSet = useMemo(
    () => new Set(routeData?.reachable ? routeData.nodes || [] : []),
    [routeData]
  );

  const routeEdgeSet = useMemo(() => {
    const set = new Set<string>();
    if (routeData?.reachable && Array.isArray(routeData.edges)) {
      for (const e of routeData.edges) {
        set.add(`${e.from}->${e.to}`);
        set.add(`${e.to}->${e.from}`);
      }
    }
    return set;
  }, [routeData]);

  // Build contiguous polyline segments on the active floor
  const floorRoutePolylines = useMemo(() => {
    if (!routeData?.reachable || !Array.isArray(routeData.coordinates)) return [];
    const segments: string[] = [];
    let current: Array<{ x: number; y: number }> = [];
    for (const pt of routeData.coordinates) {
      if (pt.floor === activeFloor) {
        current.push({ x: pt.x, y: pt.y });
      } else {
        if (current.length >= 2) {
          segments.push(current.map((p) => `${p.x},${p.y}`).join(' '));
        }
        current = [];
      }
    }
    if (current.length >= 2) {
      segments.push(current.map((p) => `${p.x},${p.y}`).join(' '));
    }
    return segments;
  }, [routeData, activeFloor]);

  // Group platform nodes on current floor so we can render platform bars dynamically
  const platformBars = useMemo(() => {
    const bars: Array<{ id: string; label: string; minX: number; maxX: number; y: number; active: boolean }> = [];
    for (const plat of platforms) {
      const pNodes = floorNodes.filter((n) => n.type === 'platform' && n.platform === plat.id);
      if (pNodes.length === 0) continue;
      const xs = pNodes.map((n) => n.x);
      const ys = pNodes.map((n) => n.y);
      const avgY = ys.reduce((a, b) => a + b, 0) / ys.length;
      const isTargetPlat = pNodes.some((n) => n.id === targetNodeId || routeNodeSet.has(n.id));
      bars.push({
        id: plat.id,
        label: plat.label,
        minX: Math.min(...xs) - 34,
        maxX: Math.max(...xs) + 34,
        y: avgY,
        active: isTargetPlat,
      });
    }
    return bars;
  }, [platforms, floorNodes, targetNodeId, routeNodeSet]);

  // Cross-floor links for nodes on the active floor
  const crossFloorLinks = useMemo(() => {
    const links = new Map<string, { targetFloor: string; targetLabel: string; viaRoute: boolean }>();
    for (const edge of rawEdges) {
      const n1 = nodeById.get(edge.from);
      const n2 = nodeById.get(edge.to);
      if (!n1 || !n2 || n1.floor === n2.floor) continue;
      const onRoute = routeEdgeSet.has(`${edge.from}->${edge.to}`);
      if (n1.floor === activeFloor) {
        const tf = floors.find((f) => f.id === n2.floor);
        links.set(n1.id, { targetFloor: n2.floor, targetLabel: tf?.label || n2.floor, viaRoute: onRoute });
      } else if (n2.floor === activeFloor) {
        const tf = floors.find((f) => f.id === n1.floor);
        links.set(n2.id, { targetFloor: n1.floor, targetLabel: tf?.label || n1.floor, viaRoute: onRoute });
      }
    }
    return links;
  }, [rawEdges, nodeById, activeFloor, floors, routeEdgeSet]);

  const effectiveSpokenText = useMemo(() => {
    if (spokenText) return spokenText;
    if (!routeData) return '';
    if (!routeData.reachable) {
      return `Route unavailable at ${station?.name || 'this station'}. ${
        routeData.requiresAssistance ? 'Please contact the Help Desk for staff assistance.' : ''
      }`;
    }
    return routeData.instructions?.join('. ') || '';
  }, [spokenText, routeData, station?.name]);

  if (!stationData || !station) {
    return null;
  }

  // Explicitly unavailable indoor graph (e.g. corridor stations without indoor schematic)
  if (!stationData.available || floors.length === 0) {
    const geoLat = station.geo?.lat;
    const geoLon = (station.geo as any)?.lng ?? station.geo?.lon;
    return (
      <section
        className={className}
        aria-label={`${station.name} indoor schematic unavailable`}
        style={{
          border: `1px solid ${TOKENS.border}`,
          borderRadius: 8,
          background: TOKENS.white,
          padding: 20,
        }}
      >
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 8, marginBottom: 12 }}>
          <span
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 6,
              padding: '4px 10px',
              borderRadius: 4,
              fontSize: 12,
              fontWeight: 700,
              background: TOKENS.warningBg,
              color: TOKENS.warning,
              border: '1px solid #F3D2A2',
            }}
          >
            <Icon name="alert" size={14} />
            Indoor schematic unavailable
          </span>
          <span
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 6,
              padding: '4px 10px',
              borderRadius: 4,
              fontSize: 12,
              fontWeight: 700,
              background: TOKENS.bg,
              color: TOKENS.ink,
              border: `1px solid ${TOKENS.border}`,
            }}
          >
            {station.network === 'conventional' ? 'Conventional Rail' : 'HSR Corridor'}
          </span>
        </div>
        <h3 style={{ margin: '0 0 8px', color: TOKENS.ink, fontSize: 18 }}>
          {station.name} ({station.id})
        </h3>
        <p style={{ margin: '0 0 12px', color: TOKENS.muted, fontSize: 14, lineHeight: 1.5 }}>
          {station.provenance?.note ||
            'An indoor floor-plan graph is not available for this corridor station yet. No synthetic map is shown.'}
        </p>
        {typeof geoLat === 'number' && typeof geoLon === 'number' && (
          <p style={{ margin: 0, color: TOKENS.muted, fontSize: 13 }}>
            Approximate corridor coordinates: <strong>{geoLat.toFixed(4)}, {geoLon.toFixed(4)}</strong>{' '}
            ({station.geo?.accuracy || 'approximate'} · {station.geo?.source || 'corridor fixture'})
          </p>
        )}
      </section>
    );
  }

  const provStatus = station.provenance?.status || 'schematic';
  const isVerified = provStatus === 'verified';

  const filterOptions: Array<{ id: FacilityFilter; label: string }> = [
    { id: 'all', label: 'All' },
    { id: 'entrance', label: 'Entrances' },
    { id: 'vertical', label: 'Lifts & Stairs' },
    { id: 'platform', label: 'Platforms & Gates' },
    { id: 'help', label: 'Help & Security' },
    { id: 'poi', label: 'Amenities' },
  ];

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest('button, [role="button"]')) return;
    dragRef.current = {
      active: true,
      startX: e.clientX,
      startY: e.clientY,
      origX: pan.x,
      origY: pan.y,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragRef.current.active) return;
    const rect = svgRef.current?.getBoundingClientRect();
    const vbW = baseBox.width / zoom;
    const vbH = baseBox.height / zoom;
    const scale =
      rect && rect.width > 0 && rect.height > 0
        ? Math.max(vbW / rect.width, vbH / rect.height)
        : 1 / zoom;
    const dx = (dragRef.current.startX - e.clientX) * scale;
    const dy = (dragRef.current.startY - e.clientY) * scale;
    const maxPanX = baseBox.width * 0.5;
    const maxPanY = baseBox.height * 0.5;
    setPan({
      x: Math.max(-maxPanX, Math.min(maxPanX, dragRef.current.origX + dx)),
      y: Math.max(-maxPanY, Math.min(maxPanY, dragRef.current.origY + dy)),
    });
  };

  const handlePointerUp = () => {
    dragRef.current.active = false;
  };

  return (
    <section
      className={className}
      aria-label={`${station.name} indoor schematic`}
      style={{
        border: `1px solid ${TOKENS.border}`,
        borderRadius: 8,
        background: TOKENS.white,
        padding: 16,
        display: 'grid',
        gap: 12,
      }}
    >
      {/* Header: Station identity, Provenance & Network badges, Spoken button */}
      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: 10,
          borderBottom: `1px solid ${TOKENS.border}`,
          paddingBottom: 12,
        }}
      >
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 8 }}>
          <span
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 6,
              padding: '4px 10px',
              borderRadius: 4,
              fontSize: 12,
              fontWeight: 700,
              background: isVerified ? TOKENS.positiveBg : TOKENS.warningBg,
              color: isVerified ? TOKENS.positive : TOKENS.warning,
              border: `1px solid ${isVerified ? '#B7DFC8' : '#F3D2A2'}`,
            }}
            title={station.provenance?.source}
          >
            <Icon name={isVerified ? 'check' : 'info'} size={14} />
            {isVerified ? 'Surveyed layout' : 'Schematic (hypothetical)'}
          </span>
          <span
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 6,
              padding: '4px 10px',
              borderRadius: 4,
              fontSize: 12,
              fontWeight: 700,
              background: station.network === 'conventional' ? '#EEF2F6' : '#EBF3FF',
              color: station.network === 'conventional' ? TOKENS.ink : TOKENS.action,
              border: `1px solid ${station.network === 'conventional' ? TOKENS.border : '#BBD4F7'}`,
            }}
          >
            <Icon name="train" size={14} />
            {station.network === 'conventional' ? 'Conventional Rail' : 'HSR Network'}
          </span>
          {station.planningOnly && (
            <span
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 6,
                padding: '4px 10px',
                borderRadius: 4,
                fontSize: 12,
                fontWeight: 700,
                background: TOKENS.warningBg,
                color: TOKENS.warning,
                border: '1px solid #F3D2A2',
              }}
            >
              Planning only
            </span>
          )}
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          {effectiveSpokenText && (
            <button
              type="button"
              onClick={() => (speaking ? stopSpeaking() : speak(effectiveSpokenText))}
              disabled={!ttsSupported && !speaking}
              style={{
                minHeight: 44,
                padding: '0 14px',
                borderRadius: 6,
                border: `1px solid ${speaking ? TOKENS.action : TOKENS.border}`,
                background: speaking ? TOKENS.action : TOKENS.white,
                color: speaking ? TOKENS.white : TOKENS.ink,
                fontWeight: 600,
                fontSize: 13,
                display: 'inline-flex',
                alignItems: 'center',
                gap: 8,
                cursor: 'pointer',
              }}
            >
              <Icon name={speaking ? 'audio-off' : 'audio'} size={18} />
              {speaking ? 'Stop audio' : 'Speak directions'}
            </button>
          )}
          <button
            type="button"
            onClick={() => setShowNodeList((v) => !v)}
            aria-expanded={showNodeList}
            style={{
              minHeight: 44,
              padding: '0 12px',
              borderRadius: 6,
              border: `1px solid ${TOKENS.border}`,
              background: showNodeList ? TOKENS.bg : TOKENS.white,
              color: TOKENS.ink,
              fontWeight: 600,
              fontSize: 13,
              cursor: 'pointer',
            }}
          >
            {showNodeList ? 'Hide node list' : 'Accessible list'}
          </button>
        </div>
      </div>

      {/* Provenance disclaimer */}
      <p style={{ margin: 0, fontSize: 12.5, color: TOKENS.muted }}>
        {/fixture|scenario\.json/i.test(station.provenance?.source || '')
          ? 'Planning schematic for MAHSR Connect — schematic for orientation only, not a certified navigation system.'
          : `${station.provenance?.source} — schematic for orientation only, not a certified navigation system.`}
      </p>

      {/* View Mode Switcher */}
      <div
        role="group"
        aria-label="Station map view mode"
        style={{ display: 'flex', flexWrap: 'wrap', gap: 6, alignItems: 'center' }}
      >
        {['BSR', 'SRT', 'M', 'MMCT', 'ADI'].includes(station?.id || '') ? (
          <>
            <button
              type="button"
              aria-pressed={viewMode === '3d'}
              onClick={() => setViewMode('3d')}
              style={{
                minHeight: 40,
                padding: '0 14px',
                borderRadius: 6,
                border: `1px solid ${viewMode === '3d' ? TOKENS.action : TOKENS.border}`,
                background: viewMode === '3d' ? TOKENS.action : TOKENS.white,
                color: viewMode === '3d' ? TOKENS.white : TOKENS.ink,
                fontWeight: 650,
                fontSize: 13,
                cursor: 'pointer',
              }}
            >
              3D Model + Path
            </button>
            <button
              type="button"
              aria-pressed={viewMode === 'overlay'}
              onClick={() => setViewMode('overlay')}
              style={{
                minHeight: 40,
                padding: '0 14px',
                borderRadius: 6,
                border: `1px solid ${viewMode === 'overlay' ? TOKENS.action : TOKENS.border}`,
                background: viewMode === 'overlay' ? TOKENS.action : TOKENS.white,
                color: viewMode === 'overlay' ? TOKENS.white : TOKENS.ink,
                fontWeight: 650,
                fontSize: 13,
                cursor: 'pointer',
              }}
            >
              2D Plan + Path
            </button>
          </>
        ) : (
          <>
            <button
              type="button"
              aria-pressed={viewMode !== 'schematic'}
              onClick={() => setViewMode('overlay')}
              style={{
                minHeight: 40,
                padding: '0 14px',
                borderRadius: 6,
                border: `1px solid ${viewMode !== 'schematic' ? TOKENS.action : TOKENS.border}`,
                background: viewMode !== 'schematic' ? TOKENS.action : TOKENS.white,
                color: viewMode !== 'schematic' ? TOKENS.white : TOKENS.ink,
                fontWeight: 650,
                fontSize: 13,
                cursor: 'pointer',
              }}
            >
              Map + Path Overlay
            </button>
            <button
              type="button"
              aria-pressed={viewMode === 'schematic'}
              onClick={() => setViewMode('schematic')}
              style={{
                minHeight: 40,
                padding: '0 14px',
                borderRadius: 6,
                border: `1px solid ${viewMode === 'schematic' ? TOKENS.action : TOKENS.border}`,
                background: viewMode === 'schematic' ? TOKENS.action : TOKENS.white,
                color: viewMode === 'schematic' ? TOKENS.white : TOKENS.ink,
                fontWeight: 650,
                fontSize: 13,
                cursor: 'pointer',
              }}
            >
              Floor Schematic
            </button>
          </>
        )}
      </div>

      {(viewMode === '3d' || viewMode === 'overlay') && (
        <StationMapOverlay
          stationData={stationData}
          routeData={routeData}
          userLandmarkNodeId={userLandmarkNodeId}
          targetNodeId={targetNodeId}
          bookedCoach={bookedCoach}
          bookedSeat={bookedSeat}
          liftClosed={liftClosed}
          onSelectNode={onSelectNode}
          variant={viewMode === '3d' ? '3d' : '2d'}
        />
      )}

      {/* Floor Switcher Tabs + Zoom/Pan Controls */}
      {viewMode === 'schematic' && (
      <>
      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: 10,
        }}
      >
        <div
          role="tablist"
          aria-label="Station levels"
          style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}
        >
          {floors.map((floor) => {
            const isSelected = floor.id === activeFloor;
            const onRoute = routeData?.reachable && routeData.floorsTraversed?.includes(floor.id);
            return (
              <button
                key={floor.id}
                type="button"
                role="tab"
                aria-selected={isSelected}
                onClick={() => setFloor(floor.id)}
                style={{
                  minHeight: 44,
                  padding: '0 14px',
                  borderRadius: 6,
                  border: `1px solid ${isSelected ? TOKENS.action : TOKENS.border}`,
                  background: isSelected ? TOKENS.action : TOKENS.white,
                  color: isSelected ? TOKENS.white : TOKENS.ink,
                  fontWeight: 600,
                  fontSize: 13.5,
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 8,
                  cursor: 'pointer',
                }}
              >
                <span>{floor.label}</span>
                {onRoute && (
                  <span
                    aria-label="On active route"
                    style={{
                      width: 8,
                      height: 8,
                      borderRadius: 4,
                      background: isSelected ? TOKENS.white : TOKENS.action,
                    }}
                  />
                )}
              </button>
            );
          })}
        </div>

        {/* Zoom and Pan Controls */}
        <div role="group" aria-label="Map zoom and pan controls" style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
          <button
            type="button"
            aria-label="Zoom in"
            onClick={() => setZoom((z) => Math.min(2.5, Number((z + 0.25).toFixed(2))))}
            style={{
              minWidth: 44,
              minHeight: 44,
              borderRadius: 6,
              border: `1px solid ${TOKENS.border}`,
              background: TOKENS.white,
              color: TOKENS.ink,
              fontWeight: 700,
              fontSize: 16,
              cursor: 'pointer',
            }}
          >
            +
          </button>
          <button
            type="button"
            aria-label="Zoom out"
            onClick={() => setZoom((z) => Math.max(0.8, Number((z - 0.25).toFixed(2))))}
            style={{
              minWidth: 44,
              minHeight: 44,
              borderRadius: 6,
              border: `1px solid ${TOKENS.border}`,
              background: TOKENS.white,
              color: TOKENS.ink,
              fontWeight: 700,
              fontSize: 16,
              cursor: 'pointer',
            }}
          >
            -
          </button>
          <button
            type="button"
            aria-label="Pan left"
            onClick={() => setPan((p) => ({ ...p, x: p.x - 40 / zoom }))}
            style={{
              minWidth: 44,
              minHeight: 44,
              borderRadius: 6,
              border: `1px solid ${TOKENS.border}`,
              background: TOKENS.white,
              color: TOKENS.ink,
              cursor: 'pointer',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Icon name="chevron-left" size={18} />
          </button>
          <button
            type="button"
            aria-label="Pan right"
            onClick={() => setPan((p) => ({ ...p, x: p.x + 40 / zoom }))}
            style={{
              minWidth: 44,
              minHeight: 44,
              borderRadius: 6,
              border: `1px solid ${TOKENS.border}`,
              background: TOKENS.white,
              color: TOKENS.ink,
              cursor: 'pointer',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Icon name="chevron-right" size={18} />
          </button>
          <button
            type="button"
            onClick={() => {
              setZoom(1);
              setPan({ x: 0, y: 0 });
            }}
            style={{
              minHeight: 44,
              padding: '0 12px',
              borderRadius: 6,
              border: `1px solid ${TOKENS.border}`,
              background: TOKENS.bg,
              color: TOKENS.ink,
              fontWeight: 600,
              fontSize: 13,
              cursor: 'pointer',
            }}
          >
            Reset
          </button>
        </div>
      </div>

      {/* Facility / POI Filter Bar */}
      <div
        role="group"
        aria-label="Filter station facilities"
        style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}
      >
        {filterOptions.map((opt) => {
          const active = filter === opt.id;
          return (
            <button
              key={opt.id}
              type="button"
              aria-pressed={active}
              onClick={() => setFilter(opt.id)}
              style={{
                minHeight: 44,
                padding: '0 12px',
                borderRadius: 6,
                border: `1px solid ${active ? TOKENS.navy : TOKENS.border}`,
                background: active ? TOKENS.navy : TOKENS.white,
                color: active ? TOKENS.white : TOKENS.ink,
                fontWeight: 600,
                fontSize: 12.5,
                cursor: 'pointer',
              }}
            >
              {opt.label}
            </button>
          );
        })}
      </div>

      {/* Interactive Floor-Aware SVG Canvas */}
      <div
        tabIndex={0}
        role="region"
        aria-label={`${station.name} ${currentFloorObj?.label || ''} schematic canvas`}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerLeave={handlePointerUp}
        style={{
          border: `1px solid ${TOKENS.border}`,
          borderRadius: 8,
          background: TOKENS.bg,
          overflow: 'hidden',
          touchAction: 'pan-y',
          cursor: 'grab',
        }}
      >
        <svg
          ref={svgRef}
          viewBox={scaledViewBox}
          style={{
            display: 'block',
            width: '100%',
            height: 'auto',
            minHeight: 240,
            maxHeight: 420,
            transition: a11y.reducedMotion ? 'none' : undefined,
          }}
          role="img"
          aria-label={`${station.name} ${currentFloorObj?.label || ''} indoor schematic`}
        >
          <defs>
            <pattern
              id={`arch-grid-${station.id}-${activeFloor}`}
              width={32}
              height={32}
              patternUnits="userSpaceOnUse"
            >
              <path
                d="M 32 0 L 0 0 0 32"
                fill="none"
                stroke="#EEF2F6"
                strokeWidth={0.85}
              />
              <path
                d="M 16 0 L 16 32 M 0 16 L 32 16"
                fill="none"
                stroke="#F5F7FA"
                strokeWidth={0.5}
              />
            </pattern>
          </defs>

          <rect
            x={baseBox.minX - 200}
            y={baseBox.minY - 200}
            width={baseBox.width + 400}
            height={baseBox.height + 400}
            fill={TOKENS.bg}
          />

          {/* Station hall architectural boundary & subtle floor grid */}
          {(() => {
            const hx = baseBox.minX + 10;
            const hy = baseBox.minY + 8;
            const hw = baseBox.width - 20;
            const hh = baseBox.height - 16;
            return (
              <g aria-hidden="true">
                <rect
                  x={hx}
                  y={hy}
                  width={hw}
                  height={hh}
                  rx={8}
                  fill={TOKENS.white}
                  stroke={TOKENS.border}
                  strokeWidth={1.5}
                />
                <rect
                  x={hx + 1}
                  y={hy + 1}
                  width={hw - 2}
                  height={hh - 2}
                  rx={7}
                  fill={`url(#arch-grid-${station.id}-${activeFloor})`}
                />
                <rect
                  x={hx + 4}
                  y={hy + 4}
                  width={hw - 8}
                  height={hh - 8}
                  rx={5}
                  fill="none"
                  stroke="#E8EEF4"
                  strokeWidth={1}
                />
                <text
                  x={hx + 14}
                  y={hy + 17}
                  fontSize="9"
                  fontWeight="700"
                  letterSpacing="0.06em"
                  fill={TOKENS.muted}
                  opacity={0.75}
                >
                  {`${station.id} · ${(currentFloorObj?.label || activeFloor).toUpperCase()}`}
                </text>
              </g>
            );
          })()}

          {/* Architectural zone backdrops (forecourt, concourse, security/help) */}
          {archZones.map((zone) => {
            const style =
              zone.kind === 'forecourt'
                ? { fill: '#F3F6FA', stroke: '#CBD5E1', dash: '4 3', fg: TOKENS.muted }
                : zone.kind === 'support'
                ? { fill: '#F4F8FF', stroke: '#C7D9F3', dash: undefined, fg: TOKENS.action }
                : { fill: '#F7F9FC', stroke: TOKENS.border, dash: undefined, fg: TOKENS.muted };
            return (
              <g key={zone.id} aria-hidden="true">
                <rect
                  x={zone.x}
                  y={zone.y}
                  width={zone.width}
                  height={zone.height}
                  rx={6}
                  fill={style.fill}
                  stroke={style.stroke}
                  strokeWidth={1}
                  strokeDasharray={style.dash}
                />
              </g>
            );
          })}

          {/* Data-driven platform bars, railway track beds, and docked bullet train */}
          {platformBars.map((bar) => {
            const floorCenterY = baseBox.minY + baseBox.height / 2;
            const trackAbove = bar.y <= floorCenterY;
            const trackH = 20;
            const trackY = trackAbove ? bar.y - 22 - trackH - 2 : bar.y + 22 + 2;
            const trackX = bar.minX - 18;
            const trackW = bar.maxX - bar.minX + 36;
            const sleeperCount = Math.max(4, Math.floor((trackW - 12) / 11));

            const trainX = bar.minX - 6;
            const trainW = Math.max(84, bar.maxX - bar.minX + 12);
            const ty = trackY + 2;
            const th = 16;
            const cy = ty + th / 2;
            const bodyRight = trainX + trainW - 22;
            const noseTip = trainX + trainW;
            const trainPath = `M ${trainX + 4},${ty} L ${bodyRight},${ty} C ${bodyRight + 10},${ty} ${noseTip - 2},${cy - 4} ${noseTip},${cy} C ${noseTip - 2},${cy + 4} ${bodyRight + 10},${ty + th} ${bodyRight},${ty + th} L ${trainX + 4},${ty + th} Q ${trainX},${ty + th} ${trainX},${ty + th - 4} L ${trainX},${ty + 4} Q ${trainX},${ty} ${trainX + 4},${ty} Z`;
            const coachDividers = Math.max(1, Math.floor((bodyRight - trainX - 12) / 48));

            return (
              <g key={bar.id}>
                {/* Ballast strip, sleepers, and parallel steel rails */}
                <g aria-hidden="true">
                  <rect
                    x={trackX}
                    y={trackY}
                    width={trackW}
                    height={trackH}
                    rx={2}
                    fill="#E6ECF2"
                    stroke="#CBD5E1"
                    strokeWidth={0.75}
                  />
                  {Array.from({ length: sleeperCount }).map((_, idx) => (
                    <rect
                      key={idx}
                      x={trackX + 8 + idx * 11}
                      y={trackY + 2}
                      width={3.5}
                      height={trackH - 4}
                      rx={0.5}
                      fill="#94A3B8"
                      opacity={0.75}
                    />
                  ))}
                  <line
                    x1={trackX}
                    y1={trackY + 5}
                    x2={trackX + trackW}
                    y2={trackY + 5}
                    stroke="#475569"
                    strokeWidth={1.75}
                  />
                  <line
                    x1={trackX}
                    y1={trackY + trackH - 5}
                    x2={trackX + trackW}
                    y2={trackY + trackH - 5}
                    stroke="#475569"
                    strokeWidth={1.75}
                  />
                </g>

                {/* Aerodynamic bullet train coach silhouette docked at active/target platform */}
                {bar.active && (
                  <g aria-hidden="true">
                    <path
                      d={trainPath}
                      fill={TOKENS.navy}
                      stroke={TOKENS.action}
                      strokeWidth={1}
                    />
                    <rect
                      x={trainX + 5}
                      y={cy - 1.5}
                      width={Math.max(20, bodyRight - trainX - 2)}
                      height={3}
                      rx={1}
                      fill={TOKENS.action}
                    />
                    <path
                      d={`M ${bodyRight + 2},${cy - 3.5} Q ${bodyRight + 11},${cy - 2} ${noseTip - 7},${cy} Q ${bodyRight + 11},${cy + 2} ${bodyRight + 2},${cy + 3.5} Z`}
                      fill="#EBF3FF"
                    />
                    {Array.from({ length: coachDividers }).map((_, idx) => {
                      const dx = trainX + 42 + idx * 48;
                      if (dx >= bodyRight - 6) return null;
                      return (
                        <line
                          key={idx}
                          x1={dx}
                          y1={ty + 2}
                          x2={dx}
                          y2={ty + th - 2}
                          stroke="#53657B"
                          strokeWidth={1}
                        />
                      );
                    })}
                  </g>
                )}

                {/* Platform slab & tactile safety coping edge */}
                <rect
                  x={bar.minX}
                  y={bar.y - 22}
                  width={bar.maxX - bar.minX}
                  height={44}
                  rx={6}
                  fill={bar.active ? '#EBF3FF' : '#E9EEF5'}
                  stroke={bar.active ? TOKENS.action : '#CBD5E1'}
                  strokeWidth={bar.active ? 2 : 1.5}
                />
                <rect
                  x={bar.minX + 2}
                  y={trackAbove ? bar.y - 22 : bar.y + 19}
                  width={bar.maxX - bar.minX - 4}
                  height={3}
                  rx={1}
                  fill={bar.active ? TOKENS.action : '#94A3B8'}
                />
                <text
                  x={(bar.minX + bar.maxX) / 2}
                  y={trackAbove ? trackY - 6 : bar.y - 28}
                  textAnchor="middle"
                  fontSize="11.5"
                  fontWeight="700"
                  fill={TOKENS.ink}
                >
                  {bar.label}
                </text>
              </g>
            );
          })}

          {/* Same-floor edges */}
          {rawEdges.map((edge, idx) => {
            const n1 = nodeById.get(edge.from);
            const n2 = nodeById.get(edge.to);
            if (!n1 || !n2 || n1.floor !== activeFloor || n2.floor !== activeFloor) return null;

            const isLiftEdge = edge.kind === 'lift' || n1.type === 'lift' || n2.type === 'lift';
            const isStairEdge = !edge.stepFree;
            const blocked =
              Boolean(edge.closed) ||
              (stepFree && isStairEdge) ||
              (liftClosed && isLiftEdge);
            const onPath = routeEdgeSet.has(`${edge.from}->${edge.to}`);

            return (
              <line
                key={`${edge.from}-${edge.to}-${idx}`}
                x1={n1.x}
                y1={n1.y}
                x2={n2.x}
                y2={n2.y}
                stroke={
                  blocked
                    ? TOKENS.danger
                    : onPath
                    ? TOKENS.action
                    : '#CBD5E1'
                }
                strokeOpacity={blocked ? 0.45 : 1}
                strokeWidth={onPath ? 5 : 2.5}
                strokeDasharray={blocked ? '5 4' : undefined}
                strokeLinecap="round"
              />
            );
          })}

          {/* Route polyline overlay for crisp path continuity */}
          {floorRoutePolylines.map((points, idx) => (
            <polyline
              key={`route-poly-${idx}`}
              points={points}
              fill="none"
              stroke={TOKENS.action}
              strokeWidth={5}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          ))}

          {/* Nodes on current floor */}
          {floorNodes.map((node) => {
            const isStart = node.id === userLandmarkNodeId || node.id === routeData?.startNode;
            const isTarget = node.id === targetNodeId || node.id === routeData?.targetNode;
            const isOnRoute = routeNodeSet.has(node.id);
            const isLiftClosedNode = liftClosed && node.type === 'lift';
            const isUnavailable = node.accessibilityStatus === 'unavailable' || isLiftClosedNode;
            const isUnknownAccess = node.accessibilityStatus === 'unknown';
            const filteredIn = matchesFilter(node, filter) || isOnRoute || isStart || isTarget;
            const crossLink = crossFloorLinks.get(node.id);

            let fill = TOKENS.white;
            let stroke = TOKENS.muted;
            let r = 9;

            if (isTarget) {
              fill = TOKENS.warningBg;
              stroke = TOKENS.warning;
              r = 12;
            } else if (isStart) {
              fill = TOKENS.positive;
              stroke = TOKENS.white;
              r = 11;
            } else if (isUnavailable) {
              fill = TOKENS.dangerBg;
              stroke = TOKENS.danger;
              r = 10;
            } else if (isOnRoute) {
              fill = TOKENS.action;
              stroke = TOKENS.white;
              r = 10;
            } else if (node.type === 'platform') {
              fill = TOKENS.navy;
              stroke = TOKENS.white;
              r = 10;
            } else if (node.type === 'help' || node.type === 'security') {
              fill = '#EBF3FF';
              stroke = TOKENS.action;
            }

            const shortLabel =
              node.type === 'platform' && node.zone
                ? node.zone
                : isLiftClosedNode
                ? `${node.label} (closed)`
                : node.label;

            return (
              <g
                key={node.id}
                opacity={filteredIn ? 1 : 0.25}
                style={{ cursor: onSelectNode ? 'pointer' : 'default' }}
                role={onSelectNode ? 'button' : undefined}
                tabIndex={onSelectNode ? 0 : undefined}
                aria-label={onSelectNode ? `Select ${node.label}` : undefined}
                onClick={onSelectNode ? () => onSelectNode(node.id) : undefined}
                onKeyDown={
                  onSelectNode
                    ? (e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          onSelectNode(node.id);
                        }
                      }
                    : undefined
                }
              >
                {/* Unknown accessibility outer dashed ring */}
                {isUnknownAccess && !isUnavailable && (
                  <circle
                    cx={node.x}
                    cy={node.y}
                    r={r + 4}
                    fill="none"
                    stroke={TOKENS.warning}
                    strokeWidth={1.5}
                    strokeDasharray="3 2"
                  />
                )}
                {/* Start / You outer ring */}
                {isStart && (
                  <circle
                    cx={node.x}
                    cy={node.y}
                    r={r + 4}
                    fill="none"
                    stroke={TOKENS.positive}
                    strokeWidth={2}
                  />
                )}
                <circle cx={node.x} cy={node.y} r={r} fill={fill} stroke={stroke} strokeWidth={2.5} />

                {/* Node label */}
                <text
                  x={node.x}
                  y={
                    node.type === 'platform'
                      ? node.y + 4
                      : flippedLabelIds.has(node.id)
                      ? node.y - 15
                      : node.y + 21
                  }
                  textAnchor="middle"
                  fontSize={node.type === 'platform' ? 11 : 11}
                  fontWeight={isTarget || isStart || isOnRoute ? 700 : 600}
                  fill={
                    node.type === 'platform' && !isTarget && !isStart && !isOnRoute
                      ? TOKENS.white
                      : isUnavailable
                      ? TOKENS.danger
                      : TOKENS.ink
                  }
                >
                  {shortLabel}
                </text>

                {/* Target callout */}
                {isTarget && (() => {
                  const floorCenterY = baseBox.minY + baseBox.height / 2;
                  const trackAbove = node.y <= floorCenterY;
                  const targetY =
                    node.type === 'platform'
                      ? trackAbove
                        ? node.y + 34
                        : node.y - 24
                      : flippedLabelIds.has(node.id)
                      ? node.y + 24
                      : node.y - 18;
                  const labelText =
                    bookedCoach && bookedSeat ? `${bookedCoach} · ${bookedSeat}` : 'Target';
                  return (
                    <g>
                      {node.type === 'platform' && (
                        <rect
                          x={node.x - 42}
                          y={targetY - 11}
                          width={84}
                          height={15}
                          rx={4}
                          fill={TOKENS.warningBg}
                          stroke={TOKENS.warning}
                          strokeWidth={0.8}
                        />
                      )}
                      <text
                        x={node.x}
                        y={targetY}
                        textAnchor="middle"
                        fontSize="11.5"
                        fontWeight="800"
                        fill={TOKENS.warning}
                      >
                        {labelText}
                      </text>
                    </g>
                  );
                })()}

                {/* User / Start callout */}
                {isStart && !isTarget && (
                  <text
                    x={node.x}
                    y={node.y - 17}
                    textAnchor="middle"
                    fontSize="11"
                    fontWeight="700"
                    fill={TOKENS.positive}
                  >
                    You / Start
                  </text>
                )}

                {/* Cross-floor transition indicator */}
                {crossLink && (
                  <g
                    onClick={(e) => {
                      e.stopPropagation();
                      setFloor(crossLink.targetFloor);
                    }}
                    style={{ cursor: 'pointer' }}
                  >
                    <rect
                      x={node.x - 46}
                      y={node.y + 27}
                      width={92}
                      height={18}
                      rx={4}
                      fill={crossLink.viaRoute ? TOKENS.action : TOKENS.white}
                      stroke={crossLink.viaRoute ? TOKENS.action : TOKENS.border}
                      strokeWidth={1}
                    />
                    <text
                      x={node.x}
                      y={node.y + 39}
                      textAnchor="middle"
                      fontSize="10"
                      fontWeight="700"
                      fill={crossLink.viaRoute ? TOKENS.white : TOKENS.ink}
                    >
                      ↕ {crossLink.targetFloor}
                    </text>
                  </g>
                )}
              </g>
            );
          })}
        </svg>
      </div>
      </>
      )}

      {/* Legend */}
      <div
        aria-label="Schematic legend"
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          gap: 12,
          fontSize: 12.5,
          color: TOKENS.muted,
          alignItems: 'center',
        }}
      >
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
          <span style={{ width: 12, height: 12, borderRadius: 6, background: TOKENS.positive, display: 'inline-block' }} />
          Start / You
        </span>
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
          <span style={{ width: 16, height: 4, borderRadius: 2, background: TOKENS.action, display: 'inline-block' }} />
          Active route
        </span>
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
          <span style={{ width: 12, height: 12, borderRadius: 6, background: TOKENS.warningBg, border: `2px solid ${TOKENS.warning}`, display: 'inline-block' }} />
          Target
        </span>
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
          <span style={{ width: 12, height: 12, borderRadius: 6, background: TOKENS.dangerBg, border: `2px solid ${TOKENS.danger}`, display: 'inline-block' }} />
          Closed / Blocked
        </span>
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
          <span style={{ width: 12, height: 12, borderRadius: 6, border: `1.5px dashed ${TOKENS.warning}`, display: 'inline-block' }} />
          Access unknown
        </span>
      </div>

      {/* Accessible keyboard & screen-reader list of nodes on current floor */}
      {showNodeList && (
        <div
          aria-label={`Nodes on ${currentFloorObj?.label || activeFloor}`}
          style={{
            borderTop: `1px solid ${TOKENS.border}`,
            paddingTop: 12,
            display: 'grid',
            gap: 8,
          }}
        >
          <h4 style={{ margin: 0, fontSize: 14, color: TOKENS.ink }}>
            Locations on {currentFloorObj?.label || activeFloor}
          </h4>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))', gap: 8 }}>
            {floorNodes.map((node) => {
              const effectiveStatus = liftClosed && node.type === 'lift' ? 'unavailable' : node.accessibilityStatus;
              const badge = accessibilityLabel(effectiveStatus);
              return (
                <button
                  key={node.id}
                  type="button"
                  disabled={!onSelectNode}
                  onClick={() => onSelectNode?.(node.id)}
                  style={{
                    minHeight: 44,
                    padding: '8px 10px',
                    borderRadius: 6,
                    border: `1px solid ${TOKENS.border}`,
                    background: TOKENS.bg,
                    color: TOKENS.ink,
                    textAlign: 'left',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 4,
                    cursor: onSelectNode ? 'pointer' : 'default',
                  }}
                >
                  <span style={{ fontWeight: 600, fontSize: 13 }}>{node.label}</span>
                  <span
                    style={{
                      display: 'inline-block',
                      alignSelf: 'flex-start',
                      padding: '2px 6px',
                      borderRadius: 4,
                      fontSize: 11,
                      fontWeight: 700,
                      background: badge.bg,
                      color: badge.fg,
                      border: `1px solid ${badge.border}`,
                    }}
                  >
                    {badge.text}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </section>
  );
}
