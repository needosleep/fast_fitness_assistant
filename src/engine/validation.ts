import { FOOD_CATALOG, WORKOUT_CATALOG } from '../domain/foodCatalog';
import type {
  DailyReport,
  MealEntry,
  UserProfile,
  ValidationIssue,
  WorkoutEntry,
} from '../domain/types';

function normalize(text: string): string {
  return text.toLowerCase().trim();
}

/**
 * Deterministic check of a meal against schema sanity and user dietary restrictions.
 */
export function validateMealEntry(meal: MealEntry, profile: UserProfile): ValidationIssue[] {
  const issues: ValidationIssue[] = [];

  if (!meal.title.trim()) {
    issues.push({
      id: `meal-empty-${meal.id}`,
      severity: 'error',
      code: 'MEAL_EMPTY_TITLE',
      message: 'Укажите название блюда или приёма пищи.',
      field: meal.id,
    });
  }

  if (meal.calories < 0 || meal.protein < 0 || meal.fat < 0 || meal.carbs < 0) {
    issues.push({
      id: `meal-neg-${meal.id}`,
      severity: 'error',
      code: 'MEAL_NEGATIVE_VALUES',
      message: `В записи «${meal.title}» обнаружены отрицательные значения КБЖУ.`,
      field: meal.id,
    });
  }

  // Macro-to-calorie consistency check (4*P + 9*F + 4*C)
  const expectedKcal = meal.protein * 4 + meal.fat * 9 + meal.carbs * 4;
  if (meal.calories > 50 && expectedKcal > 50) {
    const diff = Math.abs(meal.calories - expectedKcal);
    if (diff > Math.max(90, meal.calories * 0.25)) {
      issues.push({
        id: `meal-macro-mismatch-${meal.id}`,
        severity: 'warning',
        code: 'MACRO_KCAL_MISMATCH',
        message: `«${meal.title}»: указано ${meal.calories} ккал, но по БЖУ выходит ~${Math.round(expectedKcal)} ккал.`,
        field: meal.id,
      });
    }
  }

  // Infer tags from catalog + title/details
  const hay = normalize(`${meal.title} ${meal.details}`);
  const matchedCatalog = FOOD_CATALOG.find((item) =>
    item.aliases.some((alias) => hay.includes(alias)),
  );
  const tags = new Set([...(meal.tags ?? []), ...(matchedCatalog?.tags ?? [])]);

  for (const restriction of profile.restrictions.dietary) {
    const r = normalize(restriction);
    if ((r.includes('лактоз') || r.includes('молоч')) && (tags.has('lactose') || tags.has('dairy'))) {
      issues.push({
        id: `meal-restr-lactose-${meal.id}`,
        severity: 'warning',
        code: 'RESTRICTION_LACTOSE',
        message: `Ограничение профиля («${restriction}»): «${meal.title}» может содержать лактозу.`,
        field: meal.id,
      });
    }
    if (r.includes('орех') && tags.has('nuts')) {
      issues.push({
        id: `meal-restr-nuts-${meal.id}`,
        severity: 'warning',
        code: 'RESTRICTION_NUTS',
        message: `Ограничение профиля («${restriction}»): проверьте состав «${meal.title}» на наличие орехов.`,
        field: meal.id,
      });
    }
    if (r.includes('глютен') && tags.has('gluten')) {
      issues.push({
        id: `meal-restr-gluten-${meal.id}`,
        severity: 'warning',
        code: 'RESTRICTION_GLUTEN',
        message: `Ограничение профиля («${restriction}»): «${meal.title}» может содержать глютен.`,
        field: meal.id,
      });
    }
    if ((r.includes('вегет') || r.includes('без мяс')) && (tags.has('meat') || tags.has('fish'))) {
      issues.push({
        id: `meal-restr-veg-${meal.id}`,
        severity: 'warning',
        code: 'RESTRICTION_MEAT',
        message: `Ограничение профиля («${restriction}»): «${meal.title}» содержит мясо/рыбу.`,
        field: meal.id,
      });
    }
    if (r.includes('сахар') && tags.has('sugar')) {
      issues.push({
        id: `meal-restr-sugar-${meal.id}`,
        severity: 'info',
        code: 'RESTRICTION_SUGAR',
        message: `Напоминание («${restriction}»): в «${meal.title}» обычно повышенное содержание сахара.`,
        field: meal.id,
      });
    }
  }

  return issues;
}

/**
 * Deterministic check of a workout against bounds and physical restrictions.
 */
export function validateWorkoutEntry(
  workout: WorkoutEntry,
  profile: UserProfile,
): ValidationIssue[] {
  const issues: ValidationIssue[] = [];

  if (workout.durationMin <= 0 || workout.durationMin > 480) {
    issues.push({
      id: `workout-dur-${workout.id}`,
      severity: 'warning',
      code: 'WORKOUT_DURATION_RANGE',
      message: `Проверьте длительность тренировки «${workout.title}» (${workout.durationMin} мин).`,
      field: workout.id,
    });
  }

  if (workout.caloriesBurned < 0) {
    issues.push({
      id: `workout-neg-${workout.id}`,
      severity: 'error',
      code: 'WORKOUT_NEGATIVE_KCAL',
      message: `Отрицательный расход калорий в «${workout.title}».`,
      field: workout.id,
    });
  }

  const meta = WORKOUT_CATALOG.find((w) => w.category === workout.category);
  for (const restriction of profile.restrictions.physical) {
    const r = normalize(restriction);
    if ((r.includes('колен') || r.includes('сустав')) && meta?.highKneeImpact && workout.intensity !== 'low') {
      issues.push({
        id: `workout-knee-${workout.id}`,
        severity: 'warning',
        code: 'RESTRICTION_KNEES',
        message: `Физическое ограничение («${restriction}»): ударная нагрузка в «${workout.title}». Рассмотрите ходьбу, вело или плавание.`,
        field: workout.id,
      });
    }
    if ((r.includes('спин') || r.includes('поясниц') || r.includes('осев')) && meta?.spinalLoad && workout.intensity === 'high') {
      issues.push({
        id: `workout-spine-${workout.id}`,
        severity: 'warning',
        code: 'RESTRICTION_SPINE',
        message: `Физическое ограничение («${restriction}»): высокая интенсивность в «${workout.title}» — избегайте осевой нагрузки.`,
        field: workout.id,
      });
    }
  }

  return issues;
}

/**
 * Full deterministic validation of a daily report.
 */
export function validateDailyReport(report: DailyReport, profile: UserProfile): ValidationIssue[] {
  const issues: ValidationIssue[] = [];

  if (report.waterLiters < 0 || report.waterLiters > 10) {
    issues.push({
      id: `report-water-${report.id}`,
      severity: 'warning',
      code: 'WATER_RANGE',
      message: `Необычное значение воды (${report.waterLiters} л) — проверьте ввод.`,
    });
  }

  for (const meal of report.meals) {
    issues.push(...validateMealEntry(meal, profile));
  }

  for (const workout of report.workouts) {
    issues.push(...validateWorkoutEntry(workout, profile));
  }

  return issues;
}
