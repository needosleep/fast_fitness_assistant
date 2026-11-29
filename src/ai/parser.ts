import { FOOD_CATALOG, WORKOUT_CATALOG } from '../domain/foodCatalog';
import type {
  AiQuotaInfo,
  AssistantParseOutput,
  CustomFoodItem,
  DailyContextSnapshot,
  MealSlot,
  ParsedFoodEntity,
  ParsedWorkoutEntity,
  WorkoutIntensity,
} from '../domain/types';
import { apiParseWithServer } from '../services/apiClient';

export interface IAssistantParser {
  parse(input: string, customFoods?: CustomFoodItem[]): AssistantParseOutput;
}

export interface ResolvedParseResult {
  output: AssistantParseOutput;
  usedSmartAi: boolean;
  limitReached: boolean;
  rateLimited: boolean;
  quota?: AiQuotaInfo;
}

function detectSlotFromText(text: string): MealSlot {
  const lower = text.toLowerCase();
  if (lower.includes('завтрак') || lower.includes('утром')) return 'breakfast';
  if (lower.includes('обед') || lower.includes('днём') || lower.includes('днем')) return 'lunch';
  if (lower.includes('ужин') || lower.includes('вечером')) return 'dinner';
  if (lower.includes('перекус') || lower.includes('полдник')) return 'snack';

  const hour = new Date().getHours();
  if (hour < 11) return 'breakfast';
  if (hour < 16) return 'lunch';
  if (hour < 21) return 'dinner';
  return 'snack';
}

function detectIntensity(segment: string): WorkoutIntensity {
  const lower = segment.toLowerCase();
  if (
    lower.includes('интенсив') ||
    lower.includes('тяжел') ||
    lower.includes('тяжёл') ||
    lower.includes('быстр') ||
    lower.includes('виит') ||
    lower.includes('hiit')
  ) {
    return 'high';
  }
  if (
    lower.includes('лёгк') ||
    lower.includes('легк') ||
    lower.includes('спокойн') ||
    lower.includes('размин')
  ) {
    return 'low';
  }
  return 'moderate';
}

function extractGramsNearAlias(
  text: string,
  aliasIndex: number,
  aliasLength: number,
  defaultGrams: number,
): { grams: number; hint?: string } {
  const gramRe = /(\d+(?:[.,]\d+)?)\s*(?:грамм[а-яё]*|гр\.?|г|мл)(?![а-яёa-z])/i;

  const afterRaw = text.slice(aliasIndex + aliasLength, aliasIndex + aliasLength + 24);
  const afterSegment = afterRaw.split(/[,;.\n]|\s+и\s+/i)[0] ?? '';
  const afterMatch = afterSegment.match(gramRe);
  if (afterMatch) {
    const val = parseFloat(afterMatch[1].replace(',', '.'));
    if (!Number.isNaN(val) && val > 0 && val <= 3000) {
      return { grams: Math.round(val) };
    }
  }

  const beforeRaw = text.slice(Math.max(0, aliasIndex - 22), aliasIndex);
  const beforeParts = beforeRaw.split(/[,;.\n]|\s+и\s+/i);
  const beforeSegment = beforeParts[beforeParts.length - 1] ?? '';
  const beforeMatch = beforeSegment.match(gramRe);
  if (beforeMatch) {
    const val = parseFloat(beforeMatch[1].replace(',', '.'));
    if (!Number.isNaN(val) && val > 0 && val <= 3000) {
      return { grams: Math.round(val) };
    }
  }

  const countBefore = beforeSegment.match(/(\d+)\s*(?:шт\.?)?\s*$/i);
  if (countBefore) {
    const count = parseInt(countBefore[1], 10);
    if (count >= 1 && count <= 10) {
      const unitWeight =
        defaultGrams <= 120
          ? Math.round(defaultGrams * (defaultGrams === 110 ? 0.5 : 1))
          : defaultGrams;
      return { grams: count * unitWeight, hint: `${count} шт.` };
    }
  }

  return { grams: defaultGrams, hint: 'стандартная порция' };
}

export class LocalHeuristicParser implements IAssistantParser {
  parse(input: string, customFoods: CustomFoodItem[] = []): AssistantParseOutput {
    const rawText = input.trim();
    const lower = rawText.toLowerCase();

    const wantsReport =
      lower.includes('отчёт') ||
      lower.includes('отчет') ||
      lower.includes('сводк') ||
      lower.includes('итог дня');

    const wantsAdvice =
      lower.includes('посовет') ||
      lower.includes('что съесть') ||
      lower.includes('что поесть') ||
      lower.includes('сколько остал') ||
      lower.includes('баланс') ||
      lower.includes('рекоменд');

    const defaultSlot = detectSlotFromText(rawText);
    const foods: ParsedFoodEntity[] = [];
    const matchedFoodKeys = new Set<string>();

    const combinedCatalog = [
      ...customFoods.map((cf) => ({
        key: cf.key,
        name: cf.name,
        aliases: [cf.name.toLowerCase(), ...cf.aliases.map((a) => a.toLowerCase())].filter(Boolean),
        defaultGrams: cf.defaultGrams,
      })),
      ...FOOD_CATALOG,
    ];

    const aliasChecks = combinedCatalog.flatMap((item) =>
      item.aliases.map((alias) => ({ item, alias })),
    );
    aliasChecks.sort((a, b) => b.alias.length - a.alias.length);

    const occupiedRanges: [number, number][] = [];

    const escapeRegex = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const findAliasIndex = (haystack: string, alias: string): number => {
      const re = new RegExp(`(?<![а-яёa-z])${escapeRegex(alias)}`, 'i');
      const m = re.exec(haystack);
      return m ? m.index : -1;
    };

    for (const { item, alias } of aliasChecks) {
      if (matchedFoodKeys.has(item.key) || alias.length < 2) continue;
      const idx = findAliasIndex(lower, alias);
      if (idx === -1) continue;
      const end = idx + alias.length;
      const overlaps = occupiedRanges.some(([s, e]) => idx < e && end > s);
      if (overlaps) continue;

      matchedFoodKeys.add(item.key);
      occupiedRanges.push([idx, end]);
      const { grams, hint } = extractGramsNearAlias(rawText, idx, alias.length, item.defaultGrams);
      foods.push({
        catalogKey: item.key,
        rawName: item.name,
        grams,
        slot: defaultSlot,
        quantityHint: hint,
      });
    }

    let waterLiters = 0;
    const litersMatch = lower.match(
      /(\d+(?:[.,]\d+)?)\s*(?:литр[а-яё]*|л)(?![а-яёa-z])\s*(?:вод[а-яё]*)?/i,
    );
    if (litersMatch && (lower.includes('вод') || lower.includes('выпил') || lower.includes('л '))) {
      const val = parseFloat(litersMatch[1].replace(',', '.'));
      if (val > 0 && val <= 6) waterLiters += val;
    }
    const mlWaterMatch = lower.match(/(\d+)\s*мл\s*вод/i);
    if (mlWaterMatch) {
      const val = parseInt(mlWaterMatch[1], 10);
      if (val >= 50 && val <= 4000) waterLiters += val / 1000;
    }
    const glassesMatch = lower.match(/(\d+)\s*стакан[а-яё]*\s*(?:вод[а-яё]*)?/i);
    if (glassesMatch) {
      const count = parseInt(glassesMatch[1], 10);
      if (count >= 1 && count <= 15) waterLiters += count * 0.25;
    }

    const workouts: ParsedWorkoutEntity[] = [];
    const matchedWorkoutCategories = new Set<string>();

    for (const w of WORKOUT_CATALOG) {
      for (const alias of w.aliases) {
        const idx = findAliasIndex(lower, alias);
        if (idx !== -1 && !matchedWorkoutCategories.has(w.category)) {
          // Do not match a workout word if it's inside an already-matched food span (e.g. "йогурт")
          const end = idx + alias.length;
          if (occupiedRanges.some(([s, e]) => idx < e && end > s)) continue;
          // Exact full-word check for very short workout roots like "бег", "зал", "йогу"
          if (alias.length <= 4) {
            const nextChar = lower[end] || '';
            if (/[а-яёa-z]/i.test(nextChar)) continue;
          }
          matchedWorkoutCategories.add(w.category);
          const segment = rawText.slice(Math.max(0, idx - 20), Math.min(rawText.length, idx + 45));

          const distMatch = segment.match(
            /(\d+(?:[.,]\d+)?)\s*(?:километр[а-яё]*|км)(?![а-яёa-z])/i,
          );
          const distanceKm = distMatch ? parseFloat(distMatch[1].replace(',', '.')) : undefined;

          const minMatch = segment.match(/(\d+)\s*(?:минут[а-яё]*|мин)(?![а-яёa-z])/i);
          const hourMatch = segment.match(/(\d+(?:[.,]\d+)?)\s*(?:час[а-яё]*|ч)(?![а-яёa-z])/i);

          let durationMin = 0;
          if (minMatch) {
            durationMin = parseInt(minMatch[1], 10);
          } else if (hourMatch) {
            durationMin = Math.round(parseFloat(hourMatch[1].replace(',', '.')) * 60);
          } else if (!distanceKm) {
            durationMin = w.defaultDurationMin;
          }

          workouts.push({
            category: w.category,
            rawTitle: w.label,
            durationMin,
            distanceKm,
            intensity: detectIntensity(segment),
          });
          break;
        }
      }
    }

    const hasEntries = foods.length > 0 || workouts.length > 0 || waterLiters > 0;

    if (wantsReport && !hasEntries) {
      return {
        intent: 'create_report_draft',
        confidence: 0.94,
        foods: [],
        workouts: [],
        unrecognizedFragments: [],
        rawText,
      };
    }

    if (hasEntries) {
      const totalMatched = foods.length + workouts.length + (waterLiters > 0 ? 1 : 0);
      return {
        intent: 'log_entries',
        confidence: Math.min(0.96, 0.78 + totalMatched * 0.05),
        foods,
        workouts,
        water: waterLiters > 0 ? { liters: Number(waterLiters.toFixed(2)) } : undefined,
        unrecognizedFragments: [],
        rawText,
      };
    }

    if (wantsAdvice) {
      return {
        intent: 'advice',
        confidence: 0.88,
        foods: [],
        workouts: [],
        unrecognizedFragments: [],
        rawText,
      };
    }

    return {
      intent: 'unknown',
      confidence: 0.25,
      foods: [],
      workouts: [],
      unrecognizedFragments: [rawText],
      rawText,
    };
  }
}

export const defaultAssistantParser: IAssistantParser = new LocalHeuristicParser();

export async function parseWithBestAvailableParser(params: {
  text: string;
  customFoods: CustomFoodItem[];
  restrictions: string[];
  dailyContext?: DailyContextSnapshot;
  clientDate?: string;
}): Promise<ResolvedParseResult> {
  const catalogHints = [
    ...params.customFoods.map((cf) => `${cf.key} (${cf.name})`),
    ...FOOD_CATALOG.map((f) => `${f.key} (${f.name})`),
  ];

  const remote = await apiParseWithServer({
    text: params.text,
    catalogHints,
    restrictions: params.restrictions,
    dailyContext: params.dailyContext,
    clientDate: params.clientDate,
  });

  if (remote.status === 429) {
    return {
      output: defaultAssistantParser.parse(params.text, params.customFoods),
      usedSmartAi: false,
      limitReached: false,
      rateLimited: true,
    };
  }

  if (remote.ok && remote.data?.usedLlm && remote.data.result) {
    return {
      output: remote.data.result,
      usedSmartAi: true,
      limitReached: false,
      rateLimited: false,
      quota: remote.data.quota,
    };
  }

  const localOutput = defaultAssistantParser.parse(params.text, params.customFoods);
  return {
    output: localOutput,
    usedSmartAi: false,
    limitReached: Boolean(remote.data?.limitReached),
    rateLimited: false,
    quota: remote.data?.quota,
  };
}
