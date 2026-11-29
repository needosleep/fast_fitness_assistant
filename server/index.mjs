import crypto from 'node:crypto';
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
  activateProForUser,
  authenticateUser,
  createPendingProOrder,
  DB_PATH,
  deleteSession,
  getAiUsage,
  getGlobalAiUsage,
  getLatestPendingProOrder,
  getUserByToken,
  incrementAiUsage,
  loadUserState,
  markProOrderPaidByExternalId,
  markProOrderPaidByOrderId,
  registerPendingUser,
  resendEmailVerification,
  resolveQuotaDayISO,
  saveUserState,
  verifyEmailCode,
} from './db.mjs';
import { isLlmConfigured, parseWithServerLlm } from './llmParser.mjs';
import {
  checkEmailDomainExists,
  isMailerConfigured,
  sendVerificationEmail,
} from './mailer.mjs';
import {
  buildYooMoneyQuickpayUrl,
  createYooKassaPayment,
  fetchYooKassaPayment,
  getExternalPaymentUrl,
  isYooKassaConfigured,
  isYooMoneyConfigured,
  PRO_PRICE_RUB,
  verifyYooMoneyNotification,
} from './payments.mjs';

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
const PRO_GLOBAL_DAILY_LIMIT = Math.max(GLOBAL_DAILY_LIMIT, Number(process.env.LLM_PRO_GLOBAL_DAILY_LIMIT || 2500));
const RATE_LIMIT_MS = Math.max(500, Number(process.env.LLM_RATE_LIMIT_MS || 2500));
const MAX_MESSAGE_CHARS = 450;

function getAllowedPromoCodes() {
  const raw = process.env.PRO_PROMO_CODES || 'FFA-ADMIN-4526';
  return new Set(
    raw
      .split(',')
      .map((s) => s.trim().toUpperCase())
      .filter(Boolean),
  );
}

function getAppBaseUrl(req) {
  if (process.env.APP_BASE_URL?.trim()) {
    return process.env.APP_BASE_URL.trim().replace(/\/+$/, '');
  }
  const proto = req.headers['x-forwarded-proto'] || 'https';
  const host = req.headers.host || 'fastfitnessassistant.ru';
  return `${proto}://${host}`;
}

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

function readFormBody(req) {
  return new Promise((resolve, reject) => {
    let raw = '';
    req.on('data', (chunk) => {
      raw += chunk;
      if (raw.length > 1024 * 1024) {
        reject(new Error('Payload too large'));
      }
    });
    req.on('end', () => {
      const params = new URLSearchParams(raw);
      const obj = {};
      for (const [k, v] of params.entries()) {
        obj[k] = v;
      }
      resolve(obj);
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

function buildQuotaSnapshot(subjectKey, dayIso, isPro = false) {
  const { usedCount } = getAiUsage(subjectKey, dayIso);
  if (isPro) {
    return {
      limit: null,
      used: usedCount,
      remaining: null,
      isUnlimited: true,
      isPro: true,
      llmEnabled: isLlmConfigured(),
      dayIso,
    };
  }
  const remaining = Math.max(0, DAILY_USER_LIMIT - usedCount);
  return {
    limit: DAILY_USER_LIMIT,
    used: usedCount,
    remaining,
    isUnlimited: false,
    isPro: false,
    llmEnabled: isLlmConfigured(),
    dayIso,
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

  if (!filePath.startsWith(DIST_DIR)) {
    res.writeHead(403);
    res.end('Forbidden');
    return;
  }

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
          smtpConfigured: isMailerConfigured(),
          proPriceRub: PRO_PRICE_RUB,
          paymentsConfigured:
            isYooKassaConfigured() || isYooMoneyConfigured() || Boolean(getExternalPaymentUrl()),
        });
      }

      // Auth: Register (step 1 — validate email domain & send 6-digit code)
      if (req.method === 'POST' && pathname === '/api/auth/register') {
        const { email, password, name } = await readJsonBody(req);
        if (!email || !password || String(password).length < 6) {
          return sendJson(res, 400, {
            error: 'Укажите корректный email и пароль (минимум 6 символов).',
          });
        }

        const domainCheck = await checkEmailDomainExists(String(email));
        if (!domainCheck.valid) {
          return sendJson(res, 400, { error: domainCheck.reason });
        }

        const result = registerPendingUser({
          email: String(email),
          password: String(password),
          name: String(name || 'Пользователь'),
        });
        if (result.error) {
          return sendJson(res, 409, { error: result.error });
        }

        let mailInfo;
        try {
          mailInfo = await sendVerificationEmail({
            to: result.email,
            code: result.code,
            name: result.name,
          });
        } catch (mailErr) {
          console.error('[Mailer] Failed to send verification email:', mailErr);
          return sendJson(res, 502, {
            error: 'Не удалось отправить письмо с кодом. Проверьте email и попробуйте позже.',
          });
        }

        return sendJson(res, 201, {
          requiresVerification: true,
          email: result.email,
          smtpConfigured: mailInfo.smtpConfigured,
          // Only expose devCode when SMTP is not yet configured on the server
          ...(mailInfo.smtpConfigured ? {} : { devCode: result.code }),
        });
      }

      // Auth: Verify email (step 2 — check 6-digit code & create session)
      if (req.method === 'POST' && pathname === '/api/auth/verify-email') {
        const { email, code } = await readJsonBody(req);
        if (!email || !code) {
          return sendJson(res, 400, { error: 'Введите email и 6-значный код подтверждения.' });
        }
        const result = verifyEmailCode({
          email: String(email),
          code: String(code),
        });
        if (result.error) {
          return sendJson(res, 400, { error: result.error });
        }
        return sendJson(res, 200, result);
      }

      // Auth: Resend verification code
      if (req.method === 'POST' && pathname === '/api/auth/resend-code') {
        const { email } = await readJsonBody(req);
        if (!email) {
          return sendJson(res, 400, { error: 'Укажите email.' });
        }
        const result = resendEmailVerification(String(email));
        if (result.error) {
          return sendJson(res, result.retryAfterSec ? 429 : 400, {
            error: result.error,
            retryAfterSec: result.retryAfterSec,
          });
        }

        let mailInfo;
        try {
          mailInfo = await sendVerificationEmail({
            to: result.email,
            code: result.code,
            name: result.name,
          });
        } catch (mailErr) {
          console.error('[Mailer] Failed to resend verification email:', mailErr);
          return sendJson(res, 502, {
            error: 'Не удалось отправить письмо повторно. Попробуйте позже.',
          });
        }

        return sendJson(res, 200, {
          ok: true,
          email: result.email,
          smtpConfigured: mailInfo.smtpConfigured,
          ...(mailInfo.smtpConfigured ? {} : { devCode: result.code }),
        });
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
        if (result.needsVerification) {
          return sendJson(res, 403, {
            needsVerification: true,
            email: result.email,
            error: result.error,
          });
        }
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

      // PRO: Start real payment checkout (YooKassa API v3 or configured payment URL)
      if (req.method === 'POST' && pathname === '/api/pro/checkout') {
        const user = getUserByToken(getBearerToken(req));
        if (!user) return sendJson(res, 401, { error: 'Требуется авторизация.' });
        if (user.isPro) {
          return sendJson(res, 200, { ok: true, alreadyPro: true, user });
        }

        if (isYooKassaConfigured()) {
          const orderId = `ord_${crypto.randomBytes(8).toString('hex')}`;
          const returnUrl = `${getAppBaseUrl(req)}/?pro_payment=check`;
          const payment = await createYooKassaPayment({
            userId: user.id,
            userEmail: user.email,
            orderId,
            returnUrl,
          });
          if (!payment.confirmationUrl) {
            return sendJson(res, 502, {
              error: 'Не удалось получить ссылку на оплату от платёжной системы.',
            });
          }
          createPendingProOrder({
            userId: user.id,
            orderId,
            provider: 'yookassa',
            externalPaymentId: payment.paymentId,
          });
          return sendJson(res, 200, {
            ok: true,
            mode: 'yookassa',
            paymentId: payment.paymentId,
            confirmationUrl: payment.confirmationUrl,
          });
        }

        if (isYooMoneyConfigured()) {
          const body = await readJsonBody(req);
          const orderId = `ord_${crypto.randomBytes(8).toString('hex')}`;
          const returnUrl = `${getAppBaseUrl(req)}/?pro_payment=check`;
          createPendingProOrder({
            userId: user.id,
            orderId,
            provider: 'yoomoney',
            externalPaymentId: null,
          });
          const confirmationUrl = buildYooMoneyQuickpayUrl({
            orderId,
            returnUrl,
            paymentType: body?.paymentType === 'PC' ? 'PC' : 'AC',
          });
          return sendJson(res, 200, {
            ok: true,
            mode: 'yoomoney',
            orderId,
            confirmationUrl,
          });
        }

        const externalUrl = getExternalPaymentUrl();
        if (externalUrl) {
          return sendJson(res, 200, {
            ok: true,
            mode: 'external_url',
            confirmationUrl: externalUrl,
          });
        }

        return sendJson(res, 503, {
          error:
            'Онлайн-оплата временно недоступна — платёжный шлюз подключается. Если у вас есть промокод, вы можете активировать доступ ниже.',
        });
      }

      // PRO: YooMoney HTTP Notification Webhook (SHA-1 verified)
      if (req.method === 'POST' && pathname === '/api/pro/yoomoney-webhook') {
        if (!isYooMoneyConfigured()) {
          return sendJson(res, 200, { ok: true });
        }
        const form = await readFormBody(req);
        const check = verifyYooMoneyNotification(form);
        if (!check.valid) {
          console.warn('[YooMoney Webhook] Rejected invalid signature:', check.reason);
          return sendJson(res, 403, { error: 'Invalid signature' });
        }

        const label = String(form.label || '').trim();
        const operationId = String(form.operation_id || '').trim();
        const codepro = String(form.codepro || 'false').toLowerCase() === 'true';
        const unaccepted = String(form.unaccepted || 'false').toLowerCase() === 'true';
        const currency = String(form.currency || '643');
        const paidGross = Number(form.withdraw_amount || 0);
        const paidNet = Number(form.amount || 0);

        // YooMoney test notification has empty label or test-notification operation_id
        if (!label || operationId === 'test-notification') {
          console.log('[YooMoney Webhook] Test notification verified OK');
          return sendJson(res, 200, { ok: true, test: true });
        }

        if (codepro || unaccepted) {
          console.warn('[YooMoney Webhook] Ignored unaccepted/codepro payment:', operationId);
          return sendJson(res, 200, { ok: true, ignored: true });
        }

        if (currency !== '643' || (paidGross < PRO_PRICE_RUB - 1 && paidNet < PRO_PRICE_RUB * 0.92)) {
          console.warn('[YooMoney Webhook] Amount mismatch:', { label, paidGross, paidNet, currency });
          return sendJson(res, 200, { ok: true, ignored: 'amount_mismatch' });
        }

        const updatedUser = markProOrderPaidByOrderId(label, {
          provider: 'yoomoney',
          externalPaymentId: operationId || null,
        });
        console.log(
          `[YooMoney Webhook] Activated PRO for order=${label} op=${operationId} user=${updatedUser?.email || 'not_found'}`,
        );
        return sendJson(res, 200, { ok: true });
      }

      // PRO: Verify pending YooKassa payment status directly via YooKassa API
      if (req.method === 'POST' && pathname === '/api/pro/verify-payment') {
        const user = getUserByToken(getBearerToken(req));
        if (!user) return sendJson(res, 401, { error: 'Требуется авторизация.' });
        if (user.isPro) {
          return sendJson(res, 200, { ok: true, paid: true, user });
        }
        if (!isYooKassaConfigured()) {
          return sendJson(res, 200, { ok: true, paid: false, user });
        }

        const pending = getLatestPendingProOrder(user.id);
        if (!pending || !pending.external_payment_id) {
          return sendJson(res, 200, { ok: true, paid: false, user });
        }

        const payment = await fetchYooKassaPayment(pending.external_payment_id);
        if (payment.status === 'succeeded') {
          const updatedUser = markProOrderPaidByExternalId(pending.external_payment_id);
          return sendJson(res, 200, { ok: true, paid: true, user: updatedUser || user });
        }
        return sendJson(res, 200, { ok: true, paid: false, status: payment.status, user });
      }

      // PRO: YooKassa Webhook (verifies payment directly against YooKassa API before activating)
      if (req.method === 'POST' && pathname === '/api/pro/yookassa-webhook') {
        if (!isYooKassaConfigured()) {
          return sendJson(res, 200, { ok: true });
        }
        const event = await readJsonBody(req);
        const paymentId = event?.object?.id;
        if (event?.event === 'payment.succeeded' && typeof paymentId === 'string') {
          const verifiedPayment = await fetchYooKassaPayment(paymentId);
          if (verifiedPayment.status === 'succeeded') {
            markProOrderPaidByExternalId(paymentId);
          }
        }
        return sendJson(res, 200, { ok: true });
      }

      // PRO: Redeem admin / partner promo code
      if (
        req.method === 'POST' &&
        (pathname === '/api/pro/redeem-promo' || pathname === '/api/pro/activate')
      ) {
        const user = getUserByToken(getBearerToken(req));
        if (!user) return sendJson(res, 401, { error: 'Требуется авторизация.' });

        if (user.isPro) {
          return sendJson(res, 200, { ok: true, user });
        }

        const body = await readJsonBody(req);
        const code = String(body.promoCode || '').trim().toUpperCase();
        if (!code || !getAllowedPromoCodes().has(code)) {
          return sendJson(res, 400, { error: 'Неверный промокод.' });
        }
        const updatedUser = activateProForUser(user.id, {
          provider: 'promo',
          promoCode: code,
        });
        return sendJson(res, 200, { ok: true, user: updatedUser });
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

      // AI Quota check (aligned to user's local calendar day)
      if (req.method === 'GET' && pathname === '/api/ai/quota') {
        const user = getUserByToken(getBearerToken(req));
        const subjectKey = getQuotaSubject(req, user);
        const dayIso = resolveQuotaDayISO(url.searchParams.get('date'));
        return sendJson(res, 200, buildQuotaSnapshot(subjectKey, dayIso, Boolean(user?.isPro)));
      }

      // AI Parse endpoint with local-day quota, PRO unlimited mode & rate-limiting
      if (req.method === 'POST' && pathname === '/api/ai/parse') {
        const body = await readJsonBody(req);
        const rawText = typeof body.text === 'string' ? body.text.trim() : '';
        if (!rawText) {
          return sendJson(res, 400, { error: 'Пустое сообщение.' });
        }

        const text = rawText.slice(0, MAX_MESSAGE_CHARS);
        const user = getUserByToken(getBearerToken(req));
        const isPro = Boolean(user?.isPro);
        const subjectKey = getQuotaSubject(req, user);
        const day = resolveQuotaDayISO(body.clientDate);
        const usage = getAiUsage(subjectKey, day);

        if (!isLlmConfigured()) {
          return sendJson(res, 200, {
            usedLlm: false,
            limitReached: false,
            quota: buildQuotaSnapshot(subjectKey, day, isPro),
            result: null,
          });
        }

        // Per-user / per-IP daily free limit (bypassed for PRO users!)
        if (!isPro && usage.usedCount >= DAILY_USER_LIMIT) {
          return sendJson(res, 200, {
            usedLlm: false,
            limitReached: true,
            quota: buildQuotaSnapshot(subjectKey, day, isPro),
            result: null,
          });
        }

        // Global server daily safety cap
        const cap = isPro ? PRO_GLOBAL_DAILY_LIMIT : GLOBAL_DAILY_LIMIT;
        if (getGlobalAiUsage(day) >= cap) {
          return sendJson(res, 200, {
            usedLlm: false,
            limitReached: true,
            quota: buildQuotaSnapshot(subjectKey, day, isPro),
            result: null,
          });
        }

        // Anti-spam rate limit
        if (usage.lastRequestAt && Date.now() - usage.lastRequestAt < RATE_LIMIT_MS) {
          return sendJson(res, 429, {
            error: 'Слишком частые запросы. Подождите пару секунд.',
            quota: buildQuotaSnapshot(subjectKey, day, isPro),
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
            quota: buildQuotaSnapshot(subjectKey, day, isPro),
            result: llmRes.result,
          });
        }

        return sendJson(res, 200, {
          usedLlm: false,
          limitReached: false,
          quota: buildQuotaSnapshot(subjectKey, day, isPro),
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
      } | Mailer: ${isMailerConfigured() ? 'configured' : 'dev-code'}`,
    );
  });
}
