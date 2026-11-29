import crypto from 'node:crypto';
import https from 'node:https';

export const PRO_PRICE_RUB = 499;

export function isYooKassaConfigured() {
  return Boolean(
    process.env.YOOKASSA_SHOP_ID?.trim() && process.env.YOOKASSA_SECRET_KEY?.trim(),
  );
}

export function isYooMoneyConfigured() {
  return Boolean(
    process.env.YOOMONEY_RECEIVER?.replace(/\s+/g, '') &&
      process.env.YOOMONEY_NOTIFICATION_SECRET?.trim(),
  );
}

export function getExternalPaymentUrl() {
  return process.env.PRO_PAYMENT_URL?.trim() || '';
}

export function buildYooMoneyQuickpayUrl({ orderId, returnUrl, paymentType = 'AC' }) {
  const receiver = process.env.YOOMONEY_RECEIVER.replace(/\s+/g, '');
  const params = new URLSearchParams({
    receiver,
    'quickpay-form': 'button',
    paymentType: paymentType === 'PC' ? 'PC' : 'AC',
    sum: String(PRO_PRICE_RUB),
    label: orderId,
    successURL: returnUrl,
  });
  return `https://yoomoney.ru/quickpay/confirm?${params.toString()}`;
}

/**
 * Verifies official YooMoney HTTP notification SHA-1 signature:
 * notification_type&operation_id&amount&currency&datetime&sender&codepro&notification_secret&label
 */
export function verifyYooMoneyNotification(params) {
  const secret = process.env.YOOMONEY_NOTIFICATION_SECRET?.trim();
  if (!secret) return { valid: false, reason: 'secret_missing' };

  const providedHash = String(params.sha1_hash || '').trim().toLowerCase();
  if (!/^[0-9a-f]{40}$/.test(providedHash)) {
    return { valid: false, reason: 'invalid_hash_format' };
  }

  const rawString = [
    params.notification_type ?? '',
    params.operation_id ?? '',
    params.amount ?? '',
    params.currency ?? '',
    params.datetime ?? '',
    params.sender ?? '',
    params.codepro ?? '',
    secret,
    params.label ?? '',
  ].join('&');

  const expectedHash = crypto.createHash('sha1').update(rawString, 'utf8').digest('hex');
  const a = Buffer.from(providedHash, 'hex');
  const b = Buffer.from(expectedHash, 'hex');
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return { valid: false, reason: 'hash_mismatch' };
  }

  return { valid: true };
}

function yookassaRequest(method, apiPath, bodyObj = null, idempotenceKey = null) {
  return new Promise((resolve, reject) => {
    const shopId = process.env.YOOKASSA_SHOP_ID.trim();
    const secretKey = process.env.YOOKASSA_SECRET_KEY.trim();
    const auth = Buffer.from(`${shopId}:${secretKey}`, 'utf8').toString('base64');
    const body = bodyObj ? JSON.stringify(bodyObj) : null;

    const headers = {
      Authorization: `Basic ${auth}`,
      Accept: 'application/json',
    };
    if (body) {
      headers['Content-Type'] = 'application/json';
      headers['Content-Length'] = Buffer.byteLength(body);
    }
    if (idempotenceKey) {
      headers['Idempotence-Key'] = idempotenceKey;
    }

    const req = https.request(
      {
        hostname: 'api.yookassa.ru',
        port: 443,
        path: apiPath,
        method,
        headers,
        timeout: 15000,
      },
      (res) => {
        let data = '';
        res.on('data', (chunk) => (data += chunk));
        res.on('end', () => {
          let parsed = {};
          try {
            parsed = data ? JSON.parse(data) : {};
          } catch {
            // ignore
          }
          if (res.statusCode && res.statusCode >= 200 && res.statusCode < 300) {
            resolve(parsed);
          } else {
            reject(
              new Error(
                parsed.description ||
                  `YooKassa HTTP ${res.statusCode}: ${data.slice(0, 200)}`,
              ),
            );
          }
        });
      },
    );

    req.on('error', reject);
    req.on('timeout', () => req.destroy(new Error('YooKassa request timeout')));
    if (body) req.write(body);
    req.end();
  });
}

export async function createYooKassaPayment({ userId, userEmail, orderId, returnUrl }) {
  const payload = {
    amount: {
      value: `${PRO_PRICE_RUB}.00`,
      currency: 'RUB',
    },
    capture: true,
    confirmation: {
      type: 'redirect',
      return_url: returnUrl,
    },
    description: 'FastFitnessAssistant PRO — доступ навсегда',
    metadata: {
      userId,
      orderId,
    },
    receipt: userEmail
      ? {
          customer: { email: userEmail },
          items: [
            {
              description: 'Доступ к FastFitnessAssistant PRO (навсегда)',
              quantity: '1.00',
              amount: { value: `${PRO_PRICE_RUB}.00`, currency: 'RUB' },
              vat_code: 1,
              payment_mode: 'full_payment',
              payment_subject: 'service',
            },
          ],
        }
      : undefined,
  };

  const res = await yookassaRequest('POST', '/v3/payments', payload, orderId);
  return {
    paymentId: res.id,
    status: res.status,
    confirmationUrl: res.confirmation?.confirmation_url || null,
  };
}

export async function fetchYooKassaPayment(paymentId) {
  if (!paymentId || typeof paymentId !== 'string') {
    throw new Error('Missing paymentId');
  }
  const safeId = encodeURIComponent(paymentId.trim());
  return yookassaRequest('GET', `/v3/payments/${safeId}`);
}
