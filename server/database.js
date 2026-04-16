// ═══════════════════════════════════════════════════════════════════════════════
// DEBATE CASCADE — SQLite Database Layer
// Handles user accounts, debate history, and stats persistence
// ═══════════════════════════════════════════════════════════════════════════════
import Database from "better-sqlite3";
import bcrypt from "bcryptjs";
import path from "path";
import { fileURLToPath } from "url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const DB_PATH = path.join(__dirname, "..", "debate_cascade.db");

// ─── Initialize Database ──────────────────────────────────────────────────────
const db = new Database(DB_PATH);

// Enable WAL mode for better concurrent read performance
db.pragma("journal_mode = WAL");
db.pragma("foreign_keys = ON");

// ─── Create Tables ────────────────────────────────────────────────────────────
db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    email TEXT UNIQUE NOT NULL,
    name TEXT NOT NULL,
    password_hash TEXT NOT NULL,
    created_at TEXT DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS debates (
    id TEXT PRIMARY KEY,
    user_id INTEGER NOT NULL,
    question TEXT NOT NULL,
    answer TEXT,
    decision TEXT,
    uncertainty REAL,
    trace TEXT,
    model TEXT,
    live_type TEXT,
    rag_sources TEXT,
    timestamp TEXT,
    date TEXT,
    created_at TEXT DEFAULT (datetime('now')),
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS stats (
    user_id INTEGER PRIMARY KEY,
    total_debates INTEGER DEFAULT 0,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE INDEX IF NOT EXISTS idx_debates_user ON debates(user_id);
`);

console.log("   💾 SQLite database initialized at:", DB_PATH);

// ═══════════════════════════════════════════════════════════════════════════════
// USER OPERATIONS
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Register a new user. Returns the user object or throws on duplicate email.
 */
export function registerUser(email, name, password) {
  const existing = db.prepare("SELECT id FROM users WHERE email = ?").get(email);
  if (existing) {
    throw new Error("Account already exists with this email.");
  }

  const hash = bcrypt.hashSync(password, 10);
  const result = db.prepare(
    "INSERT INTO users (email, name, password_hash) VALUES (?, ?, ?)"
  ).run(email, name, hash);

  // Initialize stats row
  db.prepare("INSERT INTO stats (user_id, total_debates) VALUES (?, 0)").run(
    result.lastInsertRowid
  );

  return {
    id: result.lastInsertRowid,
    email,
    name,
  };
}

/**
 * Authenticate a user. Returns user object or throws on failure.
 */
export function loginUser(email, password) {
  const row = db.prepare("SELECT * FROM users WHERE email = ?").get(email);
  if (!row) {
    throw new Error("Account not found. Please register.");
  }
  if (!bcrypt.compareSync(password, row.password_hash)) {
    throw new Error("Invalid credentials.");
  }
  return {
    id: row.id,
    email: row.email,
    name: row.name,
  };
}

// ═══════════════════════════════════════════════════════════════════════════════
// DEBATE OPERATIONS
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Save a debate for a user.
 */
export function saveDebate(userId, debate) {
  db.prepare(`
    INSERT INTO debates (id, user_id, question, answer, decision, uncertainty, trace, model, live_type, rag_sources, timestamp, date)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    debate.id,
    userId,
    debate.question,
    debate.answer || null,
    debate.decision || null,
    debate.uncertainty || null,
    JSON.stringify(debate.trace || []),
    debate.model || null,
    debate.liveType || null,
    JSON.stringify(debate.ragSources || []),
    debate.timestamp || null,
    debate.date || null
  );

  // Increment stats
  db.prepare(
    "UPDATE stats SET total_debates = total_debates + 1 WHERE user_id = ?"
  ).run(userId);
}

/**
 * Get all debates for a user, ordered by most recent first.
 */
export function getDebates(userId) {
  const rows = db
    .prepare("SELECT * FROM debates WHERE user_id = ? ORDER BY created_at DESC")
    .all(userId);

  return rows.map((row) => ({
    id: row.id,
    question: row.question,
    answer: row.answer,
    decision: row.decision,
    uncertainty: row.uncertainty,
    trace: JSON.parse(row.trace || "[]"),
    model: row.model,
    liveType: row.live_type,
    ragSources: JSON.parse(row.rag_sources || "[]"),
    timestamp: row.timestamp,
    date: row.date,
  }));
}

/**
 * Delete a single debate.
 */
export function deleteDebate(userId, debateId) {
  const result = db
    .prepare("DELETE FROM debates WHERE id = ? AND user_id = ?")
    .run(debateId, userId);

  if (result.changes > 0) {
    db.prepare(
      "UPDATE stats SET total_debates = MAX(total_debates - 1, 0) WHERE user_id = ?"
    ).run(userId);
  }

  return result.changes > 0;
}

/**
 * Clear all debates for a user.
 */
export function clearDebates(userId) {
  const count = db
    .prepare("SELECT COUNT(*) as cnt FROM debates WHERE user_id = ?")
    .get(userId);

  db.prepare("DELETE FROM debates WHERE user_id = ?").run(userId);
  db.prepare("UPDATE stats SET total_debates = 0 WHERE user_id = ?").run(
    userId
  );

  return count?.cnt || 0;
}

/**
 * Get stats for a user.
 */
export function getUserStats(userId) {
  const row = db
    .prepare("SELECT total_debates FROM stats WHERE user_id = ?")
    .get(userId);
  return { totalDebates: row?.total_debates || 0 };
}
