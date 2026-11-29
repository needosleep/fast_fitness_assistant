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

  CREATE TABLE IF NOT EXISTS email_verifications (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    email TEXT NOT NULL,
    code_hash TEXT NOT NULL,
    expires_at TEXT NOT NULL,
    attempts INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS pro_orders (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    amount_rub INTEGER NOT NULL DEFAULT 499,
    status TEXT NOT NULL,
    provider TEXT NOT NULL,
    promo_code TEXT,
    created_at TEXT NOT NULL,
    paid_at TEXT,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  );
`);

// Safe, idempotent migrations for existing databases
function ensureColumn(table, column, definition) {
  const cols = db.prepare(`PRAGMA table_info(${table})`).all();
  if (!cols.some((c) => c.name === column)) {
    db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`);
  }
}

// Existing accounts created before verification rollout remain verified (DEFAULT 1)
ensureColumn('users', 'email_verified', 'INTEGER NOT NULL DEFAULT 1');
ensureColumn('users', 'is_pro', 'INTEGER NOT NULL DEFAULT 0');
ensureColumn('users', 'pro_activated_at', 'TEXT');
ensureColumn('users', 'pro_source', 'TEXT');
ensureColumn('pro_orders', 'external_payment_id', 'TEXT');

function hashPassword(password, salt) {
  return crypto.scryptSync(password, salt, 64).toString('hex');
}

function hashVerificationCode(code, userId) {
  return crypto.createHash('sha256').update(`${userId}:${code}`).digest('hex');
}

function generateSixDigitCode() {
  return String(crypto.randomInt(100000, 1000000));
}

function formatUserRow(row) {
  return {
    id: row.id,
    email: row.email,
    name: row.name,
    emailVerified: Boolean(row.email_verified),
    isPro: Boolean(row.is_pro),
    proActivatedAt: row.pro_activated_at || null,
  };
}

export function getTodayUtcISO() {
  return new Date().toISOString().slice(0, 10);
}

/**
 * Safely accepts the user's local calendar date (YYYY-MM-DD) so AI quota resets
 * at the user's local midnight together with their new daily chat, while preventing
 * arbitrary date spoofing (must be within ±1 calendar day of UTC).
 */
export function resolveQuotaDayISO(clientDate) {
  const utcDay = getTodayUtcISO();
  if (typeof clientDate !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(clientDate)) {
    return utcDay;
  }
  const clientMs = Date.parse(`${clientDate}T00:00:00Z`);
  const utcMs = Date.parse(`${utcDay}T00:00:00Z`);
  if (Number.isNaN(clientMs)) return utcDay;
  const diffDays = Math.abs(clientMs - utcMs) / (24 * 60 * 60 * 1000);
  return diffDays <= 1 ? clientDate : utcDay;
}

function createVerificationRecord(userId, email) {
  const code = generateSixDigitCode();
  const now = new Date();
  const expires = new Date(now.getTime() + 15 * 60 * 1000);
  const id = `ver_${crypto.randomBytes(8).toString('hex')}`;
  const codeHash = hashVerificationCode(code, userId);

  db.prepare('DELETE FROM email_verifications WHERE user_id = ?').run(userId);
  db.prepare(
    `INSERT INTO email_verifications (id, user_id, email, code_hash, expires_at, attempts, created_at)
     VALUES (?, ?, ?, ?, ?, 0, ?)`,
  ).run(id, userId, email, codeHash, expires.toISOString(), now.toISOString());

  return { code, expiresAt: expires.toISOString() };
}

export function registerPendingUser({ email, password, name }) {
  const normalizedEmail = email.trim().toLowerCase();
  const cleanName = name.trim() || 'Пользователь';
  const existing = db
    .prepare('SELECT id, email, name, email_verified FROM users WHERE email = ?')
    .get(normalizedEmail);

  if (existing && Number(existing.email_verified) === 1) {
    return { error: 'Пользователь с таким email уже зарегистрирован.' };
  }

  const salt = crypto.randomBytes(16).toString('hex');
  const passwordHash = hashPassword(password, salt);
  const now = new Date().toISOString();

  let userId;
  if (existing) {
    // Re-registration for previously unverified account: refresh credentials & resend code
    userId = existing.id;
    db.prepare(
      'UPDATE users SET name = ?, password_hash = ?, salt = ? WHERE id = ?',
    ).run(cleanName, passwordHash, salt, userId);
  } else {
    userId = `usr_${crypto.randomBytes(8).toString('hex')}`;
    db.prepare(
      `INSERT INTO users (id, email, name, password_hash, salt, created_at, email_verified, is_pro)
       VALUES (?, ?, ?, ?, ?, ?, 0, 0)`,
    ).run(userId, normalizedEmail, cleanName, passwordHash, salt, now);
  }

  const verification = createVerificationRecord(userId, normalizedEmail);
  return {
    userId,
    email: normalizedEmail,
    name: cleanName,
    code: verification.code,
    expiresAt: verification.expiresAt,
  };
}

export function resendEmailVerification(email) {
  const normalizedEmail = email.trim().toLowerCase();
  const user = db
    .prepare('SELECT id, email, name, email_verified FROM users WHERE email = ?')
    .get(normalizedEmail);

  if (!user) {
    return { error: 'Аккаунт с таким email не найден.' };
  }
  if (Number(user.email_verified) === 1) {
    return { error: 'Этот email уже подтверждён. Вы можете войти в аккаунт.' };
  }

  const latest = db
    .prepare(
      'SELECT created_at FROM email_verifications WHERE user_id = ? ORDER BY created_at DESC LIMIT 1',
    )
    .get(user.id);

  if (latest) {
    const elapsedSec = Math.floor((Date.now() - new Date(latest.created_at).getTime()) / 1000);
    if (elapsedSec < 45) {
      return {
        error: `Повторная отправка доступна через ${45 - elapsedSec} сек.`,
        retryAfterSec: 45 - elapsedSec,
      };
    }
  }

  const verification = createVerificationRecord(user.id, user.email);
  return {
    userId: user.id,
    email: user.email,
    name: user.name,
    code: verification.code,
    expiresAt: verification.expiresAt,
  };
}

export function verifyEmailCode({ email, code }) {
  const normalizedEmail = email.trim().toLowerCase();
  const cleanCode = String(code || '').replace(/\s+/g, '');

  const user = db
    .prepare('SELECT id, email, name, email_verified, is_pro, pro_activated_at FROM users WHERE email = ?')
    .get(normalizedEmail);

  if (!user) {
    return { error: 'Пользователь с таким email не найден.' };
  }
  if (Number(user.email_verified) === 1) {
    return { error: 'Email уже подтверждён. Войдите в аккаунт с паролем.' };
  }

  const rec = db
    .prepare(
      'SELECT id, code_hash, expires_at, attempts FROM email_verifications WHERE user_id = ? ORDER BY created_at DESC LIMIT 1',
    )
    .get(user.id);

  if (!rec) {
    return { error: 'Код подтверждения не найден. Запросите новый код.' };
  }
  if (new Date(rec.expires_at).getTime() < Date.now()) {
    return { error: 'Срок действия кода истёк. Запросите новый код.' };
  }
  if (Number(rec.attempts) >= 5) {
    return { error: 'Слишком много неверных попыток. Запросите новый код.' };
  }

  const computed = hashVerificationCode(cleanCode, user.id);
  const a = Buffer.from(computed, 'hex');
  const b = Buffer.from(rec.code_hash, 'hex');
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    db.prepare('UPDATE email_verifications SET attempts = attempts + 1 WHERE id = ?').run(rec.id);
    return { error: 'Неверный код подтверждения.' };
  }

  db.prepare('UPDATE users SET email_verified = 1 WHERE id = ?').run(user.id);
  db.prepare('DELETE FROM email_verifications WHERE user_id = ?').run(user.id);

  const session = createSession(user.id);
  return {
    user: formatUserRow({ ...user, email_verified: 1 }),
    token: session.token,
  };
}

export function authenticateUser({ email, password }) {
  const normalizedEmail = email.trim().toLowerCase();
  const row = db
    .prepare(
      'SELECT id, email, name, password_hash, salt, email_verified, is_pro, pro_activated_at FROM users WHERE email = ?',
    )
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

  if (Number(row.email_verified) === 0) {
    return {
      needsVerification: true,
      email: row.email,
      name: row.name,
      error: 'Подтвердите email — введите 6-значный код из письма.',
    };
  }

  const session = createSession(row.id);
  return {
    user: formatUserRow(row),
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
      `SELECT u.id, u.email, u.name, u.email_verified, u.is_pro, u.pro_activated_at, s.expires_at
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
  return formatUserRow(row);
}

export function deleteSession(token) {
  if (!token) return;
  db.prepare('DELETE FROM sessions WHERE token = ?').run(token);
}

export function createPendingProOrder({ userId, orderId, provider = 'yookassa', externalPaymentId }) {
  const now = new Date().toISOString();
  const id = orderId || `ord_${crypto.randomBytes(8).toString('hex')}`;
  db.prepare(
    `INSERT INTO pro_orders (id, user_id, amount_rub, status, provider, external_payment_id, created_at)
     VALUES (?, ?, 499, 'pending', ?, ?, ?)`,
  ).run(id, userId, provider, externalPaymentId || null, now);
  return { id, userId, externalPaymentId, createdAt: now };
}

export function getLatestPendingProOrder(userId) {
  return (
    db
      .prepare(
        `SELECT id, user_id, external_payment_id, provider, status, created_at
         FROM pro_orders
         WHERE user_id = ? AND status = 'pending' AND external_payment_id IS NOT NULL
         ORDER BY created_at DESC LIMIT 1`,
      )
      .get(userId) || null
  );
}

export function markProOrderPaidByOrderId(orderId, { provider = 'yoomoney', externalPaymentId = null } = {}) {
  const order = db
    .prepare('SELECT id, user_id, status FROM pro_orders WHERE id = ?')
    .get(orderId);
  if (!order) return null;

  const now = new Date().toISOString();
  db.prepare(
    `UPDATE pro_orders
     SET status = 'paid',
         paid_at = COALESCE(paid_at, ?),
         external_payment_id = COALESCE(external_payment_id, ?)
     WHERE id = ?`,
  ).run(now, externalPaymentId, order.id);

  db.prepare(
    'UPDATE users SET is_pro = 1, pro_activated_at = COALESCE(pro_activated_at, ?), pro_source = ? WHERE id = ?',
  ).run(now, provider, order.user_id);

  const row = db
    .prepare('SELECT id, email, name, email_verified, is_pro, pro_activated_at FROM users WHERE id = ?')
    .get(order.user_id);
  return row ? formatUserRow(row) : null;
}

export function markProOrderPaidByExternalId(externalPaymentId) {
  const order = db
    .prepare('SELECT id, user_id, status FROM pro_orders WHERE external_payment_id = ?')
    .get(externalPaymentId);
  if (!order) return null;

  const now = new Date().toISOString();
  db.prepare("UPDATE pro_orders SET status = 'paid', paid_at = COALESCE(paid_at, ?) WHERE id = ?").run(
    now,
    order.id,
  );
  db.prepare(
    "UPDATE users SET is_pro = 1, pro_activated_at = COALESCE(pro_activated_at, ?), pro_source = 'yookassa' WHERE id = ?",
  ).run(now, order.user_id);

  const row = db
    .prepare('SELECT id, email, name, email_verified, is_pro, pro_activated_at FROM users WHERE id = ?')
    .get(order.user_id);
  return row ? formatUserRow(row) : null;
}

export function activateProForUser(userId, { provider = 'promo', promoCode = null } = {}) {
  const now = new Date().toISOString();
  const orderId = `ord_${crypto.randomBytes(8).toString('hex')}`;

  db.prepare(
    'UPDATE users SET is_pro = 1, pro_activated_at = COALESCE(pro_activated_at, ?), pro_source = ? WHERE id = ?',
  ).run(now, provider, userId);

  db.prepare(
    `INSERT INTO pro_orders (id, user_id, amount_rub, status, provider, promo_code, created_at, paid_at)
     VALUES (?, ?, 499, 'paid', ?, ?, ?, ?)`,
  ).run(orderId, userId, provider, promoCode, now, now);

  const row = db
    .prepare('SELECT id, email, name, email_verified, is_pro, pro_activated_at FROM users WHERE id = ?')
    .get(userId);
  return row ? formatUserRow(row) : null;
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
