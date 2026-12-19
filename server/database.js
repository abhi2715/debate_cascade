// ═══════════════════════════════════════════════════════════════════════════════
// DEBATE CASCADE — Postgres Database Layer (Supabase)
// Handles user accounts, debate history, and stats persistence.
//
// Data lives in a hosted Postgres database (Supabase) instead of a local SQLite
// file, because Render's free tier wipes the local disk on every sleep/redeploy.
// Set DATABASE_URL to the Supabase "Session pooler" connection string.
// ═══════════════════════════════════════════════════════════════════════════════
import pg from "pg";
import bcrypt from "bcryptjs";
import dotenv from "dotenv";

dotenv.config();

// Return BIGINT (e.g. user ids, counts) as JS numbers instead of strings
pg.types.setTypeParser(20, (v) => parseInt(v, 10));

const DATABASE_URL = process.env.DATABASE_URL;

const pool = DATABASE_URL
  ? new pg.Pool({
      connectionString: DATABASE_URL,
      ssl: { rejectUnauthorized: false },
      max: 5,
      idleTimeoutMillis: 30_000,
      connectionTimeoutMillis: 10_000,
    })
  : null;

if (pool) {
  pool.on("error", (err) => console.error("   💾 Postgres pool error:", err.message));
  console.log("   💾 Postgres database configured (DATABASE_URL)");
} else {
  console.warn("   💾 DATABASE_URL not set — accounts and debate history are disabled");
}

// Idempotent schema bootstrap — creates tables on first use so a fresh
// database (e.g. a new Supabase project) works without manual migrations.
const SCHEMA_SQL = `
  CREATE TABLE IF NOT EXISTS users (
    id            BIGSERIAL PRIMARY KEY,
    email         TEXT NOT NULL UNIQUE,
    name          TEXT NOT NULL,
    password_hash TEXT NOT NULL,
    created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
  );
  CREATE TABLE IF NOT EXISTS debates (
    id          TEXT PRIMARY KEY,
    user_id     BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    question    TEXT NOT NULL,
    answer      TEXT,
    decision    TEXT,
    uncertainty DOUBLE PRECISION,
    trace       JSONB,
    model       TEXT,
    live_type   TEXT,
    rag_sources JSONB,
    "timestamp" BIGINT,
    date        TEXT,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
  );
  CREATE INDEX IF NOT EXISTS idx_debates_user_created ON debates (user_id, created_at DESC);
`;

let schemaReady = null;
function ensureSchema() {
  if (!schemaReady) {
    schemaReady = pool.query(SCHEMA_SQL).then(
      () => console.log("   💾 Database schema ready"),
      (err) => {
        schemaReady = null; // retry on next query
        throw err;
      }
    );
  }
  return schemaReady;
}

async function query(text, params) {
  if (!pool) throw new Error("Database not configured. Set DATABASE_URL.");
  await ensureSchema();
  return pool.query(text, params);
}

/**
 * Cheap round-trip used by /api/health so uptime pings also keep the
 * Supabase project active.
 */
export async function pingDatabase() {
  if (!pool) return false;
  await pool.query("SELECT 1");
  return true;
}

// ═══════════════════════════════════════════════════════════════════════════════
// USER OPERATIONS
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Register a new user. Returns the user object or throws on duplicate email.
 */
export async function registerUser(email, name, password) {
  const hash = await bcrypt.hash(password, 10);
  try {
    const { rows } = await query(
      "INSERT INTO users (email, name, password_hash) VALUES ($1, $2, $3) RETURNING id",
      [email, name, hash]
    );
    return { id: rows[0].id, email, name };
  } catch (e) {
    if (e.code === "23505") throw new Error("Account already exists with this email.");
    throw e;
  }
}

/**
 * Authenticate a user. Returns user object or throws on failure.
 */
export async function loginUser(email, password) {
  const { rows } = await query("SELECT * FROM users WHERE email = $1", [email]);
  const row = rows[0];
  if (!row) {
    throw new Error("Account not found. Please register.");
  }
  if (!(await bcrypt.compare(password, row.password_hash))) {
    throw new Error("Invalid credentials.");
  }
  return { id: row.id, email: row.email, name: row.name };
}

// ═══════════════════════════════════════════════════════════════════════════════
// DEBATE OPERATIONS
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Save a debate for a user.
 */
export async function saveDebate(userId, debate) {
  await query(
    `INSERT INTO debates (id, user_id, question, answer, decision, uncertainty, trace, model, live_type, rag_sources, "timestamp", date)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)`,
    [
      debate.id,
      userId,
      debate.question,
      debate.answer || null,
      debate.decision || null,
      debate.uncertainty ?? null,
      JSON.stringify(debate.trace || []),
      debate.model || null,
      debate.liveType || null,
      JSON.stringify(debate.ragSources || []),
      debate.timestamp || null,
      debate.date || null,
    ]
  );
}

/**
 * Get all debates for a user, ordered by most recent first.
 */
export async function getDebates(userId) {
  const { rows } = await query(
    "SELECT * FROM debates WHERE user_id = $1 ORDER BY created_at DESC",
    [userId]
  );

  return rows.map((row) => ({
    id: row.id,
    question: row.question,
    answer: row.answer,
    decision: row.decision,
    uncertainty: row.uncertainty,
    trace: row.trace || [],
    model: row.model,
    liveType: row.live_type,
    ragSources: row.rag_sources || [],
    timestamp: row.timestamp,
    date: row.date,
  }));
}

/**
 * Delete a single debate.
 */
export async function deleteDebate(userId, debateId) {
  const result = await query(
    "DELETE FROM debates WHERE id = $1 AND user_id = $2",
    [debateId, userId]
  );
  return result.rowCount > 0;
}

/**
 * Clear all debates for a user. Returns how many were deleted.
 */
export async function clearDebates(userId) {
  const result = await query("DELETE FROM debates WHERE user_id = $1", [userId]);
  return result.rowCount;
}

/**
 * Get stats for a user.
 */
export async function getUserStats(userId) {
  const { rows } = await query(
    "SELECT COUNT(*) AS total FROM debates WHERE user_id = $1",
    [userId]
  );
  return { totalDebates: rows[0]?.total || 0 };
}
