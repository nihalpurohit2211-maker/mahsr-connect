'use strict';

/*
 * Surat (SRT) HSR station schematic.
 * Two explicit levels: an arrival platform level and a transfer concourse that
 * also serves the departure platform. Arrival and departure coach references
 * are deliberately separate. Hypothetical layout, not a surveyed station.
 */

module.exports = {
  id: 'SRT',
  name: 'Surat',
  network: 'HSR',
  provenance: {
    source: 'Planning schematic for MAHSR Connect; platform count and layout explicitly hypothetical',
    status: 'schematic',
  },
  geo: {
    lat: 21.1702,
    lng: 72.8311,
    accuracy: 3000,
    status: 'approximate',
  },
  floors: [
    { id: 'L0', label: 'Arrival platform level', viewBox: '0 0 720 300' },
    { id: 'L1', label: 'Transfer concourse and departure level', viewBox: '0 0 720 340' },
  ],
  nodes: [
    { id: 'arr_platform', floor: 'L0', x: 70, y: 150, label: 'Arrival platform', type: 'platform', platform: 'P1', accessibilityStatus: 'verified' },
    { id: 'arr_exit', floor: 'L0', x: 80, y: 265, label: 'Arrival exit to city', type: 'exit', accessibilityStatus: 'verified' },
    { id: 'arr_help', floor: 'L0', x: 165, y: 265, label: 'Arrival Help Desk', type: 'help', accessibilityStatus: 'verified' },
    { id: 'arr_lift', floor: 'L0', x: 215, y: 220, label: 'Arrival lift', type: 'lift', accessibilityStatus: 'verified' },
    { id: 'arr_stairs', floor: 'L0', x: 215, y: 75, label: 'Arrival stairs', type: 'stairs', accessibilityStatus: 'unknown' },
    { id: 'lift_top', floor: 'L1', x: 215, y: 220, label: 'Concourse lift landing', type: 'lift', accessibilityStatus: 'verified' },
    { id: 'stairs_top', floor: 'L1', x: 215, y: 75, label: 'Concourse stair landing', type: 'stairs', accessibilityStatus: 'unknown' },
    { id: 'transfer_concourse', floor: 'L1', x: 355, y: 160, label: 'Transfer concourse', type: 'concourse', accessibilityStatus: 'verified' },
    { id: 'transfer_desk', floor: 'L1', x: 355, y: 265, label: 'Transfer assistance desk', type: 'help', accessibilityStatus: 'verified' },
    { id: 'north_entrance', floor: 'L1', x: 355, y: 40, label: 'North entrance', type: 'entrance', accessibilityStatus: 'verified' },
    { id: 'dep_gate', floor: 'L1', x: 485, y: 160, label: 'Departure gate', type: 'gate', accessibilityStatus: 'verified' },
    { id: 'depA', floor: 'L1', x: 530, y: 295, label: 'Departure Platform 2 Zone A', type: 'platform', platform: 'P2', zone: 'A', accessibilityStatus: 'verified' },
    { id: 'depB', floor: 'L1', x: 590, y: 295, label: 'Departure Platform 2 Zone B', type: 'platform', platform: 'P2', zone: 'B', accessibilityStatus: 'verified' },
    { id: 'depC', floor: 'L1', x: 650, y: 295, label: 'Departure Platform 2 Zone C', type: 'platform', platform: 'P2', zone: 'C', accessibilityStatus: 'verified' },
    { id: 'depD', floor: 'L1', x: 705, y: 295, label: 'Departure Platform 2 Zone D', type: 'platform', platform: 'P2', zone: 'D', accessibilityStatus: 'verified' },
  ],
  edges: [
    { from: 'arr_platform', to: 'arr_lift', minutes: 1, meters: 30, stepFree: true, kind: 'walk' },
    { from: 'arr_platform', to: 'arr_stairs', minutes: 1, meters: 25, stepFree: false, kind: 'walk' },
    { from: 'arr_platform', to: 'arr_exit', minutes: 2, meters: 55, stepFree: true, kind: 'walk' },
    { from: 'arr_platform', to: 'arr_help', minutes: 3, meters: 75, stepFree: true, kind: 'walk' },
    { from: 'arr_lift', to: 'lift_top', minutes: 2, stepFree: true, kind: 'lift' },
    { from: 'arr_stairs', to: 'stairs_top', minutes: 2, stepFree: false, kind: 'stairs' },
    { from: 'lift_top', to: 'transfer_concourse', minutes: 2, meters: 60, stepFree: true, kind: 'walk' },
    { from: 'stairs_top', to: 'transfer_concourse', minutes: 2, meters: 55, stepFree: false, kind: 'walk' },
    { from: 'transfer_concourse', to: 'transfer_desk', minutes: 1, meters: 30, stepFree: true, kind: 'walk' },
    { from: 'transfer_concourse', to: 'north_entrance', minutes: 2, meters: 50, stepFree: true, kind: 'walk' },
    { from: 'transfer_concourse', to: 'dep_gate', minutes: 2, meters: 55, stepFree: true, kind: 'gate' },
    { from: 'dep_gate', to: 'depA', minutes: 1, meters: 30, stepFree: true, kind: 'platform' },
    { from: 'dep_gate', to: 'depB', minutes: 1, meters: 35, stepFree: true, kind: 'platform' },
    { from: 'dep_gate', to: 'depC', minutes: 2, meters: 45, stepFree: true, kind: 'platform' },
    { from: 'dep_gate', to: 'depD', minutes: 2, meters: 55, stepFree: true, kind: 'platform' },
  ],
  pois: [
    { id: 'transfer_help', label: 'Transfer assistance desk', node: 'transfer_desk', type: 'help', accessibilityStatus: 'verified' },
    { id: 'arrival_help', label: 'Arrival Help Desk', node: 'arr_help', type: 'help', accessibilityStatus: 'verified' },
    { id: 'north_entrance', label: 'North entrance', node: 'north_entrance', type: 'entrance', accessibilityStatus: 'verified' },
  ],
  entrances: [
    { id: 'north', label: 'North entrance', node: 'north_entrance', type: 'entrance' },
    { id: 'arrival_exit', label: 'Arrival exit to city', node: 'arr_exit', type: 'exit' },
  ],
  platforms: [
    { id: 'P1', label: 'Arrival Platform 1', zones: ['A', 'B'], coachOrder: ['A1', 'A2'] },
    { id: 'P2', label: 'Departure Platform 2', zones: ['A', 'B', 'C', 'D'], coachOrder: ['C1', 'C2', 'C3', 'C4'] },
  ],
};
