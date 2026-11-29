import crypto from 'node:crypto';
import dns from 'node:dns/promises';
import net from 'node:net';
import tls from 'node:tls';
import https from 'node:https';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export function isValidEmailSyntax(email) {
  return typeof email === 'string' && EMAIL_RE.test(email.trim());
}

/**
 * Checks that the email domain actually exists in DNS (MX or A record).
 * Rejects made-up domains like user@nonexistent-12345.ru before registration.
 */
export async function checkEmailDomainExists(email) {
  if (!isValidEmailSyntax(email)) {
    return { valid: false, reason: 'Некорректный формат email.' };
  }
  const domain = email.trim().toLowerCase().split('@')[1];
  if (!domain || domain.length > 253) {
    return { valid: false, reason: 'Некорректный домен email.' };
  }

  try {
    const mx = await dns.resolveMx(domain);
    if (Array.isArray(mx) && mx.length > 0) {
      return { valid: true };
    }
  } catch (err) {
    const code = err && typeof err === 'object' ? err.code : '';
    if (code === 'ENOTFOUND' || code === 'ENODATA' || code === 'NXDOMAIN') {
      try {
        const a = await dns.resolve4(domain);
        if (Array.isArray(a) && a.length > 0) return { valid: true };
      } catch (aErr) {
        const aCode = aErr && typeof aErr === 'object' ? aErr.code : '';
        if (aCode === 'ENOTFOUND' || aCode === 'ENODATA' || aCode === 'NXDOMAIN') {
          return {
            valid: false,
            reason: 'Почтовый домен не существует или не принимает письма. Проверьте адрес.',
          };
        }
        return { valid: true };
      }
    }
    return { valid: true };
  }
  return { valid: true };
}

export function isMailerConfigured() {
  if (process.env.RESEND_API_KEY && process.env.RESEND_API_KEY.trim()) {
    return true;
  }
  return Boolean(
    process.env.SMTP_HOST?.trim() &&
      process.env.SMTP_USER?.trim() &&
      process.env.SMTP_PASS?.trim(),
  );
}

function encodeBase64Header(str) {
  return `=?UTF-8?B?${Buffer.from(str, 'utf8').toString('base64')}?=`;
}

function buildVerificationEmailContent({ code, name }) {
  const safeName = (name || 'пользователь').replace(/[<>]/g, '');
  const subject = `Подтверждение почты — код ${code}`;
  const text = [
    `Здравствуйте, ${safeName}!`,
    '',
    `Ваш код подтверждения: ${code}`,
    '',
    'Код действует 15 минут. Если вы не запрашивали код, просто проигнорируйте это письмо.',
  ].join('\r\n');

  const html = `<!doctype html>
<html lang="ru">
<head><meta charset="UTF-8"></head>
<body style="font-family:Arial,sans-serif;color:#222222;line-height:1.5;">
  <p>Здравствуйте, ${safeName}!</p>
  <p>Ваш код подтверждения для входа в FastFitnessAssistant:</p>
  <p style="font-size:24px;font-weight:bold;letter-spacing:4px;">${code}</p>
  <p style="color:#666666;font-size:13px;">Код действует 15 минут. Если вы не запрашивали код, просто проигнорируйте это письмо.</p>
</body>
</html>`;

  return { subject, text, html };
}

function sendViaResend({ to, subject, html, text }) {
  return new Promise((resolve, reject) => {
    const from = process.env.SMTP_FROM || 'FastFitnessAssistant <noreply@fastfitnessassistant.ru>';
    const body = JSON.stringify({ from, to: [to], subject, html, text });
    const req = https.request(
      {
        hostname: 'api.resend.com',
        port: 443,
        path: '/emails',
        method: 'POST',
        headers: {
          Authorization: `Bearer ${process.env.RESEND_API_KEY.trim()}`,
          'Content-Type': 'application/json',
          'Content-Length': Buffer.byteLength(body),
        },
        timeout: 15000,
      },
      (res) => {
        let data = '';
        res.on('data', (c) => (data += c));
        res.on('end', () => {
          if (res.statusCode && res.statusCode >= 200 && res.statusCode < 300) {
            resolve({ ok: true });
          } else {
            reject(new Error(`Resend HTTP ${res.statusCode}: ${data.slice(0, 200)}`));
          }
        });
      },
    );
    req.on('error', reject);
    req.on('timeout', () => req.destroy(new Error('Resend timeout')));
    req.write(body);
    req.end();
  });
}

function createSmtpReader(socket) {
  let buffer = '';
  const waiters = [];

  function flushLines() {
    while (waiters.length > 0) {
      const idx = buffer.indexOf('\n');
      if (idx === -1) break;
      const line = buffer.slice(0, idx + 1);
      buffer = buffer.slice(idx + 1);
      const { resolve, lines } = waiters[0];
      lines.push(line.replace(/\r?\n$/, ''));
      if (line.length >= 4 && line[3] === '-') {
        continue;
      }
      waiters.shift();
      const full = lines.join('\n');
      const code = parseInt(full.slice(0, 3), 10) || 0;
      resolve({ code, message: full });
    }
  }

  const onData = (chunk) => {
    buffer += chunk.toString('utf8');
    flushLines();
  };
  const onError = (err) => {
    while (waiters.length > 0) {
      waiters.shift().reject(err);
    }
  };
  const onClose = () => {
    while (waiters.length > 0) {
      waiters.shift().reject(new Error('SMTP connection closed unexpectedly'));
    }
  };

  socket.on('data', onData);
  socket.on('error', onError);
  socket.on('close', onClose);

  return {
    readResponse(timeoutMs = 15000) {
      return new Promise((resolve, reject) => {
        const timer = setTimeout(() => {
          reject(new Error('SMTP response timeout'));
        }, timeoutMs);
        waiters.push({
          lines: [],
          resolve: (val) => {
            clearTimeout(timer);
            resolve(val);
          },
          reject: (err) => {
            clearTimeout(timer);
            reject(err);
          },
        });
        flushLines();
      });
    },
    detach() {
      socket.off('data', onData);
      socket.off('error', onError);
      socket.off('close', onClose);
    },
  };
}

function dotStuff(str) {
  return str.replace(/^\./gm, '..');
}

async function sendViaSmtp({ to, subject, html, text }) {
  const host = process.env.SMTP_HOST.trim();
  const port = Number(process.env.SMTP_PORT || 465);
  const user = process.env.SMTP_USER.trim();
  const pass = process.env.SMTP_PASS.trim();
  const fromEmail = (process.env.SMTP_FROM || user).trim();
  const useImplicitTls = port === 465 || process.env.SMTP_SECURE === 'true';

  let socket = useImplicitTls
    ? tls.connect({ host, port, servername: host })
    : net.connect({ host, port });

  await new Promise((resolve, reject) => {
    const onErr = (err) => reject(err);
    socket.once('error', onErr);
    socket.once(useImplicitTls ? 'secureConnect' : 'connect', () => {
      socket.off('error', onErr);
      resolve();
    });
  });

  let reader = createSmtpReader(socket);

  const cmd = async (line, expectedCodes) => {
    socket.write(`${line}\r\n`);
    const res = await reader.readResponse();
    if (!expectedCodes.includes(res.code)) {
      throw new Error(`SMTP error on "${line.split(' ')[0]}": ${res.code} ${res.message}`);
    }
    return res;
  };

  try {
    const greeting = await reader.readResponse();
    if (greeting.code !== 220) {
      throw new Error(`SMTP greeting failed: ${greeting.code} ${greeting.message}`);
    }

    const ehloHost = process.env.SMTP_EHLO_DOMAIN || 'fastfitnessassistant.ru';
    const ehlo = await cmd(`EHLO ${ehloHost}`, [250]);

    if (!useImplicitTls && ehlo.message.toUpperCase().includes('STARTTLS')) {
      await cmd('STARTTLS', [220]);
      reader.detach();
      socket = tls.connect({ socket, servername: host });
      await new Promise((resolve, reject) => {
        socket.once('error', reject);
        socket.once('secureConnect', resolve);
      });
      reader = createSmtpReader(socket);
      await cmd(`EHLO ${ehloHost}`, [250]);
    }

    await cmd('AUTH LOGIN', [334]);
    await cmd(Buffer.from(user, 'utf8').toString('base64'), [334]);
    await cmd(Buffer.from(pass, 'utf8').toString('base64'), [235]);

    const envelopeFrom = (fromEmail.match(/<([^>]+)>/)?.[1] || fromEmail).trim();
    const fromDomain = envelopeFrom.split('@')[1] || ehloHost;
    const messageId = `<${crypto.randomUUID()}@${fromDomain}>`;

    await cmd(`MAIL FROM:<${envelopeFrom}>`, [250]);
    await cmd(`RCPT TO:<${to}>`, [250, 251]);
    await cmd('DATA', [354]);

    const boundary = `=_ff_${crypto.randomBytes(8).toString('hex')}`;
    const displayFrom = fromEmail.includes('<')
      ? `${encodeBase64Header(fromEmail.split('<')[0].trim())} <${envelopeFrom}>`
      : `${encodeBase64Header('FastFitnessAssistant')} <${envelopeFrom}>`;

    const headers = [
      `From: ${displayFrom}`,
      `To: <${to}>`,
      `Subject: ${encodeBase64Header(subject)}`,
      `Date: ${new Date().toUTCString()}`,
      `Message-ID: ${messageId}`,
      `MIME-Version: 1.0`,
      `Content-Type: text/plain; charset="UTF-8"`,
      `Content-Transfer-Encoding: base64`,
    ];

    const bodyBase64 = Buffer.from(text, 'utf8')
      .toString('base64')
      .replace(/.{1,76}/g, '$&\r\n')
      .trim();

    const mimeMessage = `${headers.join('\r\n')}\r\n\r\n${bodyBase64}\r\n.`;
    socket.write(`${mimeMessage}\r\n`);
    const dataRes = await reader.readResponse();
    if (dataRes.code !== 250) {
      throw new Error(`SMTP DATA rejected: ${dataRes.code} ${dataRes.message}`);
    }

    try {
      await cmd('QUIT', [221, 250]);
    } catch {
      // ignore quit error
    }
    return { ok: true, messageId };
  } finally {
    reader.detach();
    socket.end();
  }
}

export async function sendVerificationEmail({ to, code, name }) {
  const content = buildVerificationEmailContent({ code, name });

  if (!isMailerConfigured()) {
    console.log(`[Mailer] SMTP not configured. Code for ${to}: ${code}`);
    return { sent: false, smtpConfigured: false };
  }

  if (process.env.RESEND_API_KEY?.trim()) {
    await sendViaResend({ to, ...content });
    return { sent: true, smtpConfigured: true };
  }

  await sendViaSmtp({ to, ...content });
  return { sent: true, smtpConfigured: true };
}
