import http from 'node:http';
import https from 'node:https';

/**
 * Server-side LLM Structured Outputs adapter for FastFitnessAssistent.
 * Uses IPv4-first node:https/node:http requests to avoid Node undici IPv6 hangs.
 * Supports:
 *  - Google Gemini API (generativelanguage.googleapis.com / Vertex Express)
 *  - OpenAI-compatible APIs (OpenAI, OpenRouter, DeepSeek, Ollama)
 */

export const ASSISTANT_PARSE_JSON_SCHEMA = {
  name: 'fastfitness_parse_result',
  strict: true,
  schema: {
    type: 'object',
    additionalProperties: false,
    required: ['intent', 'confidence', 'foods', 'workouts', 'water', 'unrecognizedFragments'],
    properties: {
      intent: {
        type: 'string',
        enum: ['log_entries', 'create_report_draft', 'advice', 'unknown'],
      },
      confidence: {
        type: 'number',
        minimum: 0,
        maximum: 1,
      },
      foods: {
        type: 'array',
        items: {
          type: 'object',
          additionalProperties: false,
          required: ['catalogKey', 'rawName', 'grams', 'slot', 'quantityHint', 'estimatedPer100g'],
          properties: {
            catalogKey: { type: ['string', 'null'] },
            rawName: { type: 'string' },
            grams: { type: 'number', minimum: 5, maximum: 3000 },
            slot: { type: 'string', enum: ['breakfast', 'lunch', 'dinner', 'snack'] },
            quantityHint: { type: ['string', 'null'] },
            estimatedPer100g: {
              type: ['object', 'null'],
              additionalProperties: false,
              required: ['kcal', 'protein', 'fat', 'carbs'],
              properties: {
                kcal: { type: 'number', minimum: 0, maximum: 900 },
                protein: { type: 'number', minimum: 0, maximum: 100 },
                fat: { type: 'number', minimum: 0, maximum: 100 },
                carbs: { type: 'number', minimum: 0, maximum: 100 },
              },
            },
          },
        },
      },
      workouts: {
        type: 'array',
        items: {
          type: 'object',
          additionalProperties: false,
          required: ['category', 'rawTitle', 'durationMin', 'distanceKm', 'intensity'],
          properties: {
            category: {
              type: 'string',
              enum: [
                'running',
                'strength',
                'walking',
                'cycling',
                'swimming',
                'mobility',
                'cardio',
                'other',
              ],
            },
            rawTitle: { type: 'string' },
            durationMin: { type: 'number', minimum: 0, maximum: 480 },
            distanceKm: { type: ['number', 'null'] },
            intensity: { type: 'string', enum: ['low', 'moderate', 'high'] },
          },
        },
      },
      water: {
        type: ['object', 'null'],
        additionalProperties: false,
        required: ['liters'],
        properties: {
          liters: { type: 'number', minimum: 0.05, maximum: 6 },
        },
      },
      unrecognizedFragments: {
        type: 'array',
        items: { type: 'string' },
      },
    },
  },
};

const VALID_INTENTS = new Set(['log_entries', 'create_report_draft', 'advice', 'unknown']);
const VALID_SLOTS = new Set(['breakfast', 'lunch', 'dinner', 'snack']);
const VALID_WORKOUT_CATS = new Set([
  'running',
  'strength',
  'walking',
  'cycling',
  'swimming',
  'mobility',
  'cardio',
  'other',
]);
const VALID_INTENSITIES = new Set(['low', 'moderate', 'high']);

/**
 * Reliable IPv4 HTTP/HTTPS JSON POST helper (prevents Node undici IPv6 hangs).
 */
function postJsonIpv4(urlStr, headers, bodyObj, timeoutMs = 15000) {
  return new Promise((resolve, reject) => {
    const u = new URL(urlStr);
    const isHttps = u.protocol === 'https:';
    const transport = isHttps ? https : http;
    const payload = JSON.stringify(bodyObj);

    const req = transport.request(
      {
        hostname: u.hostname,
        port: u.port || (isHttps ? 443 : 80),
        path: u.pathname + u.search,
        method: 'POST',
        family: 4,
        headers: {
          'Content-Type': 'application/json',
          'Content-Length': Buffer.byteLength(payload),
          ...headers,
        },
        timeout: timeoutMs,
      },
      (res) => {
        let raw = '';
        res.setEncoding('utf8');
        res.on('data', (chunk) => {
          raw += chunk;
        });
        res.on('end', () => {
          resolve({
            ok: (res.statusCode ?? 0) >= 200 && (res.statusCode ?? 0) < 300,
            status: res.statusCode ?? 0,
            text: raw,
          });
        });
      },
    );

    req.on('timeout', () => {
      req.destroy(new Error(`Request timed out after ${timeoutMs}ms`));
    });
    req.on('error', reject);
    req.write(payload);
    req.end();
  });
}

export function sanitizeParsedOutput(raw, originalText) {
  if (!raw || typeof raw !== 'object') {
    throw new Error('Invalid LLM payload');
  }

  const intent = VALID_INTENTS.has(raw.intent) ? raw.intent : 'unknown';
  const confidence =
    typeof raw.confidence === 'number' && !Number.isNaN(raw.confidence)
      ? Math.max(0, Math.min(1, raw.confidence))
      : 0.85;

  const foods = Array.isArray(raw.foods)
    ? raw.foods
        .filter((f) => f && typeof f.rawName === 'string' && f.rawName.trim())
        .map((f) => {
          let estimatedPer100g;
          if (f.estimatedPer100g && typeof f.estimatedPer100g === 'object') {
            const kcal = Number(f.estimatedPer100g.kcal);
            const protein = Number(f.estimatedPer100g.protein);
            const fat = Number(f.estimatedPer100g.fat);
            const carbs = Number(f.estimatedPer100g.carbs);
            if (
              !Number.isNaN(kcal) &&
              !Number.isNaN(protein) &&
              !Number.isNaN(fat) &&
              !Number.isNaN(carbs) &&
              kcal >= 0 &&
              kcal <= 900
            ) {
              estimatedPer100g = {
                kcal: Math.round(kcal),
                protein: Number(Math.max(0, Math.min(100, protein)).toFixed(1)),
                fat: Number(Math.max(0, Math.min(100, fat)).toFixed(1)),
                carbs: Number(Math.max(0, Math.min(100, carbs)).toFixed(1)),
              };
            }
          }
          return {
            catalogKey:
              typeof f.catalogKey === 'string' && f.catalogKey && f.catalogKey !== 'null'
                ? f.catalogKey
                : undefined,
            rawName: f.rawName.trim().slice(0, 120),
            grams: Math.max(10, Math.min(3000, Math.round(Number(f.grams) || 150))),
            slot: VALID_SLOTS.has(f.slot) ? f.slot : 'snack',
            quantityHint:
              typeof f.quantityHint === 'string' && f.quantityHint && f.quantityHint !== 'null'
                ? f.quantityHint
                : undefined,
            estimatedPer100g,
          };
        })
    : [];

  const workouts = Array.isArray(raw.workouts)
    ? raw.workouts
        .filter((w) => w && typeof w.rawTitle === 'string' && w.rawTitle.trim())
        .map((w) => ({
          category: VALID_WORKOUT_CATS.has(w.category) ? w.category : 'other',
          rawTitle: w.rawTitle.trim().slice(0, 120),
          durationMin: Math.max(0, Math.min(480, Math.round(Number(w.durationMin) || 0))),
          distanceKm:
            typeof w.distanceKm === 'number' && w.distanceKm > 0 && w.distanceKm <= 250
              ? Number(w.distanceKm.toFixed(2))
              : undefined,
          intensity: VALID_INTENSITIES.has(w.intensity) ? w.intensity : 'moderate',
        }))
    : [];

  const water =
    raw.water && typeof raw.water.liters === 'number' && raw.water.liters > 0 && raw.water.liters <= 6
      ? { liters: Number(raw.water.liters.toFixed(2)) }
      : undefined;

  const unrecognizedFragments = Array.isArray(raw.unrecognizedFragments)
    ? raw.unrecognizedFragments.filter((x) => typeof x === 'string')
    : [];

  return {
    intent,
    confidence,
    foods,
    workouts,
    water,
    unrecognizedFragments,
    rawText: originalText,
  };
}

export function isLlmConfigured() {
  return Boolean(process.env.LLM_API_KEY && process.env.LLM_API_KEY.trim());
}

function isGoogleKeyOrUrl(apiKey, baseUrl) {
  return (
    apiKey.startsWith('AQ.') ||
    apiKey.startsWith('AIza') ||
    baseUrl.includes('googleapis.com')
  );
}

function stripJsonFences(text) {
  const trimmed = text.trim();
  if (trimmed.startsWith('```')) {
    return trimmed.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '').trim();
  }
  return trimmed;
}

function buildSystemPrompt({ catalogHints, restrictions }) {
  return [
    'Ты — точный парсер записей питания и физической активности для сервиса FastFitnessAssistent.',
    'Верни ТОЛЬКО валидный JSON строго по схеме:',
    '{"intent":"log_entries"|"create_report_draft"|"advice"|"unknown","confidence":0.9,"foods":[{"catalogKey":null|"ключ","rawName":"Название блюда","grams":200,"slot":"breakfast"|"lunch"|"dinner"|"snack","quantityHint":null,"estimatedPer100g":{"kcal":140,"protein":6,"fat":4,"carbs":20}}],"workouts":[{"category":"running"|"strength"|"walking"|"cycling"|"swimming"|"mobility"|"cardio"|"other","rawTitle":"Название","durationMin":30,"distanceKm":null,"intensity":"low"|"moderate"|"high"}],"water":null|{"liters":0.5},"unrecognizedFragments":[]}',
    'Правила:',
    '1. Для любых обычных, домашних или составных блюд (например «400г йогурта с мюсли», «хачапури по-аджарски 250г», «борщ») сохраняй понятное название в rawName и точный вес в grams.',
    '2. Если блюдо точно совпадает с ключом из справочника — укажи catalogKey. Если это кастомное или составное блюдо, которого нет в справочнике — поставь catalogKey: null и ОБЯЗАТЕЛЬНО заполни справочные значения на 100 г в estimatedPer100g (kcal, protein, fat, carbs). Итоговые калории порции система рассчитает сама.',
    '3. Никогда не путай еду с тренировкой (например «йогурт» — это еда, а не йога).',
    catalogHints.length > 0 ? `Справочник ключей: ${catalogHints.slice(0, 60).join(', ')}.` : '',
    restrictions.length > 0 ? `Ограничения пользователя: ${restrictions.join(', ')}.` : '',
  ]
    .filter(Boolean)
    .join('\n');
}

async function callGoogleGemini({ apiKey, baseUrl, model, systemPrompt, userText }) {
  const primaryModel =
    !model || model.startsWith('gpt-') ? 'gemini-3.5-flash-lite' : model.replace(/^models\//, '');

  const fallbackModels = Array.from(
    new Set([
      primaryModel,
      'gemini-3.5-flash-lite',
      'gemini-3.1-flash-lite',
      'gemini-flash-lite-latest',
    ]),
  );

  const useVertex = baseUrl.includes('aiplatform.googleapis.com');
  let lastReason = 'Gemini request failed';

  for (const candidateModel of fallbackModels) {
    const endpoint = useVertex
      ? `https://aiplatform.googleapis.com/v1/publishers/google/models/${candidateModel}:generateContent`
      : `https://generativelanguage.googleapis.com/v1beta/models/${candidateModel}:generateContent`;

    try {
      const resp = await postJsonIpv4(
        endpoint,
        { 'x-goog-api-key': apiKey },
        {
          systemInstruction: { parts: [{ text: systemPrompt }] },
          contents: [{ role: 'user', parts: [{ text: userText }] }],
          generationConfig: {
            temperature: 0.1,
            maxOutputTokens: 700,
            responseMimeType: 'application/json',
          },
        },
        9000,
      );

      if (!resp.ok) {
        lastReason = `Google API (${candidateModel}) HTTP ${resp.status}: ${resp.text.slice(0, 200)}`;
        // Stop immediately on invalid key
        if (resp.status === 401 || resp.status === 403) break;
        continue;
      }

      const data = JSON.parse(resp.text);
      const textPart = data?.candidates?.[0]?.content?.parts
        ?.map((p) => p.text)
        .filter(Boolean)
        .join('');
      if (!textPart) {
        lastReason = `Empty Google API response (${candidateModel})`;
        continue;
      }

      const parsedJson = JSON.parse(stripJsonFences(textPart));
      return { ok: true, result: sanitizeParsedOutput(parsedJson, userText) };
    } catch (err) {
      lastReason = `Google API (${candidateModel}): ${err instanceof Error ? err.message : 'failed'}`;
      continue;
    }
  }

  return { ok: false, reason: lastReason };
}

async function callOpenAiCompatible({ apiKey, baseUrl, model, systemPrompt, userText }) {
  const endpoint = `${baseUrl}/chat/completions`;
  const baseBody = {
    model,
    temperature: 0.1,
    max_tokens: 500,
    messages: [
      { role: 'system', content: systemPrompt },
      { role: 'user', content: userText },
    ],
  };

  const modes = [
    { response_format: { type: 'json_schema', json_schema: ASSISTANT_PARSE_JSON_SCHEMA } },
    { response_format: { type: 'json_object' } },
  ];

  let lastReason = 'OpenAI-compatible request failed';

  for (const mode of modes) {
    const resp = await postJsonIpv4(
      endpoint,
      { Authorization: `Bearer ${apiKey}` },
      { ...baseBody, ...mode },
      15000,
    );

    if (!resp.ok) {
      lastReason = `HTTP ${resp.status}: ${resp.text.slice(0, 220)}`;
      if (resp.status === 401 || resp.status === 403) break;
      continue;
    }

    const data = JSON.parse(resp.text);
    const content = data?.choices?.[0]?.message?.content;
    if (!content) {
      lastReason = 'Empty LLM content';
      continue;
    }

    const parsedJson = JSON.parse(stripJsonFences(content));
    return { ok: true, result: sanitizeParsedOutput(parsedJson, userText) };
  }

  return { ok: false, reason: lastReason };
}

export async function parseWithServerLlm({ text, catalogHints = [], restrictions = [] }) {
  const apiKey = process.env.LLM_API_KEY?.trim();
  const baseUrl = (process.env.LLM_BASE_URL || 'https://api.openai.com/v1').replace(/\/$/, '');
  const model = process.env.LLM_MODEL || 'gpt-4o-mini';

  if (!apiKey) {
    return { ok: false, reason: 'LLM_API_KEY is not configured' };
  }

  const trimmedText = text.slice(0, 450);
  const systemPrompt = buildSystemPrompt({ catalogHints, restrictions });

  try {
    const res = isGoogleKeyOrUrl(apiKey, baseUrl)
      ? await callGoogleGemini({
          apiKey,
          baseUrl,
          model,
          systemPrompt,
          userText: trimmedText,
        })
      : await callOpenAiCompatible({
          apiKey,
          baseUrl,
          model,
          systemPrompt,
          userText: trimmedText,
        });

    if (!res.ok) {
      console.warn('[FastFitness LLM fallback]', res.reason);
    }
    return res;
  } catch (err) {
    const reason = err instanceof Error ? err.message : 'LLM request failed';
    console.warn('[FastFitness LLM error]', reason);
    return { ok: false, reason };
  }
}
