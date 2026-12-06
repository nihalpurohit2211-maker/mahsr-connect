'use strict';

/*
 * Station graph routing engine.
 *
 * Runs Dijkstra over validated station schematics from data/stations/index.js.
 * Honors step-free requirements, closed edges, lift outages, and floor
 * transitions. Never silently rewrites an unknown target to the concourse.
 */

const {
  getStation,
  normalizePlatformId,
  getZoneForCoach,
  validateStation,
} = require('../../data/stations');

function toSet(value) {
  if (!value) return new Set();
  if (value instanceof Set) return value;
  if (Array.isArray(value)) return new Set(value.map(String));
  return new Set();
}

function isEdgeManuallyClosed(edge, closedEdgesSet, bidirectional) {
  if (!closedEdgesSet || closedEdgesSet.size === 0) return false;
  const forward = `${edge.from}->${edge.to}`;
  const reverse = `${edge.to}->${edge.from}`;
  if (closedEdgesSet.has(forward)) return true;
  if (bidirectional && closedEdgesSet.has(reverse)) return true;
  return false;
}

function buildAdjacency(station, options = {}) {
  const {
    stepFree = true,
    liftClosed = false,
    closedNodes = null,
    closedEdges = null,
    bidirectional = station.bidirectional !== false,
  } = options;

  const closedNodesSet = toSet(closedNodes);
  const closedEdgesSet = toSet(closedEdges);
  const nodeMap = new Map(station.nodes.map((n) => [n.id, n]));
  const adj = new Map();
  for (const node of station.nodes) {
    adj.set(node.id, []);
  }

  for (const edge of station.edges) {
    if (edge.closed === true) continue;
    if (closedNodesSet.has(edge.from) || closedNodesSet.has(edge.to)) continue;
    if (isEdgeManuallyClosed(edge, closedEdgesSet, bidirectional)) continue;

    const fromNode = nodeMap.get(edge.from);
    const toNode = nodeMap.get(edge.to);
    if (!fromNode || !toNode) continue;

    if (stepFree) {
      if (!edge.stepFree) continue;
      if (fromNode.accessibilityStatus === 'unavailable' || toNode.accessibilityStatus === 'unavailable') {
        continue;
      }
    }

    if (liftClosed) {
      if (edge.kind === 'lift' || fromNode.type === 'lift' || toNode.type === 'lift') {
        continue;
      }
    }

    adj.get(edge.from).push({ to: edge.to, edge });
    if (bidirectional) {
      adj.get(edge.to).push({ to: edge.from, edge });
    }
  }

  return { adj, nodeMap, closedNodesSet };
}

function runDijkstra(adj, startNode, targetNode, closedNodesSet) {
  if (!adj.has(startNode) || !adj.has(targetNode)) return null;
  if (closedNodesSet.has(startNode) || closedNodesSet.has(targetNode)) return null;

  const dist = new Map();
  const prevNode = new Map();
  const prevEdge = new Map();
  const visited = new Set();

  for (const id of adj.keys()) {
    dist.set(id, Infinity);
  }
  dist.set(startNode, 0);

  while (true) {
    let u = null;
    let best = Infinity;
    for (const [id, d] of dist.entries()) {
      if (visited.has(id)) continue;
      if (d < best || (d === best && d < Infinity && u !== null && id < u)) {
        best = d;
        u = id;
      }
    }

    if (u === null || best === Infinity || u === targetNode) break;
    visited.add(u);

    const neighbors = adj.get(u) || [];
    for (const { to, edge } of neighbors) {
      if (visited.has(to)) continue;
      const alt = best + edge.minutes;
      const curBest = dist.get(to);
      if (alt < curBest || (alt === curBest && prevNode.get(to) && u < prevNode.get(to))) {
        dist.set(to, alt);
        prevNode.set(to, u);
        prevEdge.set(to, edge);
      }
    }
  }

  const totalMinutes = dist.get(targetNode);
  if (!Number.isFinite(totalMinutes)) return null;

  const pathNodes = [];
  const pathEdges = [];
  let cur = targetNode;
  while (cur) {
    pathNodes.unshift(cur);
    const edge = prevEdge.get(cur);
    if (edge) pathEdges.unshift(edge);
    cur = prevNode.get(cur);
  }

  return { pathNodes, pathEdges, totalMinutes };
}

function resolveTargetNode(station, options = {}) {
  if (!station) return { targetNode: null, resolvedZone: null, resolvedPlatform: null };

  if (options.targetNode !== undefined && options.targetNode !== null) {
    const explicit = String(options.targetNode).trim();
    return {
      targetNode: explicit || null,
      resolvedZone: null,
      resolvedPlatform: null,
    };
  }

  if (options.poiId) {
    const poi = (station.pois || []).find((p) => p.id === String(options.poiId));
    return {
      targetNode: poi ? poi.node : null,
      resolvedZone: null,
      resolvedPlatform: null,
    };
  }

  if (options.platform !== undefined && options.platform !== null) {
    const normPlatform = normalizePlatformId(options.platform);
    if (!normPlatform) {
      return { targetNode: null, resolvedZone: null, resolvedPlatform: null };
    }

    let resolvedZone = options.zone ? String(options.zone).trim().toUpperCase() : null;
    if (!resolvedZone && options.coachId) {
      resolvedZone = getZoneForCoach(station, normPlatform, String(options.coachId).trim());
      if (!resolvedZone) {
        return { targetNode: null, resolvedZone: null, resolvedPlatform: normPlatform };
      }
    }

    if (resolvedZone) {
      const match = station.nodes.find(
        (n) => n.type === 'platform' && n.platform === normPlatform && n.zone === resolvedZone
      );
      return {
        targetNode: match ? match.id : null,
        resolvedZone,
        resolvedPlatform: normPlatform,
      };
    }

    const platformOnlyMatch = station.nodes.find(
      (n) => n.type === 'platform' && n.platform === normPlatform && !n.zone
    ) || station.nodes.find(
      (n) => n.type === 'platform' && n.platform === normPlatform
    );

    return {
      targetNode: platformOnlyMatch ? platformOnlyMatch.id : null,
      resolvedZone: platformOnlyMatch && platformOnlyMatch.zone ? platformOnlyMatch.zone : null,
      resolvedPlatform: normPlatform,
    };
  }

  return { targetNode: null, resolvedZone: null, resolvedPlatform: null };
}

function formatStepText(step) {
  const distParts = [`${step.minutes} min`];
  if (typeof step.meters === 'number') {
    distParts.push(`${step.meters} m`);
  }
  const metrics = distParts.join(', ');

  if (step.floorChanged) {
    const modeLabel = step.kind === 'lift'
      ? 'Take lift'
      : step.kind === 'escalator'
        ? 'Take escalator'
        : 'Take stairs';
    const stepNote = step.stepFree ? '' : ', not step-free';
    return `${modeLabel} from ${step.fromFloorLabel} to ${step.toFloorLabel} (${metrics}${stepNote}).`;
  }

  if (step.kind === 'gate') {
    return `Pass through ${step.toLabel} (${metrics}).`;
  }
  if (step.kind === 'platform') {
    return `Continue along platform to ${step.toLabel} (${metrics}).`;
  }
  const stepNote = step.stepFree ? '' : ' (not step-free)';
  return `Walk from ${step.fromLabel} to ${step.toLabel} (${metrics})${stepNote}.`;
}

function buildRouteDetails(station, pathNodes, pathEdges) {
  const nodeMap = new Map(station.nodes.map((n) => [n.id, n]));
  const floorMap = new Map(station.floors.map((f) => [f.id, f]));

  const steps = [];
  const floorTransitions = [];
  let totalMeters = 0;
  let hasMeters = false;

  for (let i = 0; i < pathEdges.length; i += 1) {
    const fromId = pathNodes[i];
    const toId = pathNodes[i + 1];
    const edge = pathEdges[i];
    const fromNode = nodeMap.get(fromId);
    const toNode = nodeMap.get(toId);
    const fromFloor = fromNode.floor;
    const toFloor = toNode.floor;
    const floorChanged = fromFloor !== toFloor;
    const fromFloorObj = floorMap.get(fromFloor);
    const toFloorObj = floorMap.get(toFloor);

    if (typeof edge.meters === 'number') {
      totalMeters += edge.meters;
      hasMeters = true;
    }

    const step = {
      index: i + 1,
      from: fromId,
      to: toId,
      fromLabel: fromNode.label,
      toLabel: toNode.label,
      fromFloor,
      toFloor,
      fromFloorLabel: fromFloorObj ? fromFloorObj.label : fromFloor,
      toFloorLabel: toFloorObj ? toFloorObj.label : toFloor,
      floorChanged,
      kind: edge.kind,
      minutes: edge.minutes,
      meters: typeof edge.meters === 'number' ? edge.meters : null,
      stepFree: edge.stepFree,
      text: '',
      instruction: '',
      floor: toFloor || fromFloor,
      nodeId: toId,
    };
    step.text = formatStepText(step);
    step.instruction = step.text;
    steps.push(step);

    if (floorChanged) {
      floorTransitions.push({
        fromFloor,
        toFloor,
        fromFloorLabel: step.fromFloorLabel,
        toFloorLabel: step.toFloorLabel,
        viaNode: fromId,
        via: step.toLabel || edge.kind || 'transition',
        toNode: toId,
        kind: edge.kind,
        minutes: edge.minutes,
      });
    }
  }

  const floorsTraversed = [];
  for (const id of pathNodes) {
    const node = nodeMap.get(id);
    if (node && !floorsTraversed.includes(node.floor)) {
      floorsTraversed.push(node.floor);
    }
  }

  const coordinates = pathNodes.map((id) => {
    const n = nodeMap.get(id);
    return {
      id: n.id,
      floor: n.floor,
      x: n.x,
      y: n.y,
      label: n.label,
      type: n.type,
      accessibilityStatus: n.accessibilityStatus,
    };
  });

  const instructions = steps.length > 0
    ? steps.map((s) => s.text)
    : [`You are already at ${nodeMap.get(pathNodes[0]).label}.`];

  return {
    steps,
    floorTransitions,
    floorsTraversed,
    totalMeters: hasMeters ? totalMeters : null,
    coordinates,
    instructions,
  };
}

function computeHelpOptions(station, startNode, adj, closedNodesSet, nodeMap) {
  const helpIds = new Set();
  for (const node of station.nodes) {
    if (node.type === 'help') helpIds.add(node.id);
  }
  for (const poi of station.pois || []) {
    if (poi.type === 'help' && nodeMap.has(poi.node)) helpIds.add(poi.node);
  }

  const canRouteFromStart = startNode && nodeMap.has(startNode) && !closedNodesSet.has(startNode);
  const options = [];

  for (const helpId of helpIds) {
    const node = nodeMap.get(helpId);
    if (!canRouteFromStart) {
      options.push({
        id: helpId,
        label: node.label,
        floor: node.floor,
        reachable: false,
        minutes: null,
        nodes: [],
        coordinates: [],
      });
      continue;
    }

    const res = runDijkstra(adj, startNode, helpId, closedNodesSet);
    if (res) {
      options.push({
        id: helpId,
        label: node.label,
        floor: node.floor,
        reachable: true,
        minutes: res.totalMinutes,
        nodes: res.pathNodes,
        coordinates: res.pathNodes.map((id) => {
          const n = nodeMap.get(id);
          return {
            id: n.id,
            floor: n.floor,
            x: n.x,
            y: n.y,
            label: n.label,
            type: n.type,
            accessibilityStatus: n.accessibilityStatus,
          };
        }),
      });
    } else {
      options.push({
        id: helpId,
        label: node.label,
        floor: node.floor,
        reachable: false,
        minutes: null,
        nodes: [],
        coordinates: [],
      });
    }
  }

  options.sort((a, b) => {
    if (a.reachable !== b.reachable) return a.reachable ? -1 : 1;
    if (a.reachable && b.reachable && a.minutes !== b.minutes) return a.minutes - b.minutes;
    return a.id.localeCompare(b.id);
  });

  return options;
}

function computeStationRoute(options = {}) {
  const station = options.station || getStation(options.stationId || 'BSR');
  if (!station) {
    return {
      ok: false,
      reachable: false,
      requiresAssistance: true,
      error: `Unknown station "${options.stationId}"`,
      stationId: options.stationId || null,
      stepFree: options.stepFree !== false,
      liftClosed: Boolean(options.liftClosed),
      startNode: options.startNode || null,
      targetNode: options.targetNode || null,
      nodes: [],
      edges: [],
      steps: [],
      floorsTraversed: [],
      floorTransitions: [],
      totalMinutes: null,
      totalMeters: null,
      coordinates: [],
      instructions: ['Station layout is unavailable. Please contact station staff for assistance.'],
      helpOptions: [],
    };
  }

  const validation = validateStation(station);
  if (!validation.ok) {
    return {
      ok: false,
      reachable: false,
      requiresAssistance: true,
      error: `Invalid station graph for ${station.id}: ${validation.errors.join('; ')}`,
      stationId: station.id,
      stationName: station.name,
      network: station.network,
      provenance: station.provenance,
      stepFree: options.stepFree !== false,
      liftClosed: Boolean(options.liftClosed),
      startNode: options.startNode || null,
      targetNode: options.targetNode || null,
      nodes: [],
      edges: [],
      steps: [],
      floorsTraversed: [],
      floorTransitions: [],
      totalMinutes: null,
      totalMeters: null,
      coordinates: [],
      instructions: ['Station graph validation failed. Please contact station staff for assistance.'],
      helpOptions: [],
    };
  }

  const stepFree = options.stepFree !== false;
  const liftClosed = Boolean(options.liftClosed);
  const { adj, nodeMap, closedNodesSet } = buildAdjacency(station, {
    stepFree,
    liftClosed,
    closedNodes: options.closedNodes,
    closedEdges: options.closedEdges,
    bidirectional: options.bidirectional,
  });

  const defaultStart = station.entrances && station.entrances[0] ? station.entrances[0].node : null;
  const startNode = options.startNode !== undefined && options.startNode !== null
    ? String(options.startNode).trim()
    : defaultStart;

  const { targetNode, resolvedPlatform, resolvedZone } = resolveTargetNode(station, options);
  const invalidStart = !startNode || !nodeMap.has(startNode);
  const invalidTarget = !targetNode || !nodeMap.has(targetNode);

  if (invalidStart || invalidTarget) {
    const helpOptions = computeHelpOptions(station, invalidStart ? null : startNode, adj, closedNodesSet, nodeMap);
    const reasons = [];
    if (invalidStart) reasons.push(`unknown start node "${options.startNode || startNode || ''}"`);
    if (invalidTarget) {
      const targetDesc = options.targetNode || `${resolvedPlatform || options.platform || ''}${resolvedZone || options.zone || ''}`;
      reasons.push(`unknown target "${targetDesc}"`);
    }
    const reachableHelp = helpOptions.find((h) => h.reachable);
    const instructions = [
      `Unable to compute route (${reasons.join(' and ')}).`,
      reachableHelp
        ? `Proceed to ${reachableHelp.label} (${reachableHelp.minutes} min) for station assistance.`
        : 'Please contact station staff or the Help Desk for assistance.',
    ];

    return {
      ok: true,
      reachable: false,
      requiresAssistance: true,
      invalidStart,
      invalidTarget,
      stationId: station.id,
      stationName: station.name,
      network: station.network,
      provenance: station.provenance,
      stepFree,
      liftClosed,
      startNode: startNode || null,
      targetNode: targetNode || null,
      resolvedPlatform,
      resolvedZone,
      nodes: [],
      edges: [],
      steps: [],
      floorsTraversed: [],
      floorTransitions: [],
      totalMinutes: null,
      totalMeters: null,
      coordinates: [],
      instructions,
      helpOptions,
    };
  }

  const result = runDijkstra(adj, startNode, targetNode, closedNodesSet);
  if (!result) {
    const helpOptions = computeHelpOptions(station, startNode, adj, closedNodesSet, nodeMap);
    const reachableHelp = helpOptions.find((h) => h.reachable);
    const reason = liftClosed && stepFree
      ? 'Step-free route is unavailable because the lift is closed.'
      : 'No accessible route is available under the current station constraints.';
    const instructions = [
      reason,
      reachableHelp
        ? `Proceed to ${reachableHelp.label} (${reachableHelp.minutes} min) for station assistance.`
        : 'Please contact station staff for assistance.',
    ];

    return {
      ok: true,
      reachable: false,
      requiresAssistance: true,
      invalidStart: false,
      invalidTarget: false,
      stationId: station.id,
      stationName: station.name,
      network: station.network,
      provenance: station.provenance,
      stepFree,
      liftClosed,
      startNode,
      targetNode,
      resolvedPlatform,
      resolvedZone,
      nodes: [],
      edges: [],
      steps: [],
      floorsTraversed: [],
      floorTransitions: [],
      totalMinutes: null,
      totalMeters: null,
      coordinates: [],
      instructions,
      helpOptions,
    };
  }

  const details = buildRouteDetails(station, result.pathNodes, result.pathEdges);
  return {
    ok: true,
    reachable: true,
    requiresAssistance: false,
    invalidStart: false,
    invalidTarget: false,
    stationId: station.id,
    stationName: station.name,
    network: station.network,
    provenance: station.provenance,
    stepFree,
    liftClosed,
    startNode,
    targetNode,
    resolvedPlatform,
    resolvedZone,
    nodes: result.pathNodes,
    edges: result.pathEdges.map((e, i) => ({
      from: result.pathNodes[i],
      to: result.pathNodes[i + 1],
      minutes: e.minutes,
      meters: typeof e.meters === 'number' ? e.meters : null,
      stepFree: e.stepFree,
      kind: e.kind,
    })),
    steps: details.steps,
    floorsTraversed: details.floorsTraversed,
    floorTransitions: details.floorTransitions,
    totalMinutes: result.totalMinutes,
    totalMeters: details.totalMeters,
    coordinates: details.coordinates,
    instructions: details.instructions,
    helpOptions: [],
  };
}

module.exports = {
  computeStationRoute,
  resolveTargetNode,
};
