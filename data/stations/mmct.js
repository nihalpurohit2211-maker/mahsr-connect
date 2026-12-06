'use strict';

/*
 * Mumbai Central (MMCT) conventional-rail terminal schematic.
 * This is a separate identity and network from Mumbai BKC (M). The link to BKC
 * is metadata only: approximate and planning-only, never a shared station graph.
 */

module.exports = {
  id: 'MMCT',
  name: 'Mumbai Central',
  network: 'conventional',
  provenance: {
    source: 'Western Railway Mumbai Central conventional terminal; schematic illustration for local connection context',
    status: 'schematic',
  },
  geo: {
    lat: 18.9712,
    lng: 72.8194,
    accuracy: 300,
    status: 'approximate',
  },
  floors: [
    { id: 'L0', label: 'Street and ticket hall', viewBox: '0 0 760 300' },
    { id: 'L1', label: 'Platform level', viewBox: '0 0 760 300' },
  ],
  nodes: [
    { id: 'main_entrance', floor: 'L0', x: 55, y: 155, label: 'Main entrance', type: 'entrance', accessibilityStatus: 'verified' },
    { id: 'suburban_entrance', floor: 'L0', x: 55, y: 55, label: 'Suburban entrance', type: 'entrance', accessibilityStatus: 'verified' },
    { id: 'taxi_stand', floor: 'L0', x: 55, y: 255, label: 'Taxi stand', type: 'poi', accessibilityStatus: 'verified' },
    { id: 'ticket_hall', floor: 'L0', x: 190, y: 155, label: 'Ticket hall', type: 'concourse', accessibilityStatus: 'verified' },
    { id: 'help_desk', floor: 'L0', x: 190, y: 250, label: 'Conventional rail Help Desk', type: 'help', accessibilityStatus: 'verified' },
    { id: 'lift_l0', floor: 'L0', x: 315, y: 220, label: 'Lift, street level', type: 'lift', accessibilityStatus: 'verified' },
    { id: 'stairs_l0', floor: 'L0', x: 315, y: 80, label: 'Stairs, street level', type: 'stairs', accessibilityStatus: 'unknown' },
    { id: 'lift_l1', floor: 'L1', x: 315, y: 220, label: 'Lift, platform level', type: 'lift', accessibilityStatus: 'verified' },
    { id: 'stairs_l1', floor: 'L1', x: 315, y: 80, label: 'Stairs, platform level', type: 'stairs', accessibilityStatus: 'unknown' },
    { id: 'foot_overbridge', floor: 'L1', x: 445, y: 150, label: 'Foot overbridge', type: 'concourse', accessibilityStatus: 'verified' },
    { id: 'pf1_gate', floor: 'L1', x: 555, y: 85, label: 'Platform 1 gate', type: 'gate', accessibilityStatus: 'verified' },
    { id: 'pf2_gate', floor: 'L1', x: 555, y: 220, label: 'Platform 2 gate', type: 'gate', accessibilityStatus: 'verified' },
    { id: 'pf1A', floor: 'L1', x: 625, y: 45, label: 'Platform 1 Zone A', type: 'platform', platform: 'PF1', zone: 'A', accessibilityStatus: 'verified' },
    { id: 'pf1B', floor: 'L1', x: 685, y: 45, label: 'Platform 1 Zone B', type: 'platform', platform: 'PF1', zone: 'B', accessibilityStatus: 'verified' },
    { id: 'pf1C', floor: 'L1', x: 745, y: 45, label: 'Platform 1 Zone C', type: 'platform', platform: 'PF1', zone: 'C', accessibilityStatus: 'verified' },
    { id: 'pf2A', floor: 'L1', x: 625, y: 280, label: 'Platform 2 Zone A', type: 'platform', platform: 'PF2', zone: 'A', accessibilityStatus: 'verified' },
    { id: 'pf2B', floor: 'L1', x: 685, y: 280, label: 'Platform 2 Zone B', type: 'platform', platform: 'PF2', zone: 'B', accessibilityStatus: 'verified' },
    { id: 'pf2C', floor: 'L1', x: 745, y: 280, label: 'Platform 2 Zone C', type: 'platform', platform: 'PF2', zone: 'C', accessibilityStatus: 'verified' },
  ],
  edges: [
    { from: 'main_entrance', to: 'ticket_hall', minutes: 3, meters: 95, stepFree: true, kind: 'walk' },
    { from: 'suburban_entrance', to: 'ticket_hall', minutes: 2, meters: 70, stepFree: true, kind: 'walk' },
    { from: 'taxi_stand', to: 'main_entrance', minutes: 2, meters: 55, stepFree: true, kind: 'walk' },
    { from: 'ticket_hall', to: 'help_desk', minutes: 1, meters: 35, stepFree: true, kind: 'walk' },
    { from: 'ticket_hall', to: 'lift_l0', minutes: 2, meters: 60, stepFree: true, kind: 'walk' },
    { from: 'ticket_hall', to: 'stairs_l0', minutes: 1, meters: 45, stepFree: false, kind: 'walk' },
    { from: 'lift_l0', to: 'lift_l1', minutes: 2, stepFree: true, kind: 'lift' },
    { from: 'stairs_l0', to: 'stairs_l1', minutes: 2, stepFree: false, kind: 'stairs' },
    { from: 'lift_l1', to: 'foot_overbridge', minutes: 2, meters: 60, stepFree: true, kind: 'walk' },
    { from: 'stairs_l1', to: 'foot_overbridge', minutes: 2, meters: 55, stepFree: false, kind: 'walk' },
    { from: 'foot_overbridge', to: 'pf1_gate', minutes: 2, meters: 50, stepFree: true, kind: 'gate' },
    { from: 'foot_overbridge', to: 'pf2_gate', minutes: 3, meters: 65, stepFree: true, kind: 'gate' },
    { from: 'pf1_gate', to: 'pf1A', minutes: 1, meters: 30, stepFree: true, kind: 'platform' },
    { from: 'pf1_gate', to: 'pf1B', minutes: 2, meters: 40, stepFree: true, kind: 'platform' },
    { from: 'pf1_gate', to: 'pf1C', minutes: 2, meters: 50, stepFree: true, kind: 'platform' },
    { from: 'pf2_gate', to: 'pf2A', minutes: 2, meters: 40, stepFree: true, kind: 'platform' },
    { from: 'pf2_gate', to: 'pf2B', minutes: 2, meters: 50, stepFree: true, kind: 'platform' },
    { from: 'pf2_gate', to: 'pf2C', minutes: 3, meters: 60, stepFree: true, kind: 'platform' },
  ],
  pois: [
    { id: 'help', label: 'Conventional rail Help Desk', node: 'help_desk', type: 'help', accessibilityStatus: 'verified' },
    { id: 'taxi', label: 'Taxi stand', node: 'taxi_stand', type: 'taxi', accessibilityStatus: 'verified' },
  ],
  entrances: [
    { id: 'main', label: 'Main entrance', node: 'main_entrance', type: 'entrance' },
    { id: 'suburban', label: 'Suburban entrance', node: 'suburban_entrance', type: 'entrance' },
  ],
  platforms: [
    { id: 'PF1', label: 'Conventional Platform 1', zones: ['A', 'B', 'C'], coachOrder: ['S1', 'S2', 'S3'] },
    { id: 'PF2', label: 'Conventional Platform 2', zones: ['A', 'B', 'C'], coachOrder: ['S1', 'S2', 'S3'] },
  ],
  connections: [
    {
      to: 'M',
      label: 'Approximate local connection to Mumbai BKC HSR terminal',
      status: 'planning-only',
      note: 'Not a shared station identity and not a walkable indoor edge.',
    },
  ],
};
