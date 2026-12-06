import { useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { useApp } from '../context/AppContext';
import { translateStation } from '../i18n/translations';
import type { JourneyLeg } from '../types/api';

export interface RouteMapProps {
  legs?: JourneyLeg[];
  serviceName?: string;
  dep?: string;
  suratTime?: string;
  arr?: string;
  transferLabel?: string;
  firstMileLabel?: string;
  lastMileLabel?: string;
  delayMinutes?: number;
  progress?: number;
  interactive?: boolean;
  showDeviceOption?: boolean;
}

type LatLngTuple = [number, number];

interface StationGeo {
  code: string;
  lat: number;
  lng: number;
  accuracy: 'approximate' | 'surveyed';
  source: string;
}

interface LandmarkOption {
  id: string;
  label: string;
  lat: number;
  lng: number;
}

// Approximate station-area coordinates for the Mumbai–Ahmedabad corridor, south to north.
const CORRIDOR: StationGeo[] = [
  { code: 'M', lat: 19.0655, lng: 72.868, accuracy: 'approximate', source: 'Corridor station-area pin' },
  { code: 'THN', lat: 19.186, lng: 72.975, accuracy: 'approximate', source: 'Corridor station-area pin' },
  { code: 'VIR', lat: 19.455, lng: 72.811, accuracy: 'approximate', source: 'Corridor station-area pin' },
  { code: 'BSR', lat: 19.802, lng: 72.746, accuracy: 'approximate', source: 'Corridor station-area pin' },
  { code: 'VAP', lat: 20.372, lng: 72.905, accuracy: 'approximate', source: 'Corridor station-area pin' },
  { code: 'BLM', lat: 20.77, lng: 72.96, accuracy: 'approximate', source: 'Corridor station-area pin' },
  { code: 'SRT', lat: 21.1702, lng: 72.8311, accuracy: 'approximate', source: 'Corridor station-area pin' },
  { code: 'BRC', lat: 21.705, lng: 72.995, accuracy: 'approximate', source: 'Corridor station-area pin' },
  { code: 'VDD', lat: 22.3072, lng: 73.1812, accuracy: 'approximate', source: 'Corridor station-area pin' },
  { code: 'AND', lat: 22.5645, lng: 72.9289, accuracy: 'approximate', source: 'Corridor station-area pin' },
  { code: 'ADI', lat: 23.0225, lng: 72.5714, accuracy: 'approximate', source: 'Corridor station-area pin' },
  { code: 'SBR', lat: 23.07, lng: 72.58, accuracy: 'approximate', source: 'Corridor station-area pin' },
];

function isInsideCorridor(lat: number, lng: number): boolean {
  return lat >= 18.5 && lat <= 23.6 && lng >= 72.0 && lng <= 73.8;
}

const STATION_BY_CODE: Record<string, StationGeo> = Object.fromEntries(
  CORRIDOR.map((station) => [station.code, station])
);

const LANDMARKS: LandmarkOption[] = [
  { id: 'boisar-home', label: 'Sample home, Boisar', lat: 19.793, lng: 72.752 },
  { id: 'boisar-east', label: 'Boisar East Entrance', lat: 19.8015, lng: 72.749 },
  { id: 'boisar-p1', label: 'Boisar Platform 1 · Zone D', lat: 19.8022, lng: 72.7465 },
  { id: 'boisar-p2', label: 'Boisar Platform 2 · Zone B', lat: 19.8025, lng: 72.7455 },
  { id: 'surat-conc', label: 'Surat Concourse', lat: 21.1702, lng: 72.8311 },
  { id: 'ahm-exit', label: 'Ahmedabad Exit 2 · Bay B', lat: 23.022, lng: 72.573 },
];

type MapStyle = 'map' | 'osm' | 'satellite';

interface TileConfig {
  url: string;
  attribution: string;
  subdomains?: string;
  label: string;
}

const TILE_CONFIGS: Record<'mapLight' | 'mapDark' | 'osm' | 'satellite', TileConfig> = {
  mapLight: {
    url: 'https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png',
    attribution:
      '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap</a> contributors &copy; <a href="https://carto.com/attributions" target="_blank" rel="noreferrer">CARTO</a>',
    subdomains: 'abcd',
    label: 'CARTO Voyager',
  },
  mapDark: {
    url: 'https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png',
    attribution:
      '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap</a> contributors &copy; <a href="https://carto.com/attributions" target="_blank" rel="noreferrer">CARTO</a>',
    subdomains: 'abcd',
    label: 'CARTO Dark',
  },
  osm: {
    url: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
    attribution:
      '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap</a> contributors',
    label: 'OpenStreetMap',
  },
  satellite: {
    url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
    attribution:
      'Tiles &copy; <a href="https://www.esri.com/" target="_blank" rel="noreferrer">Esri</a> — Source: Esri, Maxar, Earthstar Geographics',
    label: 'Satellite',
  },
};

function toMinutes(hhmm: string): number {
  const m = /^(\d{1,2}):(\d{2})$/.exec(hhmm.trim());
  if (!m) return 0;
  return parseInt(m[1], 10) * 60 + parseInt(m[2], 10);
}

function addMinutesToTime(hhmm: string, mins: number): string {
  if (!mins) return hhmm;
  const total = toMinutes(hhmm) + mins;
  const h = Math.floor(total / 60) % 24;
  const m = total % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

function distanceBetween(a: LatLngTuple, b: LatLngTuple): number {
  const lat1 = (a[0] * Math.PI) / 180;
  return Math.hypot(b[0] - a[0], (b[1] - a[1]) * Math.cos(lat1));
}

function fractionAtCoordinate(points: LatLngTuple[], lat: number, lng: number): number {
  if (points.length < 2) return 0;
  const cumulative: number[] = [0];
  let total = 0;
  for (let i = 1; i < points.length; i += 1) {
    total += distanceBetween(points[i - 1], points[i]);
    cumulative.push(total);
  }
  if (total === 0) return 0;
  let bestIndex = 0;
  let bestDelta = Infinity;
  points.forEach((point, index) => {
    const delta = Math.abs(point[0] - lat) + Math.abs(point[1] - lng);
    if (delta < bestDelta) {
      bestDelta = delta;
      bestIndex = index;
    }
  });
  return cumulative[bestIndex] / total;
}

function pointAlongRoute(points: LatLngTuple[], t: number): LatLngTuple {
  const clamped = Math.max(0, Math.min(1, t));
  if (points.length === 0) return [21.2, 72.9];
  if (points.length === 1) return points[0];

  const segmentLengths: number[] = [];
  let total = 0;
  for (let i = 1; i < points.length; i += 1) {
    const lat1 = (points[i - 1][0] * Math.PI) / 180;
    const dLat = points[i][0] - points[i - 1][0];
    const dLng = (points[i][1] - points[i - 1][1]) * Math.cos(lat1);
    const distance = Math.hypot(dLat, dLng);
    segmentLengths.push(distance);
    total += distance;
  }

  let remaining = clamped * total;
  for (let i = 0; i < segmentLengths.length; i += 1) {
    const segment = segmentLengths[i];
    if (remaining <= segment || i === segmentLengths.length - 1) {
      const fraction = segment === 0 ? 0 : Math.min(1, remaining / segment);
      return [
        points[i][0] + (points[i + 1][0] - points[i][0]) * fraction,
        points[i][1] + (points[i + 1][1] - points[i][1]) * fraction,
      ];
    }
    remaining -= segment;
  }
  return points[points.length - 1];
}

function stationIcon(className: string, label: string) {
  return L.divIcon({
    className: 'rm-marker-wrap',
    html: `<span class="rm-marker ${className}" role="img" aria-label="${label}"></span>`,
    iconSize: [22, 22],
    iconAnchor: [11, 11],
  });
}

const TRAIN_ICON_HTML = `
  <span class="rm-train-pulse"></span>
  <span class="rm-train-core">
    <svg viewBox="0 0 36 36" width="26" height="26" fill="none" aria-hidden="true">
      <path d="M3 20C5 13.5 11.5 11 20.5 11H26C30.2 11 33.4 14.8 34.4 19.3C34.7 20.6 33.7 21.8 32.2 21.8H4.5C3.4 21.8 2.7 21 3 20Z" fill="#FFFFFF" stroke="#10243B" stroke-width="1.5" stroke-linejoin="round" />
      <path d="M23.5 12.6H27.3C29.6 12.6 31.5 14.3 32.3 16.5H25.7C24.5 16.5 23.7 15.6 23.5 12.6Z" fill="#10243B" />
      <path d="M3.7 18.9H25C28.1 18.9 30.8 17.8 33 17.8L33.6 19.4C31 19.8 28.2 20.7 25 20.7H3.5Z" fill="#0756C9" />
      <rect x="7" y="13.8" width="3.4" height="2.6" rx="0.8" fill="#10243B" />
      <rect x="12" y="13.8" width="3.4" height="2.6" rx="0.8" fill="#10243B" />
      <rect x="17" y="13.8" width="3.4" height="2.6" rx="0.8" fill="#10243B" />
      <line x1="2.5" y1="24.5" x2="33.5" y2="24.5" stroke="#10243B" stroke-width="1.5" stroke-linecap="round" />
    </svg>
  </span>`;

const DEVICE_ICON_HTML = `<span class="rm-device-pulse"></span><span class="rm-device-dot"></span>`;

export default function RouteMap({
  legs,
  serviceName,
  dep = '08:30',
  suratTime,
  arr = '11:00',
  transferLabel,
  firstMileLabel = 'Local B1 / Cab · Sample home → Boisar East entrance',
  lastMileLabel = 'Local A2 / Cab · Exit 2, Bay B → Sample home',
  delayMinutes: propDelay,
  progress: propProgress,
  interactive = true,
  showDeviceOption = true,
}: RouteMapProps) {
  const { clock, demoState, lang, scenario, resolvedTheme } = useApp();
  const delayMinutes = propDelay ?? demoState.delayMinutes ?? 0;

  const originCode = legs?.[0]?.from && STATION_BY_CODE[legs[0].from] ? legs[0].from : 'BSR';
  const destinationCode =
    legs && legs.length > 0 && STATION_BY_CODE[legs[legs.length - 1].to]
      ? legs[legs.length - 1].to
      : 'ADI';

  const fromName = translateStation(lang, originCode);
  const toName = translateStation(lang, destinationCode);
  const suratName = translateStation(lang, 'SRT');

  const originIndex = CORRIDOR.findIndex((station) => station.code === originCode);
  const destinationIndex = CORRIDOR.findIndex((station) => station.code === destinationCode);
  const suratIndex = CORRIDOR.findIndex((station) => station.code === 'SRT');
  const viaSurat =
    (originIndex < suratIndex && suratIndex < destinationIndex) ||
    (destinationIndex < suratIndex && suratIndex < originIndex);

  const scheduledSurat = scenario?.services
    .find((service) => service.id === legs?.[0]?.serviceId)?.stops
    .find((stop) => stop.station === 'SRT');
  const suratArrival = legs?.find((leg) => leg.to === 'SRT');
  const suratDeparture = legs?.find((leg) => leg.from === 'SRT');
  const intermediateTime = suratArrival?.arr || suratTime || scheduledSurat?.arr || scheduledSurat?.dep || '09:40';

  const effectiveDep = legs?.[0]?.dep || dep;
  const effectiveArr = legs?.[legs.length - 1]?.arr || arr;
  const effectiveService =
    serviceName ||
    (legs && legs.length > 0
      ? Array.from(new Set(legs.map((l) => l.serviceId))).join(' + ')
      : 'H1');
  const hasLocalLeg = Boolean(legs?.some((leg) => leg.railType === 'regular'));
  const hasBulletLeg = Boolean(legs?.some((leg) => leg.railType !== 'regular'));
  const routeColor = hasBulletLeg ? '#1955bb' : '#0e7490';
  const transferIndex =
    legs?.findIndex((leg, index) => index > 0 && leg.serviceId !== legs[index - 1].serviceId) ?? -1;
  const transferLeg = legs?.[transferIndex];
  const computedTransfer =
    transferLabel ||
    (transferLeg
      ? `Change at ${translateStation(lang, transferLeg.from)} (${legs?.[transferIndex - 1]?.arr} → ${transferLeg.dep})`
      : suratDeparture && suratArrival
        ? `Stay on board at ${suratName} (${suratArrival.arr} → ${suratDeparture.dep})`
        : `Stay on board at ${suratName}`);

  const clockProgress = useMemo(() => {
    if (typeof propProgress === 'number') return Math.max(0, Math.min(1, propProgress));
    const nowM = toMinutes(clock);
    const depM = toMinutes(effectiveDep);
    const arrM = toMinutes(effectiveArr) + delayMinutes;
    if (nowM <= depM) return 0;
    if (nowM >= arrM) return 1;
    return (nowM - depM) / Math.max(1, arrM - depM);
  }, [propProgress, clock, effectiveDep, effectiveArr, delayMinutes]);

  // Route geometry follows the real corridor, ordered from origin to destination.
  const routeLatLngs = useMemo<LatLngTuple[]>(() => {
    const start = Math.min(originIndex, destinationIndex);
    const end = Math.max(originIndex, destinationIndex);
    const slice = CORRIDOR.slice(start, end + 1).map((station) => [station.lat, station.lng] as LatLngTuple);
    return originIndex <= destinationIndex ? slice : [...slice].reverse();
  }, [originIndex, destinationIndex]);

  // Where Surat actually sits along this route (not always the midpoint).
  const suratProgress = useMemo(() => {
    if (!viaSurat) return 0.5;
    return fractionAtCoordinate(routeLatLngs, STATION_BY_CODE.SRT.lat, STATION_BY_CODE.SRT.lng);
  }, [routeLatLngs, viaSurat]);

  const [manualProgress, setManualProgress] = useState<number | null>(null);
  const [playing, setPlaying] = useState(false);

  useEffect(() => {
    setManualProgress(null);
  }, [clockProgress]);

  useEffect(() => {
    if (!playing) return;
    const id = setInterval(() => {
      setManualProgress((prev) => {
        const curr = prev ?? clockProgress;
        if (curr >= 1) {
          setPlaying(false);
          return 1;
        }
        // Pause briefly at Surat.
        if (viaSurat && curr < suratProgress && curr + 0.04 >= suratProgress) {
          setPlaying(false);
          return suratProgress;
        }
        return Math.min(1, curr + 0.04);
      });
    }, 180);
    return () => clearInterval(id);
  }, [playing, clockProgress, viaSurat, suratProgress]);

  const activeProgress = manualProgress ?? clockProgress;

  const trainLatLng = useMemo(
    () => pointAlongRoute(routeLatLngs, activeProgress),
    [routeLatLngs, activeProgress]
  );

  const beforeSurat = viaSurat && activeProgress < suratProgress - 0.001;
  const afterSurat = viaSurat && activeProgress > suratProgress + 0.001;
  const atSurat = viaSurat && !beforeSurat && !afterSurat && activeProgress > 0 && activeProgress < 1;
  const currentSection =
    activeProgress === 0
      ? `At ${fromName} (pre-departure)`
      : activeProgress === 1
        ? `Arrived at ${toName}`
        : atSurat
          ? `Stopped at ${suratName}`
          : `${afterSurat ? suratName : fromName} → ${beforeSurat ? suratName : toName}`;

  const nextStopLabel = beforeSurat ? suratName : toName;
  const nextStopEta = addMinutesToTime(beforeSurat ? intermediateTime : effectiveArr, delayMinutes);

  // ---------- Leaflet map ----------
  const mapEl = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const routeLayerRef = useRef<L.LayerGroup | null>(null);
  const trainMarkerRef = useRef<L.Marker | null>(null);
  const deviceMarkerRef = useRef<L.Marker | null>(null);
  const [mapStyle, setMapStyle] = useState<MapStyle>('map');
  const [tileError, setTileError] = useState(false);
  const [tileRetryKey, setTileRetryKey] = useState(0);
  const activeBoundsRef = useRef<L.LatLngBounds | null>(null);
  const activeTileConfigKey =
    mapStyle === 'map' ? (resolvedTheme === 'dark' ? 'mapDark' : 'mapLight') : mapStyle;
  const activeTileLabel = TILE_CONFIGS[activeTileConfigKey].label;

  // Create the map once.
  useEffect(() => {
    const el = mapEl.current;
    if (!el) return;
    const map = L.map(el, {
      zoomControl: true,
      scrollWheelZoom: false,
      attributionControl: true,
      keyboard: false,
      worldCopyJump: true,
    }).setView([21.2, 72.9], 7);
    map.attributionControl.setPrefix(false);
    mapRef.current = map;

    const resize = () => map.invalidateSize();
    const observer = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(resize) : null;
    observer?.observe(el);
    window.addEventListener('resize', resize);
    const timer = window.setTimeout(resize, 140);

    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('resize', resize);
      observer?.disconnect();
      map.remove();
      mapRef.current = null;
      routeLayerRef.current = null;
      trainMarkerRef.current = null;
      deviceMarkerRef.current = null;
    };
  }, []);

  // Base tiles follow the app theme and selected map style.
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const cfg = TILE_CONFIGS[activeTileConfigKey];
    const layer = L.tileLayer(cfg.url, {
      attribution: cfg.attribution,
      subdomains: cfg.subdomains ?? 'abc',
      maxZoom: 19,
    }).addTo(map);
    let errors = 0;
    setTileError(false);
    layer.on('tileerror', () => {
      errors += 1;
      if (errors >= 3) setTileError(true);
    });
    layer.on('tileload', () => setTileError(false));
    return () => {
      layer.remove();
    };
  }, [activeTileConfigKey, tileRetryKey]);

  // Route line + station markers.
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    if (routeLayerRef.current) {
      routeLayerRef.current.remove();
    }
    const group = L.layerGroup().addTo(map);

    // Unselected / alternate corridor segments: dashed.
    L.polyline(
      CORRIDOR.map((station) => [station.lat, station.lng] as LatLngTuple),
      {
        color: mapStyle === 'satellite' ? '#CBD5E1' : resolvedTheme === 'dark' ? '#7f93b4' : '#8596ab',
        weight: 3,
        opacity: mapStyle === 'satellite' ? 0.8 : 0.6,
        dashArray: '5 6',
        lineCap: 'round',
      }
    ).addTo(group);

    // Soft halo under the active line for clarity (brighter on satellite).
    L.polyline(routeLatLngs, {
      color: mapStyle === 'satellite' ? '#FFFFFF' : routeColor,
      weight: mapStyle === 'satellite' ? 10 : 12,
      opacity: mapStyle === 'satellite' ? 0.45 : 0.14,
      lineCap: 'round',
    }).addTo(group);

    // Selected journey rail segments: solid.
    const activeLine = L.polyline(routeLatLngs, {
      color: routeColor,
      weight: 5,
      opacity: 0.96,
      lineCap: 'round',
      lineJoin: 'round',
    }).addTo(group);

    const start = Math.min(originIndex, destinationIndex);
    const end = Math.max(originIndex, destinationIndex);
    CORRIDOR.slice(start, end + 1).forEach((station) => {
      const isOrigin = station.code === originCode;
      const isDestination = station.code === destinationCode;
      const isTransfer = transferLeg?.from === station.code;
      const name = translateStation(lang, station.code);
      const time = isOrigin ? effectiveDep : isDestination ? addMinutesToTime(effectiveArr, delayMinutes) : '';
      const marker = L.marker([station.lat, station.lng], {
        icon: stationIcon(
          isOrigin || isDestination ? 'is-endpoint' : isTransfer ? 'is-transfer' : 'is-stop',
          `${name}${time ? `, ${time}` : ''}`
        ),
        zIndexOffset: isOrigin || isDestination ? 500 : isTransfer ? 350 : 100,
        keyboard: false,
      }).addTo(group);
      const roleTag = isOrigin
        ? '<small>Boarding</small>'
        : isDestination
          ? '<small>Destination</small>'
          : isTransfer
            ? '<small>Transfer station</small>'
            : '';
      marker.bindPopup(
        `<div class="rm-popup"><strong>${name} (${station.code})</strong>${
          time ? `<span class="rm-popup-time">${time}</span>` : '<span class="rm-popup-time">Corridor station</span>'
        }<span class="rm-popup-accuracy">${station.accuracy === 'surveyed' ? 'Surveyed pin' : 'Approx. station-area pin'}</span>${roleTag}</div>`,
        { closeButton: false, offset: [0, -4] }
      );
    });

    if (routeLatLngs.length > 1) {
      const bounds = activeLine.getBounds();
      activeBoundsRef.current = bounds;
      map.fitBounds(bounds, { padding: [34, 34], maxZoom: 9, animate: false });
    }

    routeLayerRef.current = group;
    return () => {
      group.remove();
    };
  }, [
    routeLatLngs,
    originIndex,
    destinationIndex,
    originCode,
    destinationCode,
    lang,
    effectiveDep,
    effectiveArr,
    delayMinutes,
    resolvedTheme,
    mapStyle,
    routeColor,
    hasBulletLeg,
  ]);

  // Animated train marker.
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    if (trainMarkerRef.current) trainMarkerRef.current.remove();
    const marker = L.marker(trainLatLng, {
      icon: L.divIcon({
        className: 'rm-train-wrap',
        html: TRAIN_ICON_HTML,
        iconSize: [38, 38],
        iconAnchor: [19, 19],
      }),
      zIndexOffset: 900,
      interactive: false,
      keyboard: false,
    }).addTo(map);
    trainMarkerRef.current = marker;
    return () => {
      marker.remove();
      trainMarkerRef.current = null;
    };
  }, [trainLatLng]);

  // Device position (ONLY on explicit user request, with landmark fallback).
  const [devicePos, setDevicePos] = useState<{
    lat: number;
    lng: number;
    source: string;
    timestamp: string;
    label: string;
  } | null>(null);
  const [deviceError, setDeviceError] = useState('');
  const [selectedLandmarkId, setSelectedLandmarkId] = useState('boisar-east');

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    if (deviceMarkerRef.current) {
      deviceMarkerRef.current.remove();
      deviceMarkerRef.current = null;
    }
    if (!devicePos) return;
    const marker = L.marker([devicePos.lat, devicePos.lng], {
      icon: L.divIcon({
        className: 'rm-device-wrap',
        html: DEVICE_ICON_HTML,
        iconSize: [30, 30],
        iconAnchor: [15, 15],
      }),
      zIndexOffset: 700,
      keyboard: false,
    }).addTo(map);
    marker.bindPopup(`<div class="rm-popup"><strong>${devicePos.label}</strong><span class="rm-popup-time">${devicePos.source}</span></div>`, {
      closeButton: false,
    });
    deviceMarkerRef.current = marker;
    return () => {
      marker.remove();
      deviceMarkerRef.current = null;
    };
  }, [devicePos]);

  const requestDeviceLocation = () => {
    setDeviceError('');
    const nowTime = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setDeviceError('Browser geolocation unavailable. Select a station landmark below.');
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const lat = pos.coords?.latitude;
        const lng = pos.coords?.longitude;
        if (typeof lat !== 'number' || typeof lng !== 'number') {
          setDeviceError('Unable to read coordinates. Select a station landmark below.');
          return;
        }
        if (!isInsideCorridor(lat, lng)) {
          setDevicePos(null);
          setDeviceError(
            `Device GPS (${lat.toFixed(3)}, ${lng.toFixed(3)}) is outside the Mumbai–Ahmedabad corridor. No false snapping applied; choose a station landmark below if needed.`
          );
          return;
        }
        setDevicePos({
          lat,
          lng,
          source: 'Device GPS (approx.)',
          timestamp: nowTime,
          label: `GPS ${lat.toFixed(4)}, ${lng.toFixed(4)}`,
        });
      },
      () => {
        setDeviceError('Location permission declined. Use the landmark selector below.');
      },
      { timeout: 5000 }
    );
  };

  const fitRouteView = () => {
    const map = mapRef.current;
    if (!map || !activeBoundsRef.current) return;
    map.fitBounds(activeBoundsRef.current, { padding: [34, 34], maxZoom: 9, animate: false });
  };

  const applyLandmarkFallback = (id: string) => {
    setSelectedLandmarkId(id);
    const lm = LANDMARKS.find((l) => l.id === id);
    if (!lm) return;
    const nowTime = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
    setDevicePos({
      lat: lm.lat,
      lng: lm.lng,
      source: 'Selected landmark',
      timestamp: nowTime,
      label: lm.label,
    });
    setDeviceError('');
  };

  const dispSurat = addMinutesToTime(intermediateTime, delayMinutes);
  const dispArr = addMinutesToTime(effectiveArr, delayMinutes);

  return (
    <div className="route-map-card">
      <div className="route-map-status" role="status" aria-live="polite">
        <div className="route-status-pill">
          <span className="route-sim-dot" aria-hidden="true" />
          <strong>Simulated sample train · {effectiveService}</strong>
        </div>
        <div className="route-status-meta tabular">
          <span>Section: {currentSection}</span>
          {activeProgress < 1 && <span>Next stop: {nextStopLabel} ({nextStopEta})</span>}
          {delayMinutes > 0 && <span className="route-delay-badge">+{delayMinutes} min delay</span>}
        </div>
      </div>

      <div className="route-map-frame">
        <div
          ref={mapEl}
          className="route-map-live"
          role="application"
          aria-label={`Live corridor map from ${fromName} at ${effectiveDep} to ${toName} at ${dispArr}`}
          style={tileError ? { visibility: 'hidden' } : undefined}
        />
        {!tileError && (
          <>
            <span className="route-map-live-badge" aria-hidden="true">
              <span className="route-map-live-dot" />
              Live map
            </span>
            <div className="route-map-toolbar">
              <div className="route-map-style-switcher" role="group" aria-label="Map style">
                {(
                  [
                    { id: 'map', label: 'Map' },
                    { id: 'osm', label: 'OSM' },
                    { id: 'satellite', label: 'Satellite' },
                  ] as const
                ).map((option) => (
                  <button
                    key={option.id}
                    type="button"
                    className={`route-map-style-btn${mapStyle === option.id ? ' is-active' : ''}`}
                    aria-pressed={mapStyle === option.id}
                    onClick={() => {
                      setTileError(false);
                      setMapStyle(option.id);
                    }}
                  >
                    {option.label}
                  </button>
                ))}
              </div>
              <button
                type="button"
                className="route-map-fit-btn"
                onClick={fitRouteView}
                aria-label="Reset map view to selected route"
                title="Reset map view"
              >
                Fit route
              </button>
            </div>
          </>
        )}
        {tileError && (
          <div className="route-map-offline" role="region" aria-label="Offline corridor schematic">
            <div className="route-map-offline-bar">
              <span>Offline corridor schematic (Map tiles unavailable)</span>
              <button
                type="button"
                className="route-map-fit-btn is-inline"
                onClick={() => {
                  setTileError(false);
                  setTileRetryKey((k) => k + 1);
                }}
              >
                Retry tiles
              </button>
            </div>
            <svg
              viewBox="0 0 640 280"
              className="route-map-offline-svg"
              role="img"
              aria-label={`Offline schematic from ${fromName} to ${toName}`}
            >
              {(() => {
                const startIdx = Math.min(originIndex, destinationIndex);
                const endIdx = Math.max(originIndex, destinationIndex);
                const project = (s: StationGeo) => {
                  const x = 44 + ((s.lat - 19.0) / 4.2) * 552;
                  const y = 140 - (s.lng - 72.85) * 150;
                  return { x, y };
                };
                const allPts = CORRIDOR.map((s) => ({ ...s, ...project(s) }));
                const selectedPts = allPts.slice(startIdx, endIdx + 1);
                const orderedSelected = originIndex <= destinationIndex ? selectedPts : [...selectedPts].reverse();
                const trainPt =
                  orderedSelected.length >= 2
                    ? (() => {
                        const segs = orderedSelected.length - 1;
                        const scaled = activeProgress * segs;
                        const i = Math.min(segs - 1, Math.floor(scaled));
                        const frac = scaled - i;
                        return {
                          x: orderedSelected[i].x + (orderedSelected[i + 1].x - orderedSelected[i].x) * frac,
                          y: orderedSelected[i].y + (orderedSelected[i + 1].y - orderedSelected[i].y) * frac,
                        };
                      })()
                    : orderedSelected[0];

                return (
                  <>
                    <polyline
                      fill="none"
                      stroke="var(--border-strong, #B8C4D0)"
                      strokeWidth="3"
                      strokeDasharray="6 6"
                      points={allPts.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ')}
                    />
                    <polyline
                      fill="none"
                      stroke={routeColor}
                      strokeWidth="5"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      points={selectedPts.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ')}
                    />
                    {allPts.map((p, idx) => {
                      const isEndpoint = p.code === originCode || p.code === destinationCode;
                      const isTransfer = transferLeg?.from === p.code;
                      const inRoute = idx >= startIdx && idx <= endIdx;
                      const labelDy = idx % 2 === 0 ? -14 : 20;
                      return (
                        <g key={p.code}>
                          <circle
                            cx={p.x}
                            cy={p.y}
                            r={isEndpoint ? 7 : isTransfer ? 6 : 4.5}
                            fill={isEndpoint ? 'var(--brand-amber, #A85D12)' : inRoute ? 'var(--panel, #fff)' : 'var(--bg-soft, #EDF1F6)'}
                            stroke={isEndpoint ? 'var(--navy, #10243B)' : inRoute ? routeColor : 'var(--muted, #53657B)'}
                            strokeWidth={isEndpoint ? 2.5 : 2}
                          />
                          <text
                            x={p.x}
                            y={p.y + labelDy}
                            textAnchor="middle"
                            fontSize={isEndpoint || isTransfer ? '11' : '9.5'}
                            fontWeight={isEndpoint || isTransfer ? '700' : '500'}
                            fill="currentColor"
                          >
                            {p.code}
                          </text>
                        </g>
                      );
                    })}
                    {trainPt && (
                      <g transform={`translate(${trainPt.x.toFixed(1)}, ${trainPt.y.toFixed(1)})`}>
                        <circle cx="0" cy="0" r="14" fill="#FFFFFF" stroke="#10243B" strokeWidth="2" />
                        <g transform="translate(-12, -12) scale(0.667)">
                          <path
                            d="M3 20C5 13.5 11.5 11 20.5 11H26C30.2 11 33.4 14.8 34.4 19.3C34.7 20.6 33.7 21.8 32.2 21.8H4.5C3.4 21.8 2.7 21 3 20Z"
                            fill="#FFFFFF"
                            stroke="#10243B"
                            strokeWidth="1.5"
                            strokeLinejoin="round"
                          />
                          <path
                            d="M23.5 12.6H27.3C29.6 12.6 31.5 14.3 32.3 16.5H25.7C24.5 16.5 23.7 15.6 23.5 12.6Z"
                            fill="#10243B"
                          />
                          <path
                            d="M3.7 18.9H25C28.1 18.9 30.8 17.8 33 17.8L33.6 19.4C31 19.8 28.2 20.7 25 20.7H3.5Z"
                            fill="#0756C9"
                          />
                          <rect x="7" y="13.8" width="3.4" height="2.6" rx="0.8" fill="#10243B" />
                          <rect x="12" y="13.8" width="3.4" height="2.6" rx="0.8" fill="#10243B" />
                          <rect x="17" y="13.8" width="3.4" height="2.6" rx="0.8" fill="#10243B" />
                          <line x1="2.5" y1="24.5" x2="33.5" y2="24.5" stroke="#10243B" strokeWidth="1.5" strokeLinecap="round" />
                        </g>
                      </g>
                    )}
                  </>
                );
              })()}
            </svg>
            <div className="route-map-offline-caption">
              <span>Approx. station-area corridor schematic · {fromName} ({effectiveDep}) → {toName} ({dispArr})</span>
            </div>
          </div>
        )}
      </div>

      <div className="route-legend">
        <span>{tileError ? 'Offline SVG schematic' : `Live corridor · ${activeTileLabel} · Approx. pins`}</span>
        <span className="route-legend-items">
          <span className="corridor-legend-rail">Corridor (dashed)</span>
          <span className="corridor-legend-bullet">Selected (solid)</span>
          <span className="corridor-legend-train">Sample train</span>
          {devicePos && <span className="corridor-legend-device">{devicePos.source}</span>}
        </span>
      </div>

      {interactive && (
        <div className="route-controls" aria-label="Sample train quick jumps">
          {[
            { name: fromName, time: effectiveDep, progress: 0 },
            ...(viaSurat ? [{ name: suratName, time: dispSurat, progress: 0.5 }] : []),
            { name: toName, time: dispArr, progress: 1 },
          ].map((jump) => (
            <button
              key={jump.progress}
              type="button"
              className="btn-outline route-jump-btn"
              onClick={() => {
                setPlaying(false);
                setManualProgress(jump.progress);
              }}
            >
              {jump.name} · {jump.time}
            </button>
          ))}
          <button
            type="button"
            className="btn-ghost route-jump-btn"
            onClick={() => {
              if (activeProgress >= 1) setManualProgress(0);
              setPlaying((p) => !p);
            }}
          >
            {playing ? 'Pause' : 'Play sample'}
          </button>
        </div>
      )}

      {showDeviceOption && (
        <div className="route-device-bar">
          <div className="route-device-actions">
            <button type="button" className="btn-outline" onClick={requestDeviceLocation}>
              Show my location
            </button>
            <label className="route-landmark-label">
              <span className="sr-only">Station landmark fallback</span>
              <select
                value={selectedLandmarkId}
                onChange={(e) => applyLandmarkFallback(e.target.value)}
                aria-label="Select station landmark"
              >
                {LANDMARKS.map((lm) => (
                  <option key={lm.id} value={lm.id}>
                    Landmark: {lm.label}
                  </option>
                ))}
              </select>
            </label>
          </div>
          {devicePos && (
            <div className="route-device-meta" role="status">
              <span className="route-blue-dot" aria-hidden="true" />
              <span>
                {devicePos.source}: <strong>{devicePos.label}</strong> (updated {devicePos.timestamp})
              </span>
            </div>
          )}
          {deviceError && <div className="route-device-err">{deviceError}</div>}
        </div>
      )}

      <details className="route-itinerary-details">
        <summary>Accessible text itinerary</summary>
        <ol className="route-itinerary tabular">
          <li>
            <strong>First mile:</strong> {firstMileLabel}
          </li>
          <li>
            <strong>Depart {fromName}:</strong> {effectiveDep} on {effectiveService}
          </li>
          {viaSurat && <li><strong>Intermediate stop {suratName}:</strong> {dispSurat}</li>}
          {(viaSurat || transferLeg || transferLabel) && <li>{computedTransfer}</li>}
          <li>
            <strong>Arrive {toName}:</strong> {dispArr}
            {delayMinutes > 0 ? ` (includes +${delayMinutes} min delay)` : ''}
          </li>
          <li>
            <strong>Last mile:</strong> {lastMileLabel}
          </li>
        </ol>
      </details>
    </div>
  );
}
