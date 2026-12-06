'use strict';

/*
 * Canonical station registry.
 *
 * A station record is deliberately data-only so the same geometry can drive the
 * router and a floor-aware SVG renderer. All five schematics are hypothetical
 * indoor layouts; provenance marks them as such. Mumbai Central (MMCT) is a
 * conventional-rail identity and is not an alias of Mumbai BKC (M).
 */

const bsr = require('./bsr');
const srt = require('./srt');
const m = require('./m');
const mmct = require('./mmct');
const adi = require('./adi');

const CANONICAL_IDS = ['BSR', 'SRT', 'M', 'MMCT', 'ADI'];

const StationRegistry = {
  BSR: bsr,
  SRT: srt,
  M: m,
  MMCT: mmct,
  ADI: adi,
};

const NETWORKS = new Set(['HSR', 'conventional']);
const PROVENANCE_STATUSES = new Set(['verified', 'schematic']);
const ACCESSIBILITY_STATUSES = new Set(['verified', 'unknown', 'unavailable']);
const EDGE_KINDS = new Set(['walk', 'lift', 'stairs', 'escalator', 'gate', 'platform']);
const SAME_FLOOR_KINDS = new Set(['walk', 'gate', 'platform']);

function isFiniteNumber(value) {
  return typeof value === 'number' && Number.isFinite(value);
}

function parseViewBox(viewBox) {
  if (typeof viewBox !== 'string') return null;
  const parts = viewBox.trim().split(/\s+/).map(Number);
  if (parts.length !== 4 || parts.some((n) => !Number.isFinite(n))) return null;
  const [minX, minY, width, height] = parts;
  if (width <= 0 || height <= 0) return null;
  return { minX, minY, width, height, maxX: minX + width, maxY: minY + height };
}

function validateStation(station) {
  const errors = [];

  if (!station || typeof station !== 'object') {
    return { ok: false, errors: ['station record must be an object'] };
  }

  const required = [
    'id', 'name', 'network', 'provenance', 'geo', 'floors', 'nodes', 'edges',
    'pois', 'entrances', 'platforms',
  ];
  for (const key of required) {
    if (!(key in station)) errors.push(`missing required field "${key}"`);
  }
  if (errors.length > 0) return { ok: false, errors };

  if (typeof station.id !== 'string' || !/^[A-Z][A-Z0-9]*$/.test(station.id)) {
    errors.push(`invalid station id "${station.id}"`);
  }
  if (typeof station.name !== 'string' || station.name.trim() === '') {
    errors.push('name must be a non-empty string');
  }
  if (!NETWORKS.has(station.network)) {
    errors.push(`invalid network "${station.network}"`);
  }
  if (!station.provenance || !PROVENANCE_STATUSES.has(station.provenance.status)) {
    errors.push('provenance.status must be "verified" or "schematic"');
  }
  if (!station.provenance || typeof station.provenance.source !== 'string' || station.provenance.source.trim() === '') {
    errors.push('provenance.source must be a non-empty string');
  }
  if (!station.geo || !isFiniteNumber(station.geo.lat) || !isFiniteNumber(station.geo.lng)) {
    errors.push('geo.lat and geo.lng must be finite numbers');
  } else {
    if (station.geo.lat < -90 || station.geo.lat > 90) errors.push('geo.lat outside [-90, 90]');
    if (station.geo.lng < -180 || station.geo.lng > 180) errors.push('geo.lng outside [-180, 180]');
    if (station.geo.accuracy !== undefined && (!isFiniteNumber(station.geo.accuracy) || station.geo.accuracy < 0)) {
      errors.push('geo.accuracy must be a non-negative number');
    }
    if (typeof station.geo.status !== 'string' || station.geo.status.trim() === '') {
      errors.push('geo.status must be a non-empty string');
    }
  }

  // Floors: unique IDs, valid viewBox rectangles.
  const floors = new Map();
  if (!Array.isArray(station.floors) || station.floors.length === 0) {
    errors.push('floors must be a non-empty array');
  } else {
    for (const floor of station.floors) {
      if (!floor || typeof floor.id !== 'string' || floor.id.trim() === '') {
        errors.push('floor id must be a non-empty string');
        continue;
      }
      if (floors.has(floor.id)) errors.push(`duplicate floor id "${floor.id}"`);
      const box = parseViewBox(floor.viewBox);
      if (!box) errors.push(`floor "${floor.id}" has invalid viewBox "${floor.viewBox}"`);
      if (typeof floor.label !== 'string' || floor.label.trim() === '') {
        errors.push(`floor "${floor.id}" label must be non-empty`);
      }
      floors.set(floor.id, box);
    }
  }

  // Nodes: unique IDs, known floors, coordinates inside the floor viewBox.
  const nodes = new Map();
  if (!Array.isArray(station.nodes) || station.nodes.length === 0) {
    errors.push('nodes must be a non-empty array');
  } else {
    for (const node of station.nodes) {
      if (!node || typeof node.id !== 'string' || node.id.trim() === '') {
        errors.push('node id must be a non-empty string');
        continue;
      }
      if (nodes.has(node.id)) errors.push(`duplicate node id "${node.id}"`);
      nodes.set(node.id, node);
      if (!floors.has(node.floor)) {
        errors.push(`node "${node.id}" references unknown floor "${node.floor}"`);
      } else {
        const box = floors.get(node.floor);
        if (!isFiniteNumber(node.x) || !isFiniteNumber(node.y)) {
          errors.push(`node "${node.id}" x/y must be finite numbers`);
        } else if (box && (node.x < box.minX || node.x > box.maxX || node.y < box.minY || node.y > box.maxY)) {
          errors.push(`node "${node.id}" (${node.x},${node.y}) outside floor "${node.floor}" viewBox`);
        }
      }
      if (typeof node.label !== 'string' || node.label.trim() === '') {
        errors.push(`node "${node.id}" label must be non-empty`);
      }
      if (typeof node.type !== 'string' || node.type.trim() === '') {
        errors.push(`node "${node.id}" type must be non-empty`);
      }
      if (!ACCESSIBILITY_STATUSES.has(node.accessibilityStatus)) {
        errors.push(`node "${node.id}" accessibilityStatus must be verified, unknown or unavailable`);
      }
    }
  }

  // Edges: known endpoints, non-negative weights, valid floor transitions.
  if (!Array.isArray(station.edges) || station.edges.length === 0) {
    errors.push('edges must be a non-empty array');
  } else {
    const seenPairs = new Set();
    for (let i = 0; i < station.edges.length; i += 1) {
      const edge = station.edges[i];
      const at = `edge[${i}]`;
      if (!edge || typeof edge !== 'object') {
        errors.push(`${at} must be an object`);
        continue;
      }
      if (typeof edge.from !== 'string' || !nodes.has(edge.from)) {
        errors.push(`${at} from "${edge.from}" is not a known node`);
      }
      if (typeof edge.to !== 'string' || !nodes.has(edge.to)) {
        errors.push(`${at} to "${edge.to}" is not a known node`);
      }
      if (edge.from === edge.to) errors.push(`${at} cannot connect a node to itself`);
      if (!isFiniteNumber(edge.minutes) || edge.minutes < 0) {
        errors.push(`${at} minutes must be a non-negative number`);
      }
      if (edge.meters !== undefined && (!isFiniteNumber(edge.meters) || edge.meters < 0)) {
        errors.push(`${at} meters must be a non-negative number when present`);
      }
      if (typeof edge.stepFree !== 'boolean') {
        errors.push(`${at} stepFree must be boolean`);
      }
      if (!EDGE_KINDS.has(edge.kind)) {
        errors.push(`${at} has invalid kind "${edge.kind}"`);
      }
      if (edge.closed !== undefined && typeof edge.closed !== 'boolean') {
        errors.push(`${at} closed must be boolean when present`);
      }
      if ((edge.kind === 'stairs' || edge.kind === 'escalator') && edge.stepFree === true) {
        errors.push(`${at} ${edge.kind} cannot be marked step-free`);
      }

      const fromNode = nodes.get(edge.from);
      const toNode = nodes.get(edge.to);
      if (fromNode && toNode && floors.has(fromNode.floor) && floors.has(toNode.floor)) {
        if (SAME_FLOOR_KINDS.has(edge.kind) && fromNode.floor !== toNode.floor) {
          errors.push(`${at} ${edge.kind} must stay on one floor (${fromNode.floor} -> ${toNode.floor})`);
        }
        if ((edge.kind === 'lift' || edge.kind === 'stairs' || edge.kind === 'escalator') && fromNode.floor === toNode.floor) {
          errors.push(`${at} ${edge.kind} must change floors (${fromNode.floor} -> ${toNode.floor})`);
        }
      }

      if (typeof edge.from === 'string' && typeof edge.to === 'string') {
        const pair = [edge.from, edge.to].sort().join('|');
        if (seenPairs.has(pair)) errors.push(`${at} duplicates an existing edge pair ${pair}`);
        seenPairs.add(pair);
      }
    }
  }

  // Platforms: zones and coach order must agree.
  if (!Array.isArray(station.platforms) || station.platforms.length === 0) {
    errors.push('platforms must be a non-empty array');
  } else {
    const platformIds = new Set();
    for (const platform of station.platforms) {
      if (!platform || typeof platform.id !== 'string' || platform.id.trim() === '') {
        errors.push('platform id must be a non-empty string');
        continue;
      }
      if (platformIds.has(platform.id)) errors.push(`duplicate platform id "${platform.id}"`);
      platformIds.add(platform.id);
      if (!Array.isArray(platform.zones) || platform.zones.length === 0) {
        errors.push(`platform "${platform.id}" zones must be a non-empty array`);
      }
      if (!Array.isArray(platform.coachOrder) || platform.coachOrder.length === 0) {
        errors.push(`platform "${platform.id}" coachOrder must be a non-empty array`);
      }
      if (Array.isArray(platform.zones) && new Set(platform.zones).size !== platform.zones.length) {
        errors.push(`platform "${platform.id}" has duplicate zones`);
      }
      if (Array.isArray(platform.coachOrder) && new Set(platform.coachOrder).size !== platform.coachOrder.length) {
        errors.push(`platform "${platform.id}" has duplicate coachOrder entries`);
      }
      if (Array.isArray(platform.zones) && Array.isArray(platform.coachOrder)
        && platform.zones.length !== platform.coachOrder.length) {
        errors.push(`platform "${platform.id}" zones and coachOrder lengths differ`);
      }
    }
  }

  // Platform nodes must reference a declared platform zone.
  for (const node of nodes.values()) {
    if (node.type !== 'platform' || node.platform === undefined || node.zone === undefined) continue;
    const platform = station.platforms.find((p) => p && p.id === node.platform);
    if (!platform) {
      errors.push(`platform node "${node.id}" references unknown platform "${node.platform}"`);
    } else if (!Array.isArray(platform.zones) || !platform.zones.includes(node.zone)) {
      errors.push(`platform node "${node.id}" zone "${node.zone}" not declared on ${platform.id}`);
    }
  }

  // POIs and entrances must point at real nodes.
  for (const key of ['pois', 'entrances']) {
    if (!Array.isArray(station[key])) {
      errors.push(`${key} must be an array`);
      continue;
    }
    const ids = new Set();
    for (const item of station[key]) {
      if (!item || typeof item.id !== 'string' || item.id.trim() === '') {
        errors.push(`${key} item id must be non-empty`);
        continue;
      }
      if (ids.has(item.id)) errors.push(`duplicate ${key} id "${item.id}"`);
      ids.add(item.id);
      if (!nodes.has(item.node)) errors.push(`${key} "${item.id}" references unknown node "${item.node}"`);
      if (typeof item.label !== 'string' || item.label.trim() === '') {
        errors.push(`${key} "${item.id}" label must be non-empty`);
      }
    }
  }

  return { ok: errors.length === 0, errors };
}

function validateRegistry(registry = StationRegistry) {
  const errors = [];
  if (!registry || typeof registry !== 'object') {
    return { ok: false, errors: ['station registry must be an object'] };
  }
  const keys = Object.keys(registry);
  if (keys.length !== CANONICAL_IDS.length) {
    errors.push(`expected ${CANONICAL_IDS.length} canonical stations, found ${keys.length}`);
  }
  const seen = new Set();
  for (const id of CANONICAL_IDS) {
    if (!registry[id]) errors.push(`missing canonical station "${id}"`);
  }
  for (const [key, station] of Object.entries(registry)) {
    if (!station || station.id !== key) {
      errors.push(`registry key "${key}" does not match station id "${station && station.id}"`);
    }
    if (seen.has(station && station.id)) errors.push(`duplicate station id "${station && station.id}"`);
    seen.add(station && station.id);
    const result = validateStation(station);
    for (const error of result.errors) errors.push(`${key}: ${error}`);
  }
  return { ok: errors.length === 0, errors };
}

function getStation(stationId) {
  if (typeof stationId !== 'string') return null;
  return StationRegistry[stationId.toUpperCase()] || null;
}

function normalizePlatformId(platform) {
  if (typeof platform === 'number' && Number.isInteger(platform) && platform > 0) {
    return `P${platform}`;
  }
  if (typeof platform !== 'string') return null;
  const value = platform.trim().toUpperCase();
  if (/^P\d+$/.test(value) || /^PF\d+$/.test(value)) return value;
  if (/^\d+$/.test(value)) return `P${value}`;
  return value || null;
}

function getPlatform(stationOrId, platform) {
  const station = typeof stationOrId === 'string' ? getStation(stationOrId) : stationOrId;
  if (!station || !Array.isArray(station.platforms)) return null;
  const id = normalizePlatformId(platform);
  if (!id) return null;
  return station.platforms.find((p) => p.id === id) || null;
}

function getZoneForCoach(stationOrId, platform, coachId) {
  const platformRecord = getPlatform(stationOrId, platform);
  if (!platformRecord || !Array.isArray(platformRecord.coachOrder)) return null;
  const index = platformRecord.coachOrder.indexOf(String(coachId));
  if (index < 0) return null;
  return platformRecord.zones[index] || null;
}

module.exports = {
  CANONICAL_IDS,
  StationRegistry,
  getStation,
  getPlatform,
  normalizePlatformId,
  getZoneForCoach,
  validateStation,
  validateRegistry,
};
