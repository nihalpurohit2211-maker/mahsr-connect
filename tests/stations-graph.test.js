'use strict';

const assert = require('assert');
const {
  CANONICAL_IDS,
  StationRegistry,
  getStation,
  getZoneForCoach,
  validateRegistry,
  validateStation,
} = require('../data/stations');
const { computeStationRoute } = require('../server/stations/graphEngine');

let passed = 0;
function test(name, fn) {
  fn();
  passed += 1;
  console.log(`PASS: ${name}`);
}

// 1. Registry & coordinate/edge integrity for all 5 stations
test('validateRegistry passes for all 5 canonical stations', () => {
  const res = validateRegistry(StationRegistry);
  assert.strictEqual(res.ok, true, `Registry validation failed: ${res.errors.join('; ')}`);
  assert.deepStrictEqual(Object.keys(StationRegistry).sort(), [...CANONICAL_IDS].sort());
});

test('all 5 stations have distinct geometries and valid viewBox bounds', () => {
  const signatures = new Set();
  for (const id of CANONICAL_IDS) {
    const st = getStation(id);
    assert.ok(st, `Missing station ${id}`);
    assert.strictEqual(validateStation(st).ok, true);
    assert.ok(st.provenance && st.provenance.status === 'schematic');
    const sig = `${st.floors.length}:${st.nodes.length}:${st.edges.length}:${st.floors[0].viewBox}`;
    assert.strictEqual(signatures.has(sig), false, `Duplicate geometry signature for ${id}`);
    signatures.add(sig);
  }
});

// 2. BSR P1 Zone D -> P2 Zone B for coach C2 after platform change
test('BSR preserves P1 Zone D -> P2 Zone B for coach C2 on platform change', () => {
  assert.strictEqual(getZoneForCoach('BSR', 1, 'C2'), 'D');
  assert.strictEqual(getZoneForCoach('BSR', 2, 'C2'), 'B');

  const r1 = computeStationRoute({ stationId: 'BSR', startNode: 'east', platform: 1, coachId: 'C2', stepFree: true });
  assert.strictEqual(r1.reachable, true);
  assert.strictEqual(r1.targetNode, 'p1D');
  assert.deepStrictEqual(r1.floorsTraversed, ['ground', 'concourse']);
  assert.strictEqual(r1.floorTransitions.length, 1);
  assert.strictEqual(r1.floorTransitions[0].kind, 'lift');
  assert.strictEqual(r1.nodes[0], 'east');
  assert.strictEqual(r1.nodes[r1.nodes.length - 1], 'p1D');

  const r2 = computeStationRoute({ stationId: 'BSR', startNode: 'east', platform: 2, coachId: 'C2', stepFree: true });
  assert.strictEqual(r2.reachable, true);
  assert.strictEqual(r2.targetNode, 'p2B');
  assert.strictEqual(r2.nodes[r2.nodes.length - 1], 'p2B');
});

// 3. Lift closure fallback & non-step-free stairs fallback
test('BSR lift closure returns unreachable + reachable helpOptions when stepFree=true', () => {
  const res = computeStationRoute({
    stationId: 'BSR',
    startNode: 'east',
    platform: 1,
    zone: 'D',
    stepFree: true,
    liftClosed: true,
  });
  assert.strictEqual(res.reachable, false);
  assert.strictEqual(res.requiresAssistance, true);
  assert.strictEqual(res.nodes.length, 0);
  assert.ok(Array.isArray(res.helpOptions) && res.helpOptions.length > 0);
  const help = res.helpOptions.find((h) => h.id === 'help');
  assert.ok(help && help.reachable === true && help.minutes === 3);
});

test('BSR lift closure routes via stairs when stepFree=false', () => {
  const res = computeStationRoute({
    stationId: 'BSR',
    startNode: 'east',
    platform: 1,
    zone: 'D',
    stepFree: false,
    liftClosed: true,
  });
  assert.strictEqual(res.reachable, true);
  assert.ok(res.nodes.includes('stairs_g'));
  assert.ok(res.nodes.includes('stairs_c'));
  assert.strictEqual(res.floorTransitions[0].kind, 'stairs');
});

// 4. Closed edge & closed node handling
test('honors closedEdges and closedNodes', () => {
  const closedEdgeRes = computeStationRoute({
    stationId: 'BSR',
    startNode: 'east',
    targetNode: 'p1D',
    stepFree: true,
    closedEdges: ['g1->p1D'],
  });
  assert.strictEqual(closedEdgeRes.reachable, false);
  assert.strictEqual(closedEdgeRes.requiresAssistance, true);

  const closedNodeRes = computeStationRoute({
    stationId: 'M',
    startNode: 'plaza',
    targetNode: 'p1C',
    stepFree: true,
    closedNodes: ['lift_l1'],
  });
  assert.strictEqual(closedNodeRes.reachable, false);
});

// 5. Invalid start/target never silently routes to concourse
test('invalid target or start returns reachable:false + helpOptions, never concourse', () => {
  const badTarget = computeStationRoute({
    stationId: 'BSR',
    startNode: 'east',
    targetNode: 'p9Z',
    stepFree: true,
  });
  assert.strictEqual(badTarget.reachable, false);
  assert.strictEqual(badTarget.invalidTarget, true);
  assert.notStrictEqual(badTarget.targetNode, 'concourse');
  assert.strictEqual(badTarget.nodes.length, 0);
  assert.ok(badTarget.helpOptions.some((h) => h.reachable));

  const badPlatform = computeStationRoute({
    stationId: 'BSR',
    startNode: 'east',
    platform: 9,
    zone: 'Z',
    stepFree: true,
  });
  assert.strictEqual(badPlatform.reachable, false);
  assert.strictEqual(badPlatform.invalidTarget, true);
  assert.strictEqual(badPlatform.nodes.length, 0);

  const badStart = computeStationRoute({
    stationId: 'BSR',
    startNode: 'unknown_entrance',
    targetNode: 'p1D',
    stepFree: true,
  });
  assert.strictEqual(badStart.reachable, false);
  assert.strictEqual(badStart.invalidStart, true);
});

// 6. SRT, M, MMCT, ADI floor transitions & reverse travel
test('SRT routes arrival platform L0 -> departure P2 Zone B L1', () => {
  const res = computeStationRoute({
    stationId: 'SRT',
    startNode: 'arr_platform',
    platform: 2,
    coachId: 'C2',
    stepFree: true,
  });
  assert.strictEqual(res.reachable, true);
  assert.strictEqual(res.targetNode, 'depB');
  assert.deepStrictEqual(res.floorsTraversed, ['L0', 'L1']);
  assert.strictEqual(res.floorTransitions.length, 1);
  assert.strictEqual(res.instructions.length, res.steps.length);
});

test('M (Mumbai BKC) routes across 3 floors L0 -> L1 -> L2 and falls back to escalators when lift closed & stepFree=false', () => {
  const stepFreeRes = computeStationRoute({
    stationId: 'M',
    startNode: 'plaza',
    platform: 1,
    zone: 'C',
    stepFree: true,
  });
  assert.strictEqual(stepFreeRes.reachable, true);
  assert.deepStrictEqual(stepFreeRes.floorsTraversed, ['L0', 'L1', 'L2']);
  assert.strictEqual(stepFreeRes.floorTransitions.length, 2);

  const escRes = computeStationRoute({
    stationId: 'M',
    startNode: 'plaza',
    platform: 1,
    zone: 'C',
    stepFree: false,
    liftClosed: true,
  });
  assert.strictEqual(escRes.reachable, true);
  assert.ok(escRes.nodes.includes('esc_l0'));
  assert.ok(escRes.nodes.includes('esc_l1'));
  assert.ok(escRes.nodes.includes('esc_l2'));
  assert.deepStrictEqual(escRes.floorsTraversed, ['L0', 'L1', 'L2']);
});

test('MMCT is separate conventional rail, NOT an alias of M (Mumbai BKC)', () => {
  const mmct = getStation('MMCT');
  const m = getStation('M');
  assert.ok(mmct && m);
  assert.notStrictEqual(mmct.id, m.id);
  assert.strictEqual(mmct.network, 'conventional');
  assert.strictEqual(m.network, 'HSR');
  assert.ok(mmct.connections.some((c) => c.to === 'M' && c.status === 'planning-only'));

  const res = computeStationRoute({
    stationId: 'MMCT',
    startNode: 'main_entrance',
    platform: 'PF1',
    coachId: 'S2',
    stepFree: true,
  });
  assert.strictEqual(res.reachable, true);
  assert.strictEqual(res.targetNode, 'pf1B');
  assert.deepStrictEqual(res.floorsTraversed, ['L0', 'L1']);
});

test('ADI routes arrival platform L0 -> onward Bus Bay A L1 and supports reverse travel', () => {
  const res = computeStationRoute({
    stationId: 'ADI',
    startNode: 'arr_platform',
    poiId: 'bay_a',
    stepFree: true,
  });
  assert.strictEqual(res.reachable, true);
  assert.strictEqual(res.targetNode, 'bay_a');
  assert.deepStrictEqual(res.floorsTraversed, ['L0', 'L1']);

  const rev = computeStationRoute({
    stationId: 'BSR',
    startNode: 'p2B',
    targetNode: 'east',
    stepFree: true,
  });
  assert.strictEqual(rev.reachable, true);
  assert.strictEqual(rev.nodes[0], 'p2B');
  assert.strictEqual(rev.nodes[rev.nodes.length - 1], 'east');
});

console.log(`\nAll ${passed} station graph tests passed.`);
