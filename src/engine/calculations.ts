import { FOOD_CATALOG, WORKOUT_CATALOG } from '../domain/foodCatalog';
import type {
  ActivityLevel,
  CalculatedTargets,
  CustomFoodItem,
  DailyReport,
  DailyTotals,
  GoalType,
  MealEntry,
  ParsedFoodEntity,
  ParsedWorkoutEntity,
  UnitPreferences,
  UserProfile,
  WorkoutEntry,
} from '../domain/types';

const ACTIVITY_MULTIPLIERS: Record<ActivityLevel, number> = {
  sedentary: 1.2,
  light: 1.375,
  moderate: 1.55,
  active: 1.725,
};

const GOAL_CALORIE_DELTA: Record<GoalType, number> = {
  loss: -350,
  maintain: 0,
  gain: 300,
  recomp: -150,
};

export function calculateUserTargets(profile: UserProfile): CalculatedTargets {
  const baseBmr =
    10 * profile.weightKg +
    6.25 * profile.heightCm -
    5 * profile.age +
    (profile.gender === 'male' ? 5 : -161);

  const bmr = Math.max(1100, Math.round(baseBmr));
  const tdee = Math.round(bmr * ACTIVITY_MULTIPLIERS[profile.activityLevel]);

  if (!profile.autoCalculateTargets) {
    return {
      bmr,
      tdee,
      calories: Math.max(1200, Math.round(profile.customTargets.calories)),
      protein: Math.max(40, Math.round(profile.customTargets.protein)),
      fat: Math.max(30, Math.round(profile.customTargets.fat)),
      carbs: Math.max(50, Math.round(profile.customTargets.carbs)),
      waterLiters: Number(Math.max(1.0, profile.customTargets.waterLiters).toFixed(1)),
      isAuto: false,
    };
  }

  const targetCalories =
    Math.max(1300, Math.round((tdee + GOAL_CALORIE_DELTA[profile.goalType]) / 10) * 10);

  const proteinPerKg = profile.goalType === 'loss' || profile.goalType === 'recomp' ? 1.8 : 1.6;
  const protein = Math.round(profile.weightKg * proteinPerKg);
  const fat = Math.round((targetCalories * 0.27) / 9);
  const remainingForCarbs = Math.max(200, targetCalories - protein * 4 - fat * 9);
  const carbs = Math.round(remainingForCarbs / 4);
  const waterLiters = Number(Math.max(1.8, Math.min(3.5, profile.weightKg * 0.032)).toFixed(1));

  return {
    bmr,
    tdee,
    calories: targetCalories,
    protein,
    fat,
    carbs,
    waterLiters,
    isAuto: true,
  };
}

export function calculateDailyTotals(
  report: DailyReport,
  targets: CalculatedTargets,
): DailyTotals {
  const caloriesIn = Math.round(
    report.meals.reduce((acc, m) => acc + (Number(m.calories) || 0), 0),
  );
  const protein = Math.round(report.meals.reduce((acc, m) => acc + (Number(m.protein) || 0), 0));
  const fat = Math.round(report.meals.reduce((acc, m) => acc + (Number(m.fat) || 0), 0));
  const carbs = Math.round(report.meals.reduce((acc, m) => acc + (Number(m.carbs) || 0), 0));

  const caloriesBurned = Math.round(
    report.workouts.reduce((acc, w) => acc + (Number(w.caloriesBurned) || 0), 0),
  );
  const workoutMinutes = Math.round(
    report.workouts.reduce((acc, w) => acc + (Number(w.durationMin) || 0), 0),
  );
  const workoutDistanceKm = Number(
    report.workouts.reduce((acc, w) => acc + (Number(w.distanceKm) || 0), 0).toFixed(2),
  );

  const waterLiters = Number((Number(report.waterLiters) || 0).toFixed(2));
  const netCalories = caloriesIn - caloriesBurned;
  const adjustedTargetCalories = targets.calories + caloriesBurned;
  const adjustedRemainingCalories = adjustedTargetCalories - caloriesIn;
  const netBalanceVsTarget = netCalories - targets.calories;

  const pct = (val: number, max: number) =>
    max > 0 ? Math.min(140, Math.round((val / max) * 100)) : 0;

  return {
    caloriesIn,
    protein,
    fat,
    carbs,
    caloriesBurned,
    netCalories,
    workoutMinutes,
    workoutDistanceKm,
    waterLiters,
    calorieProgressPct: pct(caloriesIn, targets.calories),
    proteinProgressPct: pct(protein, targets.protein),
    fatProgressPct: pct(fat, targets.fat),
    carbsProgressPct: pct(carbs, targets.carbs),
    waterProgressPct: pct(waterLiters, targets.waterLiters),
    remainingCalories: targets.calories - caloriesIn,
    adjustedTargetCalories,
    adjustedRemainingCalories,
    netBalanceVsTarget,
    adjustedProgressPct: pct(caloriesIn, adjustedTargetCalories),
  };
}

/**
 * Deterministic nutrition calculation from an NLP-extracted food entity,
 * resolving user custom recipes first, then the built-in catalog.
 */
export function buildMealEntryFromParsed(
  entity: ParsedFoodEntity,
  id: string,
  customFoods: CustomFoodItem[] = [],
): MealEntry {
  const customItem = entity.catalogKey
    ? customFoods.find((item) => item.key === entity.catalogKey)
    : undefined;

  const catalogItem =
    customItem ??
    (entity.catalogKey ? FOOD_CATALOG.find((item) => item.key === entity.catalogKey) : undefined);

  const grams = Math.max(10, Math.round(entity.grams));
  const ratio = grams / 100;

  if (catalogItem) {
    return {
      id,
      slot: entity.slot,
      title: catalogItem.name,
      details: `${grams} г${entity.quantityHint ? ` (${entity.quantityHint})` : ''}`,
      grams,
      calories: Math.round(catalogItem.kcalPer100g * ratio),
      protein: Math.round(catalogItem.proteinPer100g * ratio),
      fat: Math.round(catalogItem.fatPer100g * ratio),
      carbs: Math.round(catalogItem.carbsPer100g * ratio),
      source: 'ai',
      tags: catalogItem.tags,
      time: new Date().toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' }),
    };
  }

  // Custom dish recognized by LLM with per-100g reference; deterministic scaling by grams
  if (entity.estimatedPer100g) {
    const p100 = Math.max(0, Math.min(100, entity.estimatedPer100g.protein));
    const f100 = Math.max(0, Math.min(100, entity.estimatedPer100g.fat));
    const c100 = Math.max(0, Math.min(100, entity.estimatedPer100g.carbs));
    const macroKcal100 = p100 * 4 + f100 * 9 + c100 * 4;
    const rawKcal100 = Math.max(0, Math.min(900, entity.estimatedPer100g.kcal));
    // Deterministic guard: if LLM kcal diverges >25% from 4P+9F+4C, prefer macro-consistent kcal
    const safeKcal100 =
      macroKcal100 > 10 && Math.abs(rawKcal100 - macroKcal100) > Math.max(40, rawKcal100 * 0.25)
        ? macroKcal100
        : rawKcal100;

    return {
      id,
      slot: entity.slot,
      title: entity.rawName,
      details: `${grams} г${entity.quantityHint ? ` (${entity.quantityHint})` : ''}`,
      grams,
      calories: Math.round(safeKcal100 * ratio),
      protein: Math.round(p100 * ratio),
      fat: Math.round(f100 * ratio),
      carbs: Math.round(c100 * ratio),
      source: 'ai',
      tags: [],
      time: new Date().toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' }),
    };
  }

  return {
    id,
    slot: entity.slot,
    title: entity.rawName,
    details: `${grams} г · проверьте КБЖУ`,
    grams,
    calories: Math.round(145 * ratio),
    protein: Math.round(8 * ratio),
    fat: Math.round(5 * ratio),
    carbs: Math.round(17 * ratio),
    source: 'ai',
    tags: [],
    time: new Date().toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' }),
  };
}

/**
 * Deterministic meal scaling when user edits grams in the confirmation preview.
 */
export function rescaleMealByGrams(meal: MealEntry, nextGrams: number): MealEntry {
  const safeNext = Math.max(10, Math.round(nextGrams));
  const baseGrams = meal.grams && meal.grams > 0 ? meal.grams : 100;
  const factor = safeNext / baseGrams;
  return {
    ...meal,
    grams: safeNext,
    details: `${safeNext} г`,
    calories: Math.round(meal.calories * factor),
    protein: Math.round(meal.protein * factor),
    fat: Math.round(meal.fat * factor),
    carbs: Math.round(meal.carbs * factor),
  };
}

/**
 * Deterministic calorie burn calculation via MET formula.
 */
export function buildWorkoutEntryFromParsed(
  entity: ParsedWorkoutEntity,
  weightKg: number,
  id: string,
): WorkoutEntry {
  const metInfo = WORKOUT_CATALOG.find((w) => w.category === entity.category);
  const met = metInfo ? metInfo.met[entity.intensity] : 5.0;

  let durationMin = Math.max(5, Math.round(entity.durationMin));
  if (entity.distanceKm && entity.distanceKm > 0 && entity.durationMin === 0) {
    const paceMinPerKm =
      entity.category === 'running' ? 6.0 : entity.category === 'cycling' ? 3.2 : 11.5;
    durationMin = Math.max(8, Math.round(entity.distanceKm * paceMinPerKm));
  }

  const burned = Math.round(((met * 3.5 * Math.max(40, weightKg)) / 200) * durationMin);

  return {
    id,
    category: entity.category,
    title: entity.rawTitle || metInfo?.label || 'Тренировка',
    durationMin,
    distanceKm: entity.distanceKm ? Number(entity.distanceKm.toFixed(2)) : undefined,
    caloriesBurned: burned,
    intensity: entity.intensity,
    notes: 'Расход рассчитан по типу активности и вашему весу',
    source: 'ai',
    time: new Date().toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' }),
  };
}

export function formatEnergy(kcal: number, units: UnitPreferences, withUnit = true): string {
  const value = units.energy === 'kj' ? Math.round(kcal * 4.184) : Math.round(kcal);
  const formatted = value.toLocaleString('ru-RU');
  if (!withUnit) return formatted;
  return `${formatted} ${units.energy === 'kj' ? 'кДж' : 'ккал'}`;
}

export function formatWeight(kg: number, units: UnitPreferences): string {
  if (units.weight === 'lb') {
    return `${(kg * 2.20462).toFixed(1)} lb`;
  }
  return `${kg.toFixed(1)} кг`;
}

export function formatDistance(km: number, units: UnitPreferences): string {
  if (units.distance === 'mi') {
    return `${(km * 0.621371).toFixed(1)} миль`;
  }
  return `${km.toFixed(1)} км`;
}
