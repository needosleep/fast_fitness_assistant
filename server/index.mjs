import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import dns from 'node:dns';
import net from 'node:net';

dns.setDefaultResultOrder('ipv4first');
if (typeof net.setDefaultAutoSelectFamily === 'function') {
  net.setDefaultAutoSelectFamily(false);
}
import {
  authenticateUser,
  createUser,
  DB_PATH,
  deleteSession,
  getAiUsage,
  getGlobalAiUsage,
  getTodayUtcISO,
  getUserByToken,
  incrementAiUsage,
  loadUserState,
  saveUserState,
} from './db.mjs';
import { isLlmConfigured, parseWithServerLlm } from './llmParser.mjs';

function loadEnvFile() {
  const envPath = path.resolve(process.cwd(), '.env');
  if (!fs.existsSync(envPath)) return;
  const lines = fs.readFileSync(envPath, 'utf8').split(/\r?\n/);
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eq = trimmed.indexOf('=');
    if (eq === -1) continue;
    const key = trimmed.slice(0, eq).trim();
    const val = trimmed.slice(eq + 1).trim().replace(/^["']|["']$/g, '');
    if (key && !(key in process.env)) {
      process.env[key] = val;
    }
  }
}

loadEnvFile();

const PORT = Number(process.env.PORT || 3001);
const HOST = process.env.HOST || '0.0.0.0';
const DIST_DIR = path.resolve(process.cwd(), 'dist');

const DAILY_USER_LIMIT = Math.max(1, Number(process.env.LLM_DAILY_LIMIT || 15));
const GLOBAL_DAILY_LIMIT = Math.max(10, Number(process.env.LLM_GLOBAL_DAILY_LIMIT || 500));
const RATE_LIMIT_MS = Math.max(500, Number(process.env.LLM_RATE_LIMIT_MS || 2500));
const MAX_MESSAGE_CHARS = 450;

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
};

function sendJson(res, status, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
    'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
  });
  res.end(body);
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    let raw = '';
    req.on('data', (chunk) => {
      raw += chunk;
      if (raw.length > 5 * 1024 * 1024) {
        reject(new Error('Payload too large'));
      }
    });
    req.on('end', () => {
      if (!raw.trim()) return resolve({});
      try {
        resolve(JSON.parse(raw));
      } catch {
        reject(new Error('Invalid JSON'));
      }
    });
    req.on('error', reject);
  });
}

function getBearerToken(req) {
  const header = req.headers.authorization || '';
  if (header.startsWith('Bearer ')) {
    return header.slice(7).trim();
  }
  return null;
}

function getClientIp(req) {
  const forwarded = req.headers['x-forwarded-for'];
  if (typeof forwarded === 'string' && forwarded.trim()) {
    return forwarded.split(',')[0].trim();
  }
  return req.socket.remoteAddress || 'unknown';
}

function getQuotaSubject(req, user) {
  return user ? `user:${user.id}` : `ip:${getClientIp(req)}`;
}

function buildQuotaSnapshot(subjectKey) {
  const day = getTodayUtcISO();
  const { usedCount } = getAiUsage(subjectKey, day);
  const remaining = Math.max(0, DAILY_USER_LIMIT - usedCount);
  return {
    limit: DAILY_USER_LIMIT,
    used: usedCount,
    remaining,
    llmEnabled: isLlmConfigured(),
  };
}

function serveStaticFrontend(req, res, pathname) {
  if (!fs.existsSync(DIST_DIR)) {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Frontend build not found. Run "npm run build" first.');
    return;
  }

  const safePath = path.normalize(pathname).replace(/^(\.\.[/\\])+/, '');
  let filePath = path.join(DIST_DIR, safePath === '/' ? 'index.html' : safePath);

  // Prevent directory traversal outside DIST_DIR
  if (!filePath.startsWith(DIST_DIR)) {
    res.writeHead(403);
    res.end('Forbidden');
    return;
  }

  // SPA fallback to index.html for client-side routes
  if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
    filePath = path.join(DIST_DIR, 'index.html');
  }

  const ext = path.extname(filePath).toLowerCase();
  const contentType = MIME_TYPES[ext] || 'application/octet-stream';
  const cacheHeader =
    ext === '.html' ? 'no-cache' : 'public, max-age=31536000, immutable';

  res.writeHead(200, {
    'Content-Type': contentType,
    'Cache-Control': cacheHeader,
  });

  if (req.method === 'HEAD') {
    res.end();
    return;
  }

  fs.createReadStream(filePath).pipe(res);
}

export function createApiServer() {
  return http.createServer(async (req, res) => {
    if (req.method === 'OPTIONS') {
      res.writeHead(204, {
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Headers': 'Content-Type, Authorization',
        'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
      });
      res.end();
      return;
    }

    const url = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
    const pathname = url.pathname;

    // Serve static frontend for non-API routes
    if (!pathname.startsWith('/api/')) {
      if (req.method === 'GET' || req.method === 'HEAD') {
        return serveStaticFrontend(req, res, pathname);
      }
      return sendJson(res, 405, { error: 'Method Not Allowed' });
    }

    try {
      // Health check
      if (req.method === 'GET' && pathname === '/api/health') {
        return sendJson(res, 200, {
          ok: true,
          llmEnabled: isLlmConfigured(),
          dailyLimit: DAILY_USER_LIMIT,
        });
      }

      // Auth: Register
      if (req.method === 'POST' && pathname === '/api/auth/register') {
        const { email, password, name } = await readJsonBody(req);
        if (!email || !password || String(password).length < 6) {
          return sendJson(res, 400, {
            error: 'Укажите корректный email и пароль (минимум 6 символов).',
          });
        }
        const result = createUser({
          email: String(email),
          password: String(password),
          name: String(name || 'Пользователь'),
        });
        if (result.error) {
          return sendJson(res, 409, { error: result.error });
        }
        return sendJson(res, 201, result);
      }

      // Auth: Login
      if (req.method === 'POST' && pathname === '/api/auth/login') {
        const { email, password } = await readJsonBody(req);
        if (!email || !password) {
          return sendJson(res, 400, { error: 'Укажите email и пароль.' });
        }
        const result = authenticateUser({
          email: String(email),
          password: String(password),
        });
        if (result.error) {
          return sendJson(res, 401, { error: result.error });
        }
        return sendJson(res, 200, result);
      }

      // Auth: Logout
      if (req.method === 'POST' && pathname === '/api/auth/logout') {
        const token = getBearerToken(req);
        deleteSession(token);
        return sendJson(res, 200, { ok: true });
      }

      // Auth: Me
      if (req.method === 'GET' && pathname === '/api/auth/me') {
        const user = getUserByToken(getBearerToken(req));
        if (!user) return sendJson(res, 401, { error: 'Требуется авторизация.' });
        return sendJson(res, 200, { user });
      }

      // State: Load
      if (req.method === 'GET' && pathname === '/api/state') {
        const user = getUserByToken(getBearerToken(req));
        if (!user) return sendJson(res, 401, { error: 'Требуется авторизация.' });
        const stored = loadUserState(user.id);
        return sendJson(res, 200, {
          found: Boolean(stored),
          state: stored?.state ?? null,
          updatedAt: stored?.updatedAt ?? null,
        });
      }

      // State: Save
      if (req.method === 'PUT' && pathname === '/api/state') {
        const user = getUserByToken(getBearerToken(req));
        if (!user) return sendJson(res, 401, { error: 'Требуется авторизация.' });
        const body = await readJsonBody(req);
        if (!body || typeof body.state !== 'object') {
          return sendJson(res, 400, { error: 'Некорректное тело состояния.' });
        }
        const saved = saveUserState(user.id, body.state);
        return sendJson(res, 200, { ok: true, updatedAt: saved.updatedAt });
      }

      // AI Quota check
      if (req.method === 'GET' && pathname === '/api/ai/quota') {
        const user = getUserByToken(getBearerToken(req));
        const subjectKey = getQuotaSubject(req, user);
        return sendJson(res, 200, buildQuotaSnapshot(subjectKey));
      }

      // AI Parse endpoint with server-side quota, rate-limiting & budget guard
      if (req.method === 'POST' && pathname === '/api/ai/parse') {
        const body = await readJsonBody(req);
        const rawText = typeof body.text === 'string' ? body.text.trim() : '';
        if (!rawText) {
          return sendJson(res, 400, { error: 'Пустое сообщение.' });
        }

        const text = rawText.slice(0, MAX_MESSAGE_CHARS);
        const user = getUserByToken(getBearerToken(req));
        const subjectKey = getQuotaSubject(req, user);
        const day = getTodayUtcISO();
        const usage = getAiUsage(subjectKey, day);

        // If external LLM is not configured, gracefully instruct client to use built-in parser
        if (!isLlmConfigured()) {
          return sendJson(res, 200, {
            usedLlm: false,
            limitReached: false,
            quota: buildQuotaSnapshot(subjectKey),
            result: null,
          });
        }

        // Per-user / per-IP daily free limit
        if (usage.usedCount >= DAILY_USER_LIMIT) {
          return sendJson(res, 200, {
            usedLlm: false,
            limitReached: true,
            quota: buildQuotaSnapshot(subjectKey),
            result: null,
          });
        }

        // Global server daily safety budget cap
        if (getGlobalAiUsage(day) >= GLOBAL_DAILY_LIMIT) {
          return sendJson(res, 200, {
            usedLlm: false,
            limitReached: true,
            quota: buildQuotaSnapshot(subjectKey),
            result: null,
          });
        }

        // Anti-spam rate limit
        if (usage.lastRequestAt && Date.now() - usage.lastRequestAt < RATE_LIMIT_MS) {
          return sendJson(res, 429, {
            error: 'Слишком частые запросы. Подождите пару секунд.',
            quota: buildQuotaSnapshot(subjectKey),
          });
        }

        const llmRes = await parseWithServerLlm({
          text,
          catalogHints: Array.isArray(body.catalogHints) ? body.catalogHints : [],
          restrictions: Array.isArray(body.restrictions) ? body.restrictions : [],
          dailyContext: body.dailyContext && typeof body.dailyContext === 'object' ? body.dailyContext : null,
        });

        if (llmRes.ok) {
          incrementAiUsage(subjectKey, day);
          return sendJson(res, 200, {
            usedLlm: true,
            limitReached: false,
            quota: buildQuotaSnapshot(subjectKey),
            result: llmRes.result,
          });
        }

        return sendJson(res, 200, {
          usedLlm: false,
          limitReached: false,
          quota: buildQuotaSnapshot(subjectKey),
          result: null,
        });
      }

      return sendJson(res, 404, { error: 'Маршрут не найден.' });
    } catch (err) {
      return sendJson(res, 500, {
        error: err instanceof Error ? err.message : 'Внутренняя ошибка сервера.',
      });
    }
  });
}

const isMain =
  process.argv[1] &&
  path.resolve(process.argv[1]) === path.resolve(new URL(import.meta.url).pathname);

if (isMain) {
  const server = createApiServer();
  server.listen(PORT, HOST, () => {
    console.log(
      `[FastFitnessAssistant] Listening on http://${HOST}:${PORT} | DB: ${DB_PATH} | LLM: ${
        isLlmConfigured() ? `${process.env.LLM_MODEL || 'gpt-4o-mini'} (${DAILY_USER_LIMIT}/day)` : 'built-in parser'
      }`,
    );
  });
}
