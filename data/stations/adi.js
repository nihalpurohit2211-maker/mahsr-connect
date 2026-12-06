'use strict';

/*
 * Ahmedabad (ADI) HSR station schematic.
 * Focused on the arrival experience: arrival platform -> concourse -> city exit
 * -> onward bus/taxi bays. Explicitly hypothetical geometry.
 */

module.exports = {
  id: 'ADI',
  name: 'Ahmedabad',
  network: 'HSR',
  provenance: {
    source: 'MAHSR Connect arrival schematic; onward bay positions explicitly hypothetical',
    status: 'schematic',
  },
  geo: {
    lat: 23.0225,
    lng: 72.5714,
    accuracy: 3200,
    status: 'approximate',
  },
  floors: [
    { id: 'L0', label: 'Arrival platform level', viewBox: '0 0 720 300' },
    { id: 'L1', label: 'Arrival concourse and onward connections', viewBox: '0 0 720 320' },
  ],
  nodes: [
    { id: 'arr_platform', floor: 'L0', x: 70, y: 150, label: 'Arrival Platform 1', type: 'platform', platform: 'P1', accessibilityStatus: 'verified' },
    { id: 'arr_help', floor: 'L0', x: 145, y: 265, label: 'Arrival assistance point', type: 'help', accessibilityStatus: 'verified' },
    { id: 'arr_lift', floor: 'L0', x: 205, y: 220, label: 'Arrival lift', type: 'lift', accessibilityStatus: 'verified' },
    { id: 'arr_stairs', floor: 'L0', x: 205, y: 75, label: 'Arrival stairs', type: 'stairs', accessibilityStatus: 'unknown' },
    { id: 'lift_top', floor: 'L1', x: 205, y: 220, label: 'Concourse lift landing', type: 'lift', accessibilityStatus: 'verified' },
    { id: 'stairs_top', floor: 'L1', x: 205, y: 75, label: 'Concourse stair landing', type: 'stairs', accessibilityStatus: 'unknown' },
    { id: 'arrival_concourse', floor: 'L1', x: 345, y: 150, label: 'Arrival concourse', type: 'concourse', accessibilityStatus: 'verified' },
    { id: 'arrival_exit', floor: 'L1', x: 475, y: 150, label: 'City exit', type: 'exit', accessibilityStatus: 'verified' },
    { id: 'info', floor: 'L1', x: 345, y: 260, label: 'Information desk', type: 'help', accessibilityStatus: 'verified' },
    { id: 'onward_help', floor: 'L1', x: 575, y: 150, label: 'Onward connections assistance', type: 'help', accessibilityStatus: 'verified' },
    { id: 'bay_a', floor: 'L1', x: 575, y: 60, label: 'Bus Bay A', type: 'poi', accessibilityStatus: 'verified' },
    { id: 'bay_b', floor: 'L1', x: 575, y: 240, label: 'Bus Bay B', type: 'poi', accessibilityStatus: 'verified' },
    { id: 'taxi', floor: 'L1', x: 670, y: 60, label: 'Taxi pickup', type: 'poi', accessibilityStatus: 'verified' },
    { id: 'bus', floor: 'L1', x: 670, y: 240, label: 'City bus stop', type: 'poi', accessibilityStatus: 'verified' },
  ],
  edges: [
    { from: 'arr_platform', to: 'arr_lift', minutes: 1, meters: 30, stepFree: true, kind: 'walk' },
    { from: 'arr_platform', to: 'arr_stairs', minutes: 1, meters: 25, stepFree: false, kind: 'walk' },
    { from: 'arr_platform', to: 'arr_help', minutes: 2, meters: 50, stepFree: true, kind: 'walk' },
    { from: 'arr_lift', to: 'lift_top', minutes: 2, stepFree: true, kind: 'lift' },
    { from: 'arr_stairs', to: 'stairs_top', minutes: 2, stepFree: false, kind: 'stairs' },
    { from: 'lift_top', to: 'arrival_concourse', minutes: 2, meters: 60, stepFree: true, kind: 'walk' },
    { from: 'stairs_top', to: 'arrival_concourse', minutes: 2, meters: 55, stepFree: false, kind: 'walk' },
    { from: 'arrival_concourse', to: 'arrival_exit', minutes: 1, meters: 40, stepFree: true, kind: 'walk' },
    { from: 'arrival_concourse', to: 'info', minutes: 1, meters: 35, stepFree: true, kind: 'walk' },
    { from: 'arrival_concourse', to: 'onward_help', minutes: 2, meters: 55, stepFree: true, kind: 'walk' },
    { from: 'arrival_concourse', to: 'bay_a', minutes: 3, meters: 85, stepFree: true, kind: 'walk' },
    { from: 'arrival_concourse', to: 'bay_b', minutes: 3, meters: 85, stepFree: true, kind: 'walk' },
    { from: 'arrival_concourse', to: 'taxi', minutes: 4, meters: 110, stepFree: true, kind: 'walk' },
    { from: 'arrival_concourse', to: 'bus', minutes: 4, meters: 110, stepFree: true, kind: 'walk' },
  ],
  pois: [
    { id: 'info', label: 'Information desk', node: 'info', type: 'help', accessibilityStatus: 'verified' },
    { id: 'onward_help', label: 'Onward connections assistance', node: 'onward_help', type: 'help', accessibilityStatus: 'verified' },
    { id: 'bay_a', label: 'Bus Bay A', node: 'bay_a', type: 'bus', accessibilityStatus: 'verified' },
    { id: 'bay_b', label: 'Bus Bay B', node: 'bay_b', type: 'bus', accessibilityStatus: 'verified' },
    { id: 'taxi', label: 'Taxi pickup', node: 'taxi', type: 'taxi', accessibilityStatus: 'verified' },
    { id: 'bus', label: 'City bus stop', node: 'bus', type: 'bus', accessibilityStatus: 'verified' },
  ],
  entrances: [
    { id: 'city_exit', label: 'City exit', node: 'arrival_exit', type: 'exit' },
  ],
  platforms: [
    { id: 'P1', label: 'Arrival Platform 1', zones: ['A', 'B'], coachOrder: ['C1', 'C2'] },
  ],
};
