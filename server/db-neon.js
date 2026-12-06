// Neon PostgreSQL persistence adapter for Render / cloud deployments.
// Activated when DATABASE_URL is set and MAHSR_DB_PATH is not overriding for local tests.
const { Pool } = require('pg');

let pool = null;
let pendingSave = null;
let saving = false;

function isNeonEnabled() {
  return Boolean(process.env.DATABASE_URL && !process.env.MAHSR_DB_PATH);
}

function getPool() {
  if (!isNeonEnabled()) return null;
  if (!pool) {
    const conn = process.env.DATABASE_URL;
    const needsSsl = /neon\.tech|sslmode=require|render\.com/i.test(conn);
    pool = new Pool({
      connectionString: conn,
      ssl: needsSsl ? { rejectUnauthorized: false } : undefined,
      max: 5,
    });
  }
  return pool;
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
  const p = getPool();
  if (!p) return null;
  try {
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
  const p = getPool();
  if (!p) {
    pendingSave = null;
    return;
  }
  saving = true;
  const buf = pendingSave;
  pendingSave = null;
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
  }
}

module.exports = {
  isNeonEnabled,
  loadNeonSnapshot,
  saveNeonSnapshot,
  closeNeon,
};
