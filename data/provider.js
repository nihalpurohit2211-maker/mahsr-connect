// Narrow fixture provider for MAHSR Connect.
// All fixture reads go through this module; no direct scenario.json parsing elsewhere.
const fs = require('fs');
const path = require('path');

const SCENARIO_PATH = path.join(__dirname, 'scenario.json');
const scenario = JSON.parse(fs.readFileSync(SCENARIO_PATH, 'utf8'));

const stationsById = {};
for (const s of scenario.stations) {
  stationsById[s[0]] = { id: s[0], name: s[1], lat: s[2], lon: s[3] };
}

const servicesById = {};
for (const svc of scenario.services) {
  servicesById[svc.id] = svc;
}

// Deterministic priority order for free seats so key demo/test seats are always
// included when startingThroughSeats >= 8.
const PRIORITY_SEATS = [
  'C1/11A',
  'C1/11B',
  'C2/11A',
  'C2/11B',
  'C2/11C',
  'C2/12A',
  'C2/12B',
  'C3/14D',
];

function buildDeterministicSeatOrder() {
  const order = [...PRIORITY_SEATS];
  const seen = new Set(order);
  for (const coach of scenario.formation) {
    for (const row of scenario.seatLayout.rows) {
      for (const letter of scenario.seatLayout.letters) {
        const key = `${coach}/${row}${letter}`;
        if (!seen.has(key)) {
          seen.add(key);
          order.push(key);
        }
      }
    }
  }
  return order;
}

const DETERMINISTIC_SEAT_ORDER = buildDeterministicSeatOrder();

function hhmmToMinutes(s) {
  const m = /^(\d{1,2}):(\d{2})$/.exec(String(s));
  if (!m) return null;
  return parseInt(m[1], 10) * 60 + parseInt(m[2], 10);
}

function minutesToHhmm(total) {
  total = ((total % 1440) + 1440) % 1440;
  const h = Math.floor(total / 60);
  const m = total % 60;
  return String(h).padStart(2, '0') + ':' + String(m).padStart(2, '0');
}

function getScenario() {
  return scenario;
}

function getDates() {
  return scenario.dates || [scenario.defaultDate || scenario.date || '2027-01-29'];
}

function getDefaultDate() {
  return scenario.defaultDate || scenario.date || '2027-01-29';
}

function getInitialClock() {
  return scenario.clock || '07:35';
}

function getStations() {
  return Object.values(stationsById);
}

function getStation(id) {
  return stationsById[id] || null;
}

function getServices() {
  return scenario.services;
}

function getService(id) {
  return servicesById[id] || null;
}

function getFormation() {
  return scenario.formation;
}

function getSeatLayout() {
  return scenario.seatLayout;
}

function getPlatformZoneOrder() {
  return scenario.platformZoneOrder;
}

function getInitialPlatform() {
  return scenario.initialPlatform || 1;
}

function getStationMap() {
  return scenario.stationMap;
}

function getAmenities() {
  return (scenario.stationMap && scenario.stationMap.amenities) || {};
}

function getFirstMile() {
  return scenario.firstMile;
}

function getLastMile() {
  return scenario.lastMile;
}

function getArrivalInfo() {
  return scenario.arrival || { exit: 'Exit 2', pickup: 'Bay B', minutes: 4 };
}

function getMinimumInterchangeMinutes() {
  return scenario.minimumInterchangeMinutes || 12;
}

function getStartingThroughSeats(date, serviceId) {
  const byDate = scenario.startingThroughSeatsByDate || {};
  const map = byDate[date];
  if (map && typeof map[serviceId] === 'number') {
    return map[serviceId];
  }
  return DETERMINISTIC_SEAT_ORDER.length;
}

function getDeterministicFreeSeats(date, runId, _segmentIndex) {
  const count = getStartingThroughSeats(date, runId);
  return new Set(DETERMINISTIC_SEAT_ORDER.slice(0, Math.max(0, count)));
}

function getBoardingWindow(serviceId) {
  if (serviceId === 'H1' && scenario.boardingOpens && scenario.boardingCloses) {
    return { opens: scenario.boardingOpens, closes: scenario.boardingCloses };
  }
  const svc = getService(serviceId);
  const dep = svc && svc.stops && svc.stops[0] && svc.stops[0].dep;
  const depMin = hhmmToMinutes(dep);
  if (depMin == null) return { opens: scenario.boardingOpens || '08:05', closes: scenario.boardingCloses || '08:25' };
  return {
    opens: minutesToHhmm(depMin - 25),
    closes: minutesToHhmm(depMin - 5),
  };
}

function getDemoEventsScript() {
  // Ordered demo events for next_event progression:
  // 1. 08:00 departure_in_30
  // 2. 08:05 boarding_open
  // 3. 08:10 platform_change -> 2
  // 4. 10:55 destination_approaching
  // 5. 11:05 arrival
  return [
    { seq: 1, serviceTime: '08:00', type: 'departure_in_30', message: 'Departure in 30 minutes (H1 Corridor Express at 08:30).' },
    { seq: 2, serviceTime: '08:05', type: 'boarding_open', message: 'Boarding open — proceed to the current platform.' },
    { seq: 3, serviceTime: '08:10', type: 'platform_change', current: '2', previous: '1', message: 'Platform changed from Platform 1 to Platform 2.' },
    { seq: 4, serviceTime: '10:55', type: 'destination_approaching', message: 'Approaching Ahmedabad (Exit 2, Bay B).' },
    { seq: 5, serviceTime: '11:05', type: 'arrival', message: 'Arrived at Ahmedabad. Proceed to Exit 2, Bay B for onward travel.' },
  ];
}

module.exports = {
  getScenario,
  getDates,
  getDefaultDate,
  getInitialClock,
  getStations,
  getStation,
  getServices,
  getService,
  getFormation,
  getSeatLayout,
  getPlatformZoneOrder,
  getInitialPlatform,
  getStationMap,
  getAmenities,
  getFirstMile,
  getLastMile,
  getArrivalInfo,
  getMinimumInterchangeMinutes,
  getStartingThroughSeats,
  getDeterministicFreeSeats,
  getBoardingWindow,
  getDemoEventsScript,
  hhmmToMinutes,
  minutesToHhmm,
};
