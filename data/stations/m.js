'use strict';

/*
 * Mumbai BKC (M) HSR terminal schematic.
 * Planning-only, multi-level illustration. It is intentionally not the same
 * record as Mumbai Central (MMCT), which is a conventional-rail terminal.
 */

module.exports = {
  id: 'M',
  name: 'Mumbai BKC',
  network: 'HSR',
  planningOnly: true,
  planningNote: 'Planning illustration only. The multi-level layout is hypothetical and is not a certified station plan.',
  provenance: {
    source: 'MAHSR Connect planning schematic; BKC terminal layout explicitly hypothetical',
    status: 'schematic',
  },
  geo: {
    lat: 19.0653,
    lng: 72.8644,
    accuracy: 3000,
    status: 'approximate',
  },
  floors: [
    { id: 'L0', label: 'Street and plaza level', viewBox: '0 0 800 340' },
    { id: 'L1', label: 'Concourse level', viewBox: '0 0 800 340' },
    { id: 'L2', label: 'Platform level', viewBox: '0 0 800 340' },
  ],
  nodes: [
    { id: 'plaza', floor: 'L0', x: 70, y: 160, label: 'BKC plaza entrance', type: 'entrance', accessibilityStatus: 'verified' },
    { id: 'metro_link', floor: 'L0', x: 70, y: 55, label: 'Metro link entrance (planning only)', type: 'entrance', accessibilityStatus: 'verified' },
    { id: 'dropoff', floor: 'L0', x: 70, y: 275, label: 'Drop-off and taxi bay', type: 'poi', accessibilityStatus: 'verified' },
    { id: 'lift_l0', floor: 'L0', x: 260, y: 220, label: 'Lift bank, plaza level', type: 'lift', accessibilityStatus: 'verified' },
    { id: 'esc_l0', floor: 'L0', x: 340, y: 100, label: 'Escalator, plaza level', type: 'escalator', accessibilityStatus: 'unknown' },
    { id: 'lift_l1', floor: 'L1', x: 260, y: 220, label: 'Lift bank, concourse level', type: 'lift', accessibilityStatus: 'verified' },
    { id: 'esc_l1', floor: 'L1', x: 340, y: 100, label: 'Escalator, concourse level', type: 'escalator', accessibilityStatus: 'unknown' },
    { id: 'concourse', floor: 'L1', x: 410, y: 160, label: 'Central concourse', type: 'concourse', accessibilityStatus: 'verified' },
    { id: 'info', floor: 'L1', x: 410, y: 270, label: 'Information and assistance desk', type: 'help', accessibilityStatus: 'verified' },
    { id: 'retail', floor: 'L1', x: 470, y: 60, label: 'Retail and waiting area', type: 'poi', accessibilityStatus: 'verified' },
    { id: 'gate_a', floor: 'L1', x: 540, y: 100, label: 'Gate A', type: 'gate', accessibilityStatus: 'verified' },
    { id: 'gate_b', floor: 'L1', x: 540, y: 230, label: 'Gate B', type: 'gate', accessibilityStatus: 'verified' },
    { id: 'lift_l2', floor: 'L2', x: 260, y: 220, label: 'Lift bank, platform level', type: 'lift', accessibilityStatus: 'verified' },
    { id: 'esc_l2', floor: 'L2', x: 340, y: 100, label: 'Escalator, platform level', type: 'escalator', accessibilityStatus: 'unknown' },
    { id: 'platform_cross', floor: 'L2', x: 430, y: 160, label: 'Platform cross-passage', type: 'concourse', accessibilityStatus: 'verified' },
    { id: 'p1A', floor: 'L2', x: 610, y: 60, label: 'Platform 1 Zone A', type: 'platform', platform: 'P1', zone: 'A', accessibilityStatus: 'verified' },
    { id: 'p1B', floor: 'L2', x: 675, y: 60, label: 'Platform 1 Zone B', type: 'platform', platform: 'P1', zone: 'B', accessibilityStatus: 'verified' },
    { id: 'p1C', floor: 'L2', x: 735, y: 60, label: 'Platform 1 Zone C', type: 'platform', platform: 'P1', zone: 'C', accessibilityStatus: 'verified' },
    { id: 'p1D', floor: 'L2', x: 790, y: 60, label: 'Platform 1 Zone D', type: 'platform', platform: 'P1', zone: 'D', accessibilityStatus: 'verified' },
    { id: 'p2A', floor: 'L2', x: 610, y: 290, label: 'Platform 2 Zone A', type: 'platform', platform: 'P2', zone: 'A', accessibilityStatus: 'verified' },
    { id: 'p2B', floor: 'L2', x: 675, y: 290, label: 'Platform 2 Zone B', type: 'platform', platform: 'P2', zone: 'B', accessibilityStatus: 'verified' },
    { id: 'p2C', floor: 'L2', x: 735, y: 290, label: 'Platform 2 Zone C', type: 'platform', platform: 'P2', zone: 'C', accessibilityStatus: 'verified' },
    { id: 'p2D', floor: 'L2', x: 790, y: 290, label: 'Platform 2 Zone D', type: 'platform', platform: 'P2', zone: 'D', accessibilityStatus: 'verified' },
  ],
  edges: [
    { from: 'dropoff', to: 'plaza', minutes: 2, meters: 70, stepFree: true, kind: 'walk' },
    { from: 'metro_link', to: 'plaza', minutes: 3, meters: 90, stepFree: true, kind: 'walk' },
    { from: 'plaza', to: 'lift_l0', minutes: 2, meters: 60, stepFree: true, kind: 'walk' },
    { from: 'plaza', to: 'esc_l0', minutes: 2, meters: 65, stepFree: false, kind: 'walk' },
    { from: 'lift_l0', to: 'lift_l1', minutes: 3, stepFree: true, kind: 'lift' },
    { from: 'esc_l0', to: 'esc_l1', minutes: 2, stepFree: false, kind: 'escalator' },
    { from: 'lift_l1', to: 'concourse', minutes: 2, meters: 60, stepFree: true, kind: 'walk' },
    { from: 'esc_l1', to: 'concourse', minutes: 1, meters: 45, stepFree: false, kind: 'walk' },
    { from: 'concourse', to: 'info', minutes: 1, meters: 35, stepFree: true, kind: 'walk' },
    { from: 'concourse', to: 'retail', minutes: 2, meters: 50, stepFree: true, kind: 'walk' },
    { from: 'concourse', to: 'gate_a', minutes: 2, meters: 55, stepFree: true, kind: 'gate' },
    { from: 'concourse', to: 'gate_b', minutes: 3, meters: 70, stepFree: true, kind: 'gate' },
    { from: 'lift_l1', to: 'lift_l2', minutes: 2, stepFree: true, kind: 'lift' },
    { from: 'esc_l1', to: 'esc_l2', minutes: 2, stepFree: false, kind: 'escalator' },
    { from: 'lift_l2', to: 'platform_cross', minutes: 3, meters: 80, stepFree: true, kind: 'walk' },
    { from: 'esc_l2', to: 'platform_cross', minutes: 2, meters: 65, stepFree: false, kind: 'walk' },
    { from: 'platform_cross', to: 'p1A', minutes: 1, meters: 35, stepFree: true, kind: 'platform' },
    { from: 'platform_cross', to: 'p1B', minutes: 2, meters: 45, stepFree: true, kind: 'platform' },
    { from: 'platform_cross', to: 'p1C', minutes: 2, meters: 55, stepFree: true, kind: 'platform' },
    { from: 'platform_cross', to: 'p1D', minutes: 3, meters: 65, stepFree: true, kind: 'platform' },
    { from: 'platform_cross', to: 'p2A', minutes: 2, meters: 45, stepFree: true, kind: 'platform' },
    { from: 'platform_cross', to: 'p2B', minutes: 3, meters: 55, stepFree: true, kind: 'platform' },
    { from: 'platform_cross', to: 'p2C', minutes: 3, meters: 65, stepFree: true, kind: 'platform' },
    { from: 'platform_cross', to: 'p2D', minutes: 4, meters: 75, stepFree: true, kind: 'platform' },
  ],
  pois: [
    { id: 'info', label: 'Information and assistance desk', node: 'info', type: 'help', accessibilityStatus: 'verified' },
    { id: 'retail', label: 'Retail and waiting area', node: 'retail', type: 'retail', accessibilityStatus: 'verified' },
    { id: 'dropoff', label: 'Drop-off and taxi bay', node: 'dropoff', type: 'taxi', accessibilityStatus: 'verified' },
  ],
  entrances: [
    { id: 'plaza', label: 'BKC plaza entrance', node: 'plaza', type: 'entrance' },
    { id: 'metro', label: 'Metro link entrance (planning only)', node: 'metro_link', type: 'entrance' },
  ],
  platforms: [
    { id: 'P1', label: 'Platform 1', zones: ['A', 'B', 'C', 'D'], coachOrder: ['C1', 'C2', 'C3', 'C4'] },
    { id: 'P2', label: 'Platform 2', zones: ['A', 'B', 'C', 'D'], coachOrder: ['C1', 'C2', 'C3', 'C4'] },
  ],
};
