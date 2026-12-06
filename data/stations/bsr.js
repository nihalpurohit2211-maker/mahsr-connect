'use strict';

/*
 * Boisar (BSR) HSR station schematic.
 *
 * The geometry is an explicitly labelled schematic, not a surveyed floor plan.
 * It preserves the original demo fixture behaviour: East entrance -> security ->
 * lift/stairs -> gates -> Platform 1 zones C..F or Platform 2 zones A..D.
 * coach C2 resolves to Zone D on P1 and Zone B on P2.
 */

module.exports = {
  id: 'BSR',
  name: 'Boisar',
  network: 'HSR',
  provenance: {
    source: 'data/scenario.json stationMap fixture (Boisar demo); schematic redraw',
    status: 'schematic',
  },
  geo: {
    lat: 19.8015,
    lng: 72.7512,
    accuracy: 2500,
    status: 'approximate',
  },
  floors: [
    { id: 'ground', label: 'Ground level', viewBox: '0 0 760 320' },
    { id: 'concourse', label: 'Upper concourse', viewBox: '0 0 760 320' },
  ],
  nodes: [
    { id: 'east', floor: 'ground', x: 45, y: 160, label: 'East entrance', type: 'entrance', accessibilityStatus: 'verified' },
    { id: 'parking', floor: 'ground', x: 40, y: 245, label: 'Parking', type: 'poi', accessibilityStatus: 'verified' },
    { id: 'taxi', floor: 'ground', x: 40, y: 80, label: 'Taxi and cab stand', type: 'poi', accessibilityStatus: 'verified' },
    { id: 'security', floor: 'ground', x: 165, y: 160, label: 'Security check', type: 'security', accessibilityStatus: 'verified' },
    { id: 'help', floor: 'ground', x: 175, y: 245, label: 'Help Desk', type: 'help', accessibilityStatus: 'verified' },
    { id: 'lift_g', floor: 'ground', x: 285, y: 215, label: 'Lift to concourse', type: 'lift', accessibilityStatus: 'verified' },
    { id: 'stairs_g', floor: 'ground', x: 285, y: 105, label: 'Stairs to concourse', type: 'stairs', accessibilityStatus: 'unknown' },
    { id: 'concourse', floor: 'concourse', x: 400, y: 170, label: 'Upper concourse', type: 'concourse', accessibilityStatus: 'verified' },
    { id: 'lift_c', floor: 'concourse', x: 285, y: 215, label: 'Lift landing', type: 'lift', accessibilityStatus: 'verified' },
    { id: 'stairs_c', floor: 'concourse', x: 285, y: 105, label: 'Stair landing', type: 'stairs', accessibilityStatus: 'unknown' },
    { id: 'wc', floor: 'concourse', x: 400, y: 245, label: 'Toilets (WC)', type: 'poi', accessibilityStatus: 'verified' },
    { id: 'water', floor: 'concourse', x: 400, y: 95, label: 'Drinking water', type: 'poi', accessibilityStatus: 'verified' },
    { id: 'g1', floor: 'concourse', x: 505, y: 95, label: 'Gate 1', type: 'gate', accessibilityStatus: 'verified' },
    { id: 'g2', floor: 'concourse', x: 505, y: 235, label: 'Gate 2', type: 'gate', accessibilityStatus: 'verified' },
    { id: 'p1C', floor: 'concourse', x: 565, y: 35, label: 'Platform 1 Zone C', type: 'platform', platform: 'P1', zone: 'C', accessibilityStatus: 'verified' },
    { id: 'p1D', floor: 'concourse', x: 625, y: 35, label: 'Platform 1 Zone D', type: 'platform', platform: 'P1', zone: 'D', accessibilityStatus: 'verified' },
    { id: 'p1E', floor: 'concourse', x: 685, y: 35, label: 'Platform 1 Zone E', type: 'platform', platform: 'P1', zone: 'E', accessibilityStatus: 'verified' },
    { id: 'p1F', floor: 'concourse', x: 745, y: 35, label: 'Platform 1 Zone F', type: 'platform', platform: 'P1', zone: 'F', accessibilityStatus: 'verified' },
    { id: 'p2A', floor: 'concourse', x: 565, y: 295, label: 'Platform 2 Zone A', type: 'platform', platform: 'P2', zone: 'A', accessibilityStatus: 'verified' },
    { id: 'p2B', floor: 'concourse', x: 625, y: 295, label: 'Platform 2 Zone B', type: 'platform', platform: 'P2', zone: 'B', accessibilityStatus: 'verified' },
    { id: 'p2C', floor: 'concourse', x: 685, y: 295, label: 'Platform 2 Zone C', type: 'platform', platform: 'P2', zone: 'C', accessibilityStatus: 'verified' },
    { id: 'p2D', floor: 'concourse', x: 745, y: 295, label: 'Platform 2 Zone D', type: 'platform', platform: 'P2', zone: 'D', accessibilityStatus: 'verified' },
  ],
  edges: [
    { from: 'east', to: 'security', minutes: 2, meters: 90, stepFree: true, kind: 'walk' },
    { from: 'parking', to: 'east', minutes: 2, meters: 70, stepFree: true, kind: 'walk' },
    { from: 'taxi', to: 'east', minutes: 2, meters: 65, stepFree: true, kind: 'walk' },
    { from: 'security', to: 'help', minutes: 1, meters: 35, stepFree: true, kind: 'walk' },
    { from: 'security', to: 'lift_g', minutes: 2, meters: 60, stepFree: true, kind: 'walk' },
    { from: 'security', to: 'stairs_g', minutes: 1, meters: 45, stepFree: false, kind: 'walk' },
    { from: 'lift_g', to: 'lift_c', minutes: 2, stepFree: true, kind: 'lift' },
    { from: 'stairs_g', to: 'stairs_c', minutes: 1, stepFree: false, kind: 'stairs' },
    { from: 'lift_c', to: 'concourse', minutes: 2, meters: 55, stepFree: true, kind: 'walk' },
    { from: 'stairs_c', to: 'concourse', minutes: 1, meters: 40, stepFree: false, kind: 'walk' },
    { from: 'concourse', to: 'wc', minutes: 1, meters: 30, stepFree: true, kind: 'walk' },
    { from: 'concourse', to: 'water', minutes: 1, meters: 30, stepFree: true, kind: 'walk' },
    { from: 'concourse', to: 'g1', minutes: 2, meters: 55, stepFree: true, kind: 'gate' },
    { from: 'concourse', to: 'g2', minutes: 3, meters: 70, stepFree: true, kind: 'gate' },
    { from: 'g1', to: 'p1C', minutes: 2, meters: 45, stepFree: true, kind: 'platform' },
    { from: 'g1', to: 'p1D', minutes: 1, meters: 35, stepFree: true, kind: 'platform' },
    { from: 'g1', to: 'p1E', minutes: 2, meters: 50, stepFree: true, kind: 'platform' },
    { from: 'g1', to: 'p1F', minutes: 2, meters: 60, stepFree: true, kind: 'platform' },
    { from: 'g2', to: 'p2A', minutes: 2, meters: 45, stepFree: true, kind: 'platform' },
    { from: 'g2', to: 'p2B', minutes: 1, meters: 35, stepFree: true, kind: 'platform' },
    { from: 'g2', to: 'p2C', minutes: 2, meters: 50, stepFree: true, kind: 'platform' },
    { from: 'g2', to: 'p2D', minutes: 2, meters: 60, stepFree: true, kind: 'platform' },
  ],
  pois: [
    { id: 'help', label: 'Help Desk', node: 'help', type: 'help', accessibilityStatus: 'verified' },
    { id: 'water', label: 'Drinking water', node: 'water', type: 'water', accessibilityStatus: 'verified' },
    { id: 'toilet', label: 'Toilets (WC)', node: 'wc', type: 'toilet', accessibilityStatus: 'verified' },
    { id: 'parking', label: 'Parking', node: 'parking', type: 'parking', accessibilityStatus: 'verified' },
    { id: 'taxi', label: 'Taxi and cab stand', node: 'taxi', type: 'taxi', accessibilityStatus: 'verified' },
  ],
  entrances: [
    { id: 'east', label: 'East entrance', node: 'east', type: 'entrance' },
  ],
  platforms: [
    { id: 'P1', label: 'Platform 1', zones: ['C', 'D', 'E', 'F'], coachOrder: ['C1', 'C2', 'C3', 'C4'] },
    { id: 'P2', label: 'Platform 2', zones: ['A', 'B', 'C', 'D'], coachOrder: ['C1', 'C2', 'C3', 'C4'] },
  ],
};
