import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';

const DATA_DIR = path.resolve(process.cwd(), 'server', 'data');
fs.mkdirSync(DATA_DIR, { recursive: true });

const DB_PATH = process.env.DB_PATH || path.join(DATA_DIR, 'fastfitness.sqlite');

export const db = new DatabaseSync(DB_PATH);

db.exec(`
  PRAGMA journal_mode = WAL;
  PRAGMA foreign_keys = ON;

  CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    email TEXT UNIQUE NOT NULL,
    name TEXT NOT NULL,
    password_hash TEXT NOT NULL,
    salt TEXT NOT NULL,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS sessions (
    token TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    created_at TEXT NOT NULL,
    expires_at TEXT NOT NULL,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS user_state (
    user_id TEXT PRIMARY KEY,
    state_json TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS ai_usage (
    subject_key TEXT NOT NULL,
    day_iso TEXT NOT NULL,
    used_count INTEGER NOT NULL DEFAULT 0,
    last_request_at INTEGER NOT NULL DEFAULT 0,
    PRIMARY KEY (subject_key, day_iso)
  );
`);

function hashPassword(password, salt) {
  return crypto.scryptSync(password, salt, 64).toString('hex');
}

export function getTodayUtcISO() {
  return new Date().toISOString().slice(0, 10);
}

export function createUser({ email, password, name }) {
  const normalizedEmail = email.trim().toLowerCase();
  const existing = db.prepare('SELECT id FROM users WHERE email = ?').get(normalizedEmail);
  if (existing) {
    return { error: 'Пользователь с таким email уже зарегистрирован.' };
  }

  const id = `usr_${crypto.randomBytes(8).toString('hex')}`;
  const salt = crypto.randomBytes(16).toString('hex');
  const passwordHash = hashPassword(password, salt);
  const now = new Date().toISOString();

  db.prepare(
    'INSERT INTO users (id, email, name, password_hash, salt, created_at) VALUES (?, ?, ?, ?, ?, ?)',
  ).run(id, normalizedEmail, name.trim() || 'Пользователь', passwordHash, salt, now);

  const session = createSession(id);
  return {
    user: { id, email: normalizedEmail, name: name.trim() || 'Пользователь' },
    token: session.token,
  };
}

export function authenticateUser({ email, password }) {
  const normalizedEmail = email.trim().toLowerCase();
  const row = db
    .prepare('SELECT id, email, name, password_hash, salt FROM users WHERE email = ?')
    .get(normalizedEmail);

  if (!row) {
    return { error: 'Неверный email или пароль.' };
  }

  const computed = hashPassword(password, row.salt);
  const a = Buffer.from(computed, 'hex');
  const b = Buffer.from(row.password_hash, 'hex');
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return { error: 'Неверный email или пароль.' };
  }

  const session = createSession(row.id);
  return {
    user: { id: row.id, email: row.email, name: row.name },
    token: session.token,
  };
}

export function createSession(userId) {
  const token = crypto.randomBytes(32).toString('hex');
  const now = new Date();
  const expires = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000);
  db.prepare(
    'INSERT INTO sessions (token, user_id, created_at, expires_at) VALUES (?, ?, ?, ?)',
  ).run(token, userId, now.toISOString(), expires.toISOString());
  return { token, expiresAt: expires.toISOString() };
}

export function getUserByToken(token) {
  if (!token) return null;
  const row = db
    .prepare(
      `SELECT u.id, u.email, u.name, s.expires_at
       FROM sessions s
       JOIN users u ON u.id = s.user_id
       WHERE s.token = ?`,
    )
    .get(token);

  if (!row) return null;
  if (new Date(row.expires_at).getTime() < Date.now()) {
    db.prepare('DELETE FROM sessions WHERE token = ?').run(token);
    return null;
  }
  return { id: row.id, email: row.email, name: row.name };
}

export function deleteSession(token) {
  if (!token) return;
  db.prepare('DELETE FROM sessions WHERE token = ?').run(token);
}

export function loadUserState(userId) {
  const row = db
    .prepare('SELECT state_json, updated_at FROM user_state WHERE user_id = ?')
    .get(userId);
  if (!row) return null;
  return {
    state: JSON.parse(row.state_json),
    updatedAt: row.updated_at,
  };
}

export function saveUserState(userId, state) {
  const now = new Date().toISOString();
  const json = JSON.stringify(state);
  db.prepare(
    `INSERT INTO user_state (user_id, state_json, updated_at)
     VALUES (?, ?, ?)
     ON CONFLICT(user_id) DO UPDATE SET state_json = excluded.state_json, updated_at = excluded.updated_at`,
  ).run(userId, json, now);
  return { updatedAt: now };
}

export function getAiUsage(subjectKey, dayIso = getTodayUtcISO()) {
  const row = db
    .prepare('SELECT used_count, last_request_at FROM ai_usage WHERE subject_key = ? AND day_iso = ?')
    .get(subjectKey, dayIso);
  return {
    usedCount: row ? Number(row.used_count) : 0,
    lastRequestAt: row ? Number(row.last_request_at) : 0,
  };
}

export function getGlobalAiUsage(dayIso = getTodayUtcISO()) {
  const row = db
    .prepare('SELECT COALESCE(SUM(used_count), 0) AS total FROM ai_usage WHERE day_iso = ?')
    .get(dayIso);
  return row ? Number(row.total) : 0;
}

export function incrementAiUsage(subjectKey, dayIso = getTodayUtcISO()) {
  const nowMs = Date.now();
  db.prepare(
    `INSERT INTO ai_usage (subject_key, day_iso, used_count, last_request_at)
     VALUES (?, ?, 1, ?)
     ON CONFLICT(subject_key, day_iso)
     DO UPDATE SET used_count = ai_usage.used_count + 1, last_request_at = excluded.last_request_at`,
  ).run(subjectKey, dayIso, nowMs);
  return getAiUsage(subjectKey, dayIso);
}

export { DB_PATH };
