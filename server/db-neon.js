// Neon PostgreSQL persistence adapter for Render / cloud & local deployments.
// Activated when DATABASE_URL is set and MAHSR_DB_PATH is not overriding for local tests.
const dns = require('dns');
const { Pool } = require('pg');

let pool = null;
let poolPromise = null;
let pendingSave = null;
let saving = false;

function isNeonEnabled() {
  return Boolean(process.env.DATABASE_URL && !process.env.MAHSR_DB_PATH);
}

async function resolveHostWithFallback(hostname) {
  try {
    await dns.promises.lookup(hostname);
    return hostname;
  } catch {
    const resolver = new dns.Resolver();
    resolver.setServers(['8.8.8.8', '1.1.1.1']);
    const ips = await new Promise((resolve, reject) =>
      resolver.resolve4(hostname, (err, addrs) => (err ? reject(err) : resolve(addrs)))
    );
    return ips[0];
  }
}

async function getPool() {
  if (!isNeonEnabled()) return null;
  if (pool) return pool;
  if (!poolPromise) {
    poolPromise = (async () => {
      const conn = process.env.DATABASE_URL;
      const needsSsl = /neon\.tech|sslmode=require|render\.com/i.test(conn);
      const u = new URL(conn);
      const resolvedHost = await resolveHostWithFallback(u.hostname);
      pool = new Pool({
        host: resolvedHost,
        port: Number(u.port || 5432),
        user: decodeURIComponent(u.username),
        password: decodeURIComponent(u.password),
        database: u.pathname.replace(/^\//, ''),
        ssl: needsSsl ? { rejectUnauthorized: false, servername: u.hostname } : undefined,
        max: 5,
      });
      return pool;
    })().catch((err) => {
      poolPromise = null;
      throw err;
    });
  }
  return poolPromise;
}

async function ensureSchema(p) {
  await p.query(`
    CREATE TABLE IF NOT EXISTS mahsr_db_snapshots (
      id TEXT PRIMARY KEY,
      payload BYTEA NOT NULL,
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `);
}

async function loadNeonSnapshot(snapshotId = 'primary') {
  try {
    const p = await getPool();
    if (!p) return null;
    await ensureSchema(p);
    const res = await p.query('SELECT payload FROM mahsr_db_snapshots WHERE id = $1', [snapshotId]);
    if (res.rows && res.rows[0] && res.rows[0].payload) {
      return Buffer.from(res.rows[0].payload);
    }
    return null;
  } catch (err) {
    console.warn('Neon snapshot load failed, falling back to local sql.js:', err.message);
    return null;
  }
}

async function flushSave(snapshotId = 'primary') {
  if (saving || !pendingSave) return;
  saving = true;
  let p = null;
  try {
    p = await getPool();
  } catch (err) {
    console.warn('Neon pool init failed:', err.message);
    saving = false;
    pendingSave = null;
    return;
  }
  if (!p) {
    saving = false;
    pendingSave = null;
    return;
  }
  const buf = pendingSave;
  pendingSave = null;
  if (!buf) {
    saving = false;
    return;
  }
  try {
    await ensureSchema(p);
    await p.query(
      `INSERT INTO mahsr_db_snapshots (id, payload, updated_at)
       VALUES ($1, $2, NOW())
       ON CONFLICT (id) DO UPDATE SET payload = EXCLUDED.payload, updated_at = NOW()`,
      [snapshotId, buf]
    );
  } catch (err) {
    console.warn('Neon snapshot save failed:', err.message);
  } finally {
    saving = false;
    if (pendingSave) void flushSave(snapshotId);
  }
}

function saveNeonSnapshot(buf, snapshotId = 'primary') {
  if (!isNeonEnabled()) return;
  pendingSave = Buffer.from(buf);
  void flushSave(snapshotId);
}

async function closeNeon() {
  if (pool) {
    await pool.end();
    pool = null;
    poolPromise = null;
  }
}

module.exports = {
  isNeonEnabled,
  loadNeonSnapshot,
  saveNeonSnapshot,
  closeNeon,
};
