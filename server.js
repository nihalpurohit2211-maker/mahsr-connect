// MAHSR Connect - server.js
// Node/Express + sql.js (pure-JS SQLite, no native build, no keys).
// Canonical data: data/scenario.json. All times Asia/Kolkata, demo date 2027-01-29.
const express = require('express');
const cors = require('cors');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const QRCode = require('qrcode');
const SQL = require('sql.js');

// Promisify sql.js init (loads WASM)
const SQL_JS_DIR = path.dirname(require.resolve('sql.js'));
function initSqlJs() {
  const wasmCandidates = [
    path.join(SQL_JS_DIR, 'sql-wasm.wasm'),
    path.join(SQL_JS_DIR, 'dist', 'sql-wasm.wasm'),
    path.join(SQL_JS_DIR, '..', 'dist', 'sql-wasm.wasm'),
  ];
  const wasmPath = wasmCandidates.find((p) => fs.existsSync(p)) || wasmCandidates[0];
  return SQL({
    locateFile: (file) => {
      if (file === 'sql-wasm.wasm') return wasmPath;
      return path.join(SQL_JS_DIR, file);
    },
  });
}

const APP_ROOT = __dirname;
const DATA_DIR = path.join(APP_ROOT, 'data');
const SCENARIO_PATH = path.join(DATA_DIR, 'scenario.json');
// Tests must never touch the demo app DB: MAHSR_DB_PATH overrides the store location.
const DB_PATH = process.env.MAHSR_DB_PATH || path.join(DATA_DIR, 'mahsr.sqlite');
const DEMO_DATE = '2027-01-29'; // Asia/Kolkata
const IST_OFFSET_MIN = 5 * 60 + 30; // UTC+5:30

// ---- time helpers (never subtract strings) ----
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
// Base epoch (ms) for demo date 00:00 IST
const BASE_EPOCH_MS = Date.UTC(2027, 0, 29, 18, 30, 0, 0); // 2027-01-29 00:00 IST = 18:30 UTC prev day
// Actually compute: 2027-01-29 00:00:00 IST = 2027-01-28 18:30:00 UTC
function hhmmToEpoch(s, dayOffset = 0) {
  const mins = hhmmToMinutes(s);
  if (mins === null) return null;
  return BASE_EPOCH_MS + dayOffset * 86400000 + mins * 60000;
}
function epochToIstString(ms) {
  const d = new Date(ms);
  // IST = UTC + 5:30
  const istMs = ms + IST_OFFSET_MIN * 60000;
  const dd = new Date(istMs);
  const h = String(dd.getUTCHours()).padStart(2, '0');
  const m = String(dd.getUTCMinutes()).padStart(2, '0');
  return h + ':' + m;
}
// sql.js 1.10 Statement has get()/run()/step() but no all(); small helpers:
function dbAll(stmtSql, params = []) {
  const stmt = db.prepare(stmtSql);
  stmt.bind(params);
  const rows = [];
  while (stmt.step()) rows.push(stmt.getAsObject());
  stmt.free();
  return rows;
}
function dbGet(stmtSql, params = []) {
  const stmt = db.prepare(stmtSql);
  stmt.bind(params);
  let row = undefined;
  if (stmt.step()) row = stmt.getAsObject();
  stmt.free();
  return row;
}
// Explicit transaction wrapper (sql.js db.run(callback) is not a transaction wrapper).
function transaction(fn) {
  db.exec('BEGIN');
  try {
    const result = fn();
    db.exec('COMMIT');
    return result;
  } catch (e) {
    try { db.exec('ROLLBACK'); } catch (_) {}
    throw e;
  }
}

// ---- load scenario ----
const scenario = JSON.parse(fs.readFileSync(SCENARIO_PATH, 'utf8'));
const stations = {};
for (const s of scenario.stations) {
  stations[s[0]] = { id: s[0], name: s[1], lat: s[2], lon: s[3] };
}
const servicesById = {};
for (const svc of scenario.services) {
  servicesById[svc.id] = svc;
}

// ---- build directed edges (legs) from service stops ----
// An edge = boarding at stop i, alighting at stop j (j>i), requires dep at i and arr at j.
function buildEdges() {
  const edges = [];
  for (const svc of scenario.services) {
    const stops = svc.stops;
    for (let i = 0; i < stops.length; i++) {
      if (stops[i].dep == null) continue; // cannot board
      for (let j = i + 1; j < stops.length; j++) {
        if (stops[j].arr == null) continue; // cannot alight
        const segFares = svc.segmentFares.slice(i, j);
        const fare = segFares.reduce((a, b) => a + b, 0);
        edges.push({
          id: svc.id + ':' + i + '->' + j,
          serviceId: svc.id,
          railType: svc.railType,
          from: stops[i].station,
          to: stops[j].station,
          dep: stops[i].dep,
          arr: stops[j].arr,
          depMin: hhmmToMinutes(stops[i].dep),
          arrMin: hhmmToMinutes(stops[j].arr),
          fare,
          segmentStart: i,
          segmentEnd: j - 1, // inclusive segment indices used
          numSegments: j - i,
        });
      }
    }
  }
  return edges;
}
const EDGES = buildEdges();

// ---- seat map helpers ----
const seatLayout = scenario.seatLayout; // rows, letters, aisleBetween, windows
const formation = scenario.formation; // ["C1","C2","C3","C4"]
function coachSeats(coach) {
  const seats = [];
  for (const row of seatLayout.rows) {
    for (const letter of seatLayout.letters) {
      seats.push({ coach, row, letter, label: row + letter });
    }
  }
  return seats;
}
function allSeats() {
  const out = [];
  for (const coach of formation) {
    for (const s of coachSeats(coach)) out.push(s);
  }
  return out;
}
function seatKey(coach, row, letter) {
  return coach + '/' + row + letter;
}
function parseSeatLabel(label) {
  // "C2/12A" -> {coach:"C2",row:"12",letter:"A"}
  const m = /^([A-Z]\d+)\/(\d+)([A-Z])$/.exec(String(label));
  if (!m) return null;
  return { coach: m[1], row: m[2], letter: m[3] };
}

// ---- database setup ----
let db;
async function openDb() {
  const SQL = await initSqlJs();
  let existing = null;
  if (fs.existsSync(DB_PATH)) {
    existing = fs.readFileSync(DB_PATH);
  }
  db = new SQL.Database(existing);
  db.exec(`
    PRAGMA journal_mode = WAL;
    CREATE TABLE IF NOT EXISTS stations (
      id TEXT PRIMARY KEY, name TEXT, lat REAL, lon REAL
    );
    CREATE TABLE IF NOT EXISTS services (
      id TEXT PRIMARY KEY, railType TEXT, date TEXT, equipmentId TEXT, formation TEXT, runRevision INTEGER DEFAULT 1
    );
    CREATE TABLE IF NOT EXISTS service_stops (
      serviceId TEXT, stopIndex INTEGER, stationId TEXT, arr TEXT, dep TEXT,
      PRIMARY KEY (serviceId, stopIndex)
    );
    CREATE TABLE IF NOT EXISTS segment_fares (
      serviceId TEXT, segmentIndex INTEGER, fare INTEGER,
      PRIMARY KEY (serviceId, segmentIndex)
    );
    CREATE TABLE IF NOT EXISTS seat_occupancy (
      runId TEXT, segmentIndex INTEGER, coach TEXT, seat TEXT,
      holdId TEXT, expiresAt INTEGER, bookingId TEXT,
      PRIMARY KEY (runId, segmentIndex, coach, seat)
    );
    CREATE TABLE IF NOT EXISTS holds (
      id TEXT PRIMARY KEY, ownerSession TEXT, journeyId TEXT, revision INTEGER,
      seats TEXT, expiresAt INTEGER, createdAt INTEGER
    );
    CREATE TABLE IF NOT EXISTS bookings (
      id TEXT PRIMARY KEY, ownerSession TEXT, holdId TEXT, idempotencyKey TEXT,
      passengers TEXT, status TEXT, createdAt INTEGER, updatedAt INTEGER
    );
    CREATE TABLE IF NOT EXISTS booking_legs (
      bookingId TEXT, legIndex INTEGER, serviceId TEXT, fromStation TEXT, toStation TEXT,
      dep TEXT, arr TEXT, coach TEXT, seat TEXT, fare INTEGER
    );
    CREATE TABLE IF NOT EXISTS trip_state (
      tripId TEXT PRIMARY KEY, platform INTEGER, zone TEXT, revision INTEGER DEFAULT 1
    );
    CREATE TABLE IF NOT EXISTS alerts (
      id INTEGER PRIMARY KEY AUTOINCREMENT, tripId TEXT, type TEXT, previous TEXT, current TEXT,
      serviceTime TEXT, createdAt INTEGER
    );
    CREATE TABLE IF NOT EXISTS meta (key TEXT PRIMARY KEY, value TEXT);
  `);
  // Migration for existing demo DBs: delayMinutes on trip_state.
  try { db.exec('ALTER TABLE trip_state ADD COLUMN delayMinutes INTEGER DEFAULT 0'); } catch (_) {}
  seedIfEmpty();
}
function seedIfEmpty() {
  const count = (dbGet('SELECT COUNT(*) AS c FROM services') || { c: 0 }).c;
  if (count > 0) return;
  const insSvc = db.prepare('INSERT INTO services (id, railType, date, equipmentId, formation, runRevision) VALUES (?,?,?,?,?,?)');
  const insStop = db.prepare('INSERT INTO service_stops (serviceId, stopIndex, stationId, arr, dep) VALUES (?,?,?,?,?)');
  const insFare = db.prepare('INSERT INTO segment_fares (serviceId, segmentIndex, fare) VALUES (?,?,?)');
  const insSeat = db.prepare('INSERT OR IGNORE INTO seat_occupancy (runId, segmentIndex, coach, seat, holdId, expiresAt, bookingId) VALUES (?,?,?,?,NULL,NULL,NULL)');
  const insStation = db.prepare('INSERT OR IGNORE INTO stations (id, name, lat, lon) VALUES (?,?,?,?)');
  for (const s of Object.values(stations)) insStation.run([s.id, s.name, s.lat, s.lon]);
  const now = Date.now();
  for (const svc of scenario.services) {
    insSvc.run([svc.id, svc.railType, DEMO_DATE, 'EQ-' + svc.id, JSON.stringify(scenario.formation), 1]);
    svc.stops.forEach((st, idx) => insStop.run([svc.id, idx, st.station, st.arr || null, st.dep || null]));
    svc.segmentFares.forEach((f, idx) => insFare.run([svc.id, idx, f]));
    // seed seats: all coaches, all seats, all segments of this service
    const numSegments = Math.max(0, svc.stops.length - 1);
    for (let seg = 0; seg < numSegments; seg++) {
      for (const coach of scenario.formation) {
        for (const s of coachSeats(coach)) {
          insSeat.run([svc.id, seg, coach, s.row + s.letter]);
        }
      }
    }
  }
  db.prepare('INSERT OR IGNORE INTO meta (key, value) VALUES (?,?)').run(['demoDate', DEMO_DATE]);
  db.prepare('INSERT OR IGNORE INTO meta (key, value) VALUES (?,?)').run(['clock', scenario.clock]);
  db.prepare('INSERT OR IGNORE INTO meta (key, value) VALUES (?,?)').run(['createdAt', String(now)]);
  saveDb();
}

function saveDb() {
  try {
    fs.writeFileSync(DB_PATH, Buffer.from(db.export()));
  } catch (e) {
    console.warn('db save failed:', e.message);
  }
}

// ---- search ----
function minutesDiff(later, earlier) {
  // later/earlier are HH:MM; handles next-day wrap by assuming later >= earlier within a journey day
  let l = hhmmToMinutes(later);
  let e = hhmmToMinutes(earlier);
  if (l === null || e === null) return null;
  if (l < e) l += 1440; // next day
  return l - e;
}
function journeyDurationMin(legs) {
  // from first dep to last arr
  let total = 0;
  let start = null, end = null;
  for (const leg of legs) {
    const d = hhmmToMinutes(leg.dep);
    const a = hhmmToMinutes(leg.arr);
    if (start === null) start = d;
    end = a;
  }
  if (start === null || end === null) return null;
  if (end < start) end += 1440;
  return end - start;
}

function freeSeatCount(runId, segmentIndex, now) {
  const row = dbGet(
    'SELECT COUNT(*) AS c FROM seat_occupancy WHERE runId=? AND segmentIndex=? AND bookingId IS NULL AND (holdId IS NULL OR expiresAt IS NULL OR expiresAt <= ?)',
    [runId, segmentIndex, now]
  );
  return (row && row.c) || 0;
}

function searchJourneys({ from, to, mode, party = 1, budgetCap, budgetTarget, stepFree, sort = 'time' }) {
  if (from === to) return [];
  const minInterchange = scenario.minimumInterchangeMinutes;
  const direct = [];
  const connections = [];
  const railOk = (rt) => mode === 'both' || rt === mode;

  for (const e of EDGES) {
    if (e.from !== from) continue;
    if (!railOk(e.railType)) continue;
    if (e.to === to) {
      direct.push({ legs: [e] });
    } else {
      for (const e2 of EDGES) {
        if (e2.from !== e.to) continue;
        if (e2.to !== to) continue;
        if (e2.serviceId === e.serviceId) continue;
        if (!railOk(e2.railType)) continue;
        // Same-day timetable: an interchange must arrive before it departs.
        const ic = e2.depMin - e.arrMin;
        if (ic === null || ic < minInterchange) continue;
        connections.push({ legs: [e, e2], interchange: ic });
      }
    }
  }

  const now = Date.now();
  const all = [...direct, ...connections].map((j) => {
    const fare = j.legs.reduce((s, l) => s + l.fare, 0);
    const dur = journeyDurationMin(j.legs);
    const changes = j.legs.length - 1;
    const walking = changes * 6; // indicative walk minutes between platforms
    // Whole-party confirmed capacity: sellable only if every segment of every
    // leg has at least `party` seats free (no booking, no active hold).
    let capacity = Infinity;
    for (const leg of j.legs) {
      for (let seg = leg.segmentStart; seg <= leg.segmentEnd; seg++) {
        capacity = Math.min(capacity, freeSeatCount(leg.serviceId, seg, now));
      }
    }
    return { ...j, fare, duration: dur, changes, walking, capacity };
  });

  // hard constraints
  let filtered = all.filter((j) => {
    if (budgetCap != null && j.fare > budgetCap) return false;
    if (party > (j.capacity || 0)) return false; // never sell a missing leg
    return true;
  });

  // soft budget target: mark journeys over the target as "worthwhile exceptions"
  // with exact extra cost and time saved vs the cheapest within-budget option.
  if (budgetTarget != null) {
    const withinBudget = filtered.filter((j) => j.fare <= budgetTarget);
    const bestWithin = withinBudget.reduce((best, j) => (j.fare < best.fare ? j : best), withinBudget[0]);
    if (bestWithin) {
      const bestArrMin = hhmmToMinutes(bestWithin.legs[bestWithin.legs.length - 1].arr);
      for (const j of filtered) {
        if (j.fare > budgetTarget) {
          const jArrMin = hhmmToMinutes(j.legs[j.legs.length - 1].arr);
          j.exception = {
            extraCost: j.fare - budgetTarget,
            timeSaved: Math.max(0, bestArrMin - jArrMin),
            bestWithinFare: bestWithin.fare,
            bestWithinArr: bestWithin.legs[bestWithin.legs.length - 1].arr,
            journeyArr: j.legs[j.legs.length - 1].arr,
          };
        }
      }
    }
  }

  // sort
  if (sort === 'price') filtered.sort((a, b) => a.fare - b.fare || a.duration - b.duration);
  else if (sort === 'effort') filtered.sort((a, b) => a.changes - b.changes || a.duration - b.duration);
  else filtered.sort((a, b) => a.duration - b.duration || a.fare - b.fare);

  // inventory: check required seats available for party (use first seat choice later; here just mark feasible)
  // Attach price explanation
  for (const j of filtered) {
    j.explain = buildExplain(j);
  }
  return filtered;
}
function buildExplain(j) {
  const parts = [];
  for (const leg of j.legs) {
    const svc = servicesById[leg.serviceId];
    parts.push(leg.serviceId + ' ' + (leg.railType === 'bullet' ? 'Bullet' : 'Regular') +
      ' ' + stations[leg.from].name + '→' + stations[leg.to].name +
      ' ' + leg.dep + '–' + leg.arr + ' ₹' + leg.fare);
  }
  return parts.join(' · ');
}

// ---- express app ----
const app = express();
app.use(cors());
app.use(express.json());

// health
app.get('/api/health', (req, res) => res.json({ ok: true, demoDate: DEMO_DATE, clock: scenario.clock }));

// scenario / reference data
app.get('/api/scenario', (req, res) => res.json(scenario));
app.get('/api/stations', (req, res) => res.json(Object.values(stations)));

// search
app.get('/api/search', (req, res) => {
  try {
    const { from, to, mode = 'bullet', party, budget, budgetTarget, stepFree, sort } = req.query;
    if (!from || !to) return res.status(400).json({ error: 'from and to required' });
    const results = searchJourneys({
      from, to, mode, party: parseInt(party || '1', 10),
      budgetCap: budget != null ? parseInt(budget, 10) : null,
      budgetTarget: budgetTarget != null ? parseInt(budgetTarget, 10) : null,
      stepFree: stepFree === 'true',
      sort,
    });
    res.json({ from, to, date: DEMO_DATE, mode, count: results.length, journeys: results });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// seats for a run
app.get('/api/runs/:id/seats', (req, res) => {
  try {
    const { id } = req.params;
    const { from, to } = req.query;
    const svc = servicesById[id];
    if (!svc) return res.status(404).json({ error: 'unknown run' });
    const stops = svc.stops;
    const fromIdx = stops.findIndex((s) => s.station === from);
    const toIdx = stops.findIndex((s) => s.station === to);
    if (fromIdx < 0 || toIdx < 0 || fromIdx >= toIdx) {
      return res.status(400).json({ error: 'invalid from/to for this run' });
    }
    const segments = [];
    for (let seg = fromIdx; seg < toIdx; seg++) segments.push(seg);
    const formationList = scenario.formation;
    const availability = [];
    for (const coach of formationList) {
      const coachSeats = [];
      for (const row of seatLayout.rows) {
        for (const letter of seatLayout.letters) {
          const label = row + letter;
          let free = true;
          for (const seg of segments) {
            const occ = dbGet('SELECT bookingId FROM seat_occupancy WHERE runId=? AND segmentIndex=? AND coach=? AND seat=?', [id, seg, coach, label]);
            if (occ && occ.bookingId) { free = false; break; }
          }
          coachSeats.push({ label, row, letter, free, coach, window: seatLayout.windows.includes(letter) });
        }
      }
      availability.push({ coach, seats: coachSeats });
    }
    res.json({ runId: id, from, to, segments, formation: formationList, seatLayout, availability });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// create a hold
app.post('/api/holds', (req, res) => {
  try {
    const { journeyId, revision, seats, ownerSession, ttlMinutes = 10 } = req.body;
    if (!journeyId || !seats || !ownerSession) return res.status(400).json({ error: 'journeyId, seats, ownerSession required' });
    const idempotencyKey = req.body.idempotencyKey || crypto.randomBytes(16).toString('hex');
    const holdId = 'hold_' + crypto.randomBytes(8).toString('hex');
    const now = Date.now();
    const expiresAt = now + ttlMinutes * 60000;

    let success = true;
    let holdErr = '';
    try {
      transaction(() => {
        // check each seat is still free on all its segments (taken by booking or by an active hold)
        for (const s of seats) {
          const occ = dbGet('SELECT bookingId, holdId, expiresAt FROM seat_occupancy WHERE runId=? AND segmentIndex=? AND coach=? AND seat=?', [s.serviceId, s.segmentIndex, s.coach, s.seat]);
          const takenByBooking = occ && occ.bookingId;
          const takenByHold = occ && occ.holdId && occ.expiresAt && now < occ.expiresAt;
          if (takenByBooking || takenByHold) throw new Error('conflict: ' + s.serviceId + ' ' + s.coach + '/' + s.seat);
        }
        for (const s of seats) {
          db.prepare('UPDATE seat_occupancy SET holdId=?, expiresAt=?, bookingId=NULL WHERE runId=? AND segmentIndex=? AND coach=? AND seat=?')
            .run([holdId, expiresAt, s.serviceId, s.segmentIndex, s.coach, s.seat]);
        }
        db.prepare('INSERT OR REPLACE INTO holds (id, ownerSession, journeyId, revision, seats, expiresAt, createdAt) VALUES (?,?,?,?,?,?,?)')
          .run([holdId, ownerSession, journeyId, revision, JSON.stringify(seats), expiresAt, now]);
        return true;
      });
    } catch (err) {
      success = false;
      holdErr = err.message;
    }
    if (!success) {
      return res.status(409).json({ error: holdErr || 'some seats were taken; refresh availability' });
    }
    saveDb();
    res.json({ holdId, expiresAt, ttlMinutes, idempotencyKey });
  } catch (err) {
    res.status(409).json({ error: err.message || 'hold failed' });
  }
});

// confirm booking
app.post('/api/bookings', (req, res) => {
  try {
    const { holdId, ownerSession, passengers, idempotencyKey } = req.body;
    if (!holdId || !ownerSession || !passengers || !idempotencyKey)
      return res.status(400).json({ error: 'holdId, ownerSession, passengers, idempotencyKey required' });

    const existing = dbGet('SELECT * FROM bookings WHERE idempotencyKey=?', [idempotencyKey]);
    if (existing) {
      return res.json({ bookingId: existing.id, status: existing.status, retried: true });
    }

    let bookingId;
    try {
      transaction(() => {
        const hold = dbGet('SELECT * FROM holds WHERE id=? AND ownerSession=?', [holdId, ownerSession]);
        if (!hold) throw new Error('hold not found for this session');
        const now = Date.now();
        if (now > hold.expiresAt) {
          releaseHoldSeats(hold.id);
          throw new Error('hold expired');
        }
        const seats = JSON.parse(hold.seats);
        bookingId = 'bk_' + crypto.randomBytes(8).toString('hex');
        db.prepare('INSERT INTO bookings (id, ownerSession, holdId, idempotencyKey, passengers, status, createdAt, updatedAt) VALUES (?,?,?,?,?,?,?,?)')
          .run([bookingId, ownerSession, holdId, idempotencyKey, JSON.stringify(passengers), 'booked', now, now]);
        // Server-priced fare: segment fare from the fare table; client-supplied fare is ignored.
        const segFare = (serviceId, segmentIndex) => {
          const row = dbGet('SELECT fare FROM segment_fares WHERE serviceId=? AND segmentIndex=?', [serviceId, segmentIndex]);
          return (row && row.fare) || 0;
        };
        for (const s of seats) {
          db.prepare('UPDATE seat_occupancy SET holdId=NULL, bookingId=?, expiresAt=NULL WHERE runId=? AND segmentIndex=? AND coach=? AND seat=? AND holdId=?')
            .run([bookingId, s.serviceId, s.segmentIndex, s.coach, s.seat, holdId]);
        }
        db.prepare('DELETE FROM holds WHERE id=?').run([holdId]);
        let li = 0;
        for (const s of seats) {
          db.prepare('INSERT INTO booking_legs (bookingId, legIndex, serviceId, fromStation, toStation, dep, arr, coach, seat, fare) VALUES (?,?,?,?,?,?,?,?,?,?)')
            .run([bookingId, li++, s.serviceId, s.from, s.to, s.dep, s.arr, s.coach, s.seat, segFare(s.serviceId, s.segmentIndex)]);
        }
        // initial live trip state (platform/zone). zone derived from the booked coach + platform order.
        const first = seats[0] || {};
        const initZone = defaultZoneForService(first.serviceId, first.coach);
        db.prepare('INSERT OR REPLACE INTO trip_state (tripId, platform, zone, delayMinutes, revision) VALUES (?,?,?,0,1)')
          .run([bookingId, scenario.initialPlatform, initZone]);
        return bookingId;
      });
    } catch (err) {
      return res.status(409).json({ error: err && err.message ? err.message : 'booking failed' });
    }
    saveDb();
    res.json({ bookingId, status: 'booked' });
  } catch (err) {
    res.status(409).json({ error: err.message || 'booking failed' });
  }
});

function releaseHoldSeats(holdId) {
  const hold = dbGet('SELECT * FROM holds WHERE id=?', [holdId]);
  if (!hold) return;
  const seats = JSON.parse(hold.seats);
  for (const s of seats) {
    db.prepare('UPDATE seat_occupancy SET holdId=NULL, expiresAt=NULL WHERE runId=? AND segmentIndex=? AND coach=? AND seat=? AND holdId=?')
      .run([s.serviceId, s.segmentIndex, s.coach, s.seat, holdId]);
  }
  db.prepare('DELETE FROM holds WHERE id=?').run([holdId]);
  saveDb();
}

// release expired holds (call periodically)
app.post('/api/admin/release-expired-holds', (req, res) => {
  const now = Date.now();
  const expired = dbAll('SELECT id FROM holds WHERE expiresAt < ?', [now]);
  for (const h of expired) releaseHoldSeats(h.id);
  saveDb();
  res.json({ released: expired.length });
});

// trip snapshot
app.get('/api/trips/:id', (req, res) => {
  try {
    const { id } = req.params;
    const b = dbGet('SELECT * FROM bookings WHERE id=?', [id]);
    if (!b) return res.status(404).json({ error: 'booking not found' });
    const legs = dbAll('SELECT * FROM booking_legs WHERE bookingId=? ORDER BY legIndex', [id]);
    const hold = dbGet('SELECT * FROM holds WHERE id=?', [b.holdId]);
    const ts = dbGet('SELECT * FROM trip_state WHERE tripId=?', [id]) || {};
    const revision = ts.revision || 1; // shared demo revision
    const firstLeg = legs[0] || {};
    const svc = servicesById[firstLeg.serviceId];
    const platform = ts.platform != null ? ts.platform : scenario.initialPlatform;
    const zone = ts.zone || defaultZoneForService(firstLeg.serviceId, firstLeg.coach);
    res.json({
      tripId: b.id,
      bookingId: b.id,
      status: b.status,
      passengers: JSON.parse(b.passengers || '[]'),
      createdAt: b.createdAt,
      revision,
      service: svc ? { id: svc.id, railType: svc.railType } : null,
      legs,
      platform,
      zone,
      delayMinutes: ts.delayMinutes || 0,
      date: DEMO_DATE,
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

function zoneForCoachOnPlatform(serviceId, coachId, platform) {
  if (!serviceId || !coachId) return 'D';
  const pf = scenario.platformZoneOrder[String(platform)] || [];
  const idx = scenario.formation.indexOf(coachId);
  return pf[idx] != null ? pf[idx] : 'D';
}
function defaultZoneForService(serviceId, coachId) {
  return zoneForCoachOnPlatform(serviceId, coachId, scenario.initialPlatform);
}
function defaultZoneForServiceByPlatform(serviceId, coachId, platform) {
  return zoneForCoachOnPlatform(serviceId, coachId, platform);
}

// events for a trip (poll by revision / after)
app.get('/api/trips/:id/events', (req, res) => {
  const { id } = req.params;
  const { after } = req.query;
  const rows = dbAll('SELECT * FROM alerts WHERE tripId=? ORDER BY id', [id]);
  let filtered = rows;
  if (after != null) {
    const n = parseInt(after, 10);
    if (!isNaN(n)) filtered = rows.filter((r) => r.id > n);
  }
  res.json({ tripId: id, revision: 1, events: filtered, count: filtered.length });
});

// demo event injector (platform change, delay, etc.)
app.post('/api/demo/events', (req, res) => {
  try {
    const { tripId, type, current, serviceTime, previous } = req.body;
    const now = Date.now();
    const ts = dbGet('SELECT * FROM trip_state WHERE tripId=?', [tripId]) || {};
    const revision = (ts.revision || 0) + 1;
    let platform = ts.platform; let zone = ts.zone; let delayMinutes = ts.delayMinutes || 0;
    if (type === 'platform_change') {
      platform = current != null ? parseInt(current, 10) : platform;
      const legs = dbAll('SELECT * FROM booking_legs WHERE bookingId=? ORDER BY legIndex LIMIT 1', [tripId]);
      const svc = legs && legs[0] ? servicesById[legs[0].serviceId] : null;
      const coach = legs && legs[0] ? legs[0].coach : null;
      zone = defaultZoneForServiceByPlatform(svc ? svc.id : null, coach, platform);
    } else if (type === 'delay_minutes') {
      delayMinutes = current != null ? parseInt(current, 10) : delayMinutes;
    } else if (type === 'board') {
      db.prepare('UPDATE bookings SET status=?, updatedAt=? WHERE id=?').run(['boarded', now, tripId]);
    } else if (type === 'arrive') {
      db.prepare('UPDATE bookings SET status=?, updatedAt=? WHERE id=?').run(['arrived', now, tripId]);
    }
    db.prepare('INSERT OR REPLACE INTO trip_state (tripId, platform, zone, delayMinutes, revision) VALUES (?,?,?,?,?)')
      .run([tripId, platform, zone, delayMinutes, revision]);
    db.prepare('INSERT INTO alerts (tripId, type, previous, current, serviceTime, createdAt) VALUES (?,?,?,?,?,?)')
      .run([tripId, type, previous || null, current || null, serviceTime || null, now]);
    saveDb();
    res.json({ ok: true, revision, platform, zone });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// voice guide
app.post('/api/guide', (req, res) => {
  try {
    const { intent, tripId, lastLandmark, query } = req.body;
    let trip = tripId ? dbGet('SELECT * FROM bookings WHERE id=?', [tripId]) : null;
    const legs = trip ? dbAll('SELECT * FROM booking_legs WHERE bookingId=? ORDER BY legIndex', [tripId]) : [];
    if (trip) {
      const ts = dbGet('SELECT * FROM trip_state WHERE tripId=?', [tripId]) || {};
      trip.platform = ts.platform != null ? ts.platform : scenario.initialPlatform;
      trip.zone = ts.zone || defaultZoneForService(legs[0] && legs[0].serviceId);
    }
    const answer = guideAnswer(intent || query, trip, legs, lastLandmark);
    res.json({ answer, followups: answer.followups, spoken: answer.spoken });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

function guideAnswer(input, trip, legs, lastLandmark) {
  const q = String(input || '').toLowerCase();
  const platform = (trip && trip.platform != null) ? trip.platform : scenario.initialPlatform;
  let zone = (trip && trip.zone) || 'D';
  const first = legs && legs[0] ? legs[0] : {};
  const coach = first.coach || 'C2';
  const seat = first.seat || '12A';
  if ((!trip || !trip.zone) && first.serviceId) {
    zone = defaultZoneForService(first.serviceId, first.coach);
  }
  let spoken = '';
  let followups = ['Which platform?', 'How do I get there?', 'Repeat', 'Where is my seat?'];
  if (q.includes('platform')) {
    spoken = `Platform ${platform}. Coach ${coach} is expected in Zone ${zone}.`;
  } else if (q.includes('how do i get there') || q.includes('get there')) {
    spoken = `Proceed through security to Gate ${platform}, then to Zone ${zone} for Coach ${coach}. Step-free route uses the lift.`;
  } else if (q.includes('repeat')) {
    spoken = `Repeating: Platform ${platform}, Zone ${zone}. Coach ${coach}, seat ${seat}.`;
  } else if (q.includes('where is my seat') || q.includes('seat')) {
    spoken = `Your seat is Coach ${coach}, seat ${seat}.`;
  } else if (trip) {
    const eta = first.arr ? `, expected ${first.arr}` : '';
    spoken = `Your trip ${trip.id} is ${trip.status}${eta}. Next action: proceed to the station.`;
  } else {
    spoken = `I can help with: Which platform? How do I get there? Repeat. Or ask for station assistance.`;
  }
  return { spoken, followups };
}

// Serve built client in production through a single origin; /api routes take precedence.
app.use(express.static(path.join(__dirname, 'dist')));
app.get('/*', (req, res) => {
  if (req.path.startsWith('/api/')) return res.status(404).json({ error: 'not found' });
  res.sendFile(path.join(__dirname, 'dist', 'index.html'));
});

const PORT = process.env.PORT || 3000;
openDb().then(() => {
  app.listen(PORT, () => {
    console.log(`MAHSR Connect server listening on http://localhost:${PORT}`);
  });
});

module.exports = { app, hhmmToMinutes, hhmmToEpoch, searchJourneys };
