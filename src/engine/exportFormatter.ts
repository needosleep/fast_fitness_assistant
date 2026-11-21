import { MEAL_SLOT_LABELS, WORKOUT_CATEGORY_LABELS } from '../domain/foodCatalog';
import type {
  CalculatedTargets,
  DailyReport,
  UnitPreferences,
  UserProfile,
} from '../domain/types';
import {
  calculateDailyTotals,
  formatDistance,
  formatEnergy,
  formatWeight,
} from './calculations';

export interface ExportOptions {
  includeProfileHeader: boolean;
  includeMacros: boolean;
  includeMeals: boolean;
  includeWorkouts: boolean;
  includeNotes: boolean;
}

const STATUS_LABELS: Record<DailyReport['status'], string> = {
  draft_ai: 'Черновик ИИ',
  partial_ai: 'Частично ИИ',
  verified: 'Подтверждён',
};

export function formatDateRu(isoDate: string): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  if (!y || !m || !d) return isoDate;
  const dt = new Date(y, m - 1, d);
  return dt.toLocaleDateString('ru-RU', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
}

export function generateMarkdownExport(
  reports: DailyReport[],
  profile: UserProfile,
  targets: CalculatedTargets,
  units: UnitPreferences,
  options: ExportOptions,
): string {
  const lines: string[] = [];

  lines.push('# FastFitnessAssistent — Отчёт по питанию и активности');
  lines.push('');

  if (options.includeProfileHeader) {
    lines.push('## Профиль и цели');
    lines.push(`- **Пользователь:** ${profile.name} (${profile.age} лет, ${profile.heightCm} см, ${formatWeight(profile.weightKg, units)})`);
    lines.push(`- **Цель:** ${profile.goalLabel} (целевой вес: ${formatWeight(profile.targetWeightKg, units)})`);
    lines.push(
      `- **Дневная норма:** ${formatEnergy(targets.calories, units)} · Б ${targets.protein} г · Ж ${targets.fat} г · У ${targets.carbs} г · Вода ${targets.waterLiters} л`,
    );
    const allRestrictions = [...profile.restrictions.dietary, ...profile.restrictions.physical];
    if (allRestrictions.length > 0) {
      lines.push(`- **Учтённые ограничения:** ${allRestrictions.join(', ')}`);
    }
    lines.push('');
  }

  if (reports.length > 1) {
    const totalsList = reports.map((r) => calculateDailyTotals(r, targets));
    const avgKcal = Math.round(totalsList.reduce((a, t) => a + t.caloriesIn, 0) / reports.length);
    const avgProtein = Math.round(totalsList.reduce((a, t) => a + t.protein, 0) / reports.length);
    const totalBurned = totalsList.reduce((a, t) => a + t.caloriesBurned, 0);
    const totalMin = totalsList.reduce((a, t) => a + t.workoutMinutes, 0);

    lines.push(`## Сводка за период (${reports.length} дн.)`);
    lines.push(`- **Средняя калорийность:** ${formatEnergy(avgKcal, units)} / день (средний белок: ${avgProtein} г)`);
    lines.push(`- **Суммарная активность:** ${totalMin} мин · расход ${formatEnergy(totalBurned, units)}`);
    lines.push('');
  }

  for (const report of reports) {
    const totals = calculateDailyTotals(report, targets);
    lines.push(`---`);
    lines.push(`## ${formatDateRu(report.date)} — ${report.title}`);
    lines.push(`> Статус: **${STATUS_LABELS[report.status]}**${report.bodyWeightKg ? ` · Вес: ${formatWeight(report.bodyWeightKg, units)}` : ''}`);
    lines.push('');

    if (options.includeMacros) {
      lines.push('### Баланс и КБЖУ');
      lines.push('| Показатель | Факт | Норма | Выполнение |');
      lines.push('|---|---:|---:|---:|');
      lines.push(`| Энергия (приход) | ${formatEnergy(totals.caloriesIn, units)} | ${formatEnergy(targets.calories, units)} | ${totals.calorieProgressPct}% |`);
      lines.push(`| Белки | ${totals.protein} г | ${targets.protein} г | ${totals.proteinProgressPct}% |`);
      lines.push(`| Жиры | ${totals.fat} г | ${targets.fat} г | ${totals.fatProgressPct}% |`);
      lines.push(`| Углеводы | ${totals.carbs} г | ${targets.carbs} г | ${totals.carbsProgressPct}% |`);
      lines.push(`| Вода | ${totals.waterLiters} л | ${targets.waterLiters} л | ${totals.waterProgressPct}% |`);
      lines.push(`| Активность (расход) | ${formatEnergy(totals.caloriesBurned, units)} | — | ${totals.workoutMinutes} мин |`);
      lines.push('');
    }

    if (options.includeMeals && report.meals.length > 0) {
      lines.push('### Питание');
      for (const m of report.meals) {
        const slot = MEAL_SLOT_LABELS[m.slot] ?? m.slot;
        lines.push(
          `- **${slot}:** ${m.title} (${m.details || `${m.grams ?? 0} г`}) — **${formatEnergy(m.calories, units)}** (Б ${m.protein} / Ж ${m.fat} / У ${m.carbs})`,
        );
      }
      lines.push('');
    }

    if (options.includeWorkouts && report.workouts.length > 0) {
      lines.push('### Физическая активность');
      for (const w of report.workouts) {
        const dist = w.distanceKm ? `, ${formatDistance(w.distanceKm, units)}` : '';
        lines.push(
          `- **${w.title}** (${WORKOUT_CATEGORY_LABELS[w.category]}): ${w.durationMin} мин${dist} · −${formatEnergy(w.caloriesBurned, units)}${w.notes ? ` — _${w.notes}_` : ''}`,
        );
      }
      lines.push('');
    }

    if (options.includeNotes && (report.summary || report.aiNotes)) {
      lines.push('### Комментарий и заметки');
      if (report.summary) lines.push(report.summary);
      if (report.aiNotes) lines.push(`\n_Заметка ассистента:_ ${report.aiNotes}`);
      lines.push('');
    }
  }

  return lines.join('\n').trim() + '\n';
}

export function generatePlainTextExport(
  reports: DailyReport[],
  profile: UserProfile,
  targets: CalculatedTargets,
  units: UnitPreferences,
  options: ExportOptions,
): string {
  const lines: string[] = [];
  lines.push('FASTFITNESSASSISTENT — ОТЧЁТ ПО ПИТАНИЮ И АКТИВНОСТИ');
  lines.push('===================================================');

  if (options.includeProfileHeader) {
    lines.push(`Пользователь: ${profile.name}, цель: ${profile.goalLabel}`);
    lines.push(
      `Норма: ${formatEnergy(targets.calories, units)} | Б ${targets.protein}г / Ж ${targets.fat}г / У ${targets.carbs}г | Вода ${targets.waterLiters}л`,
    );
    const restr = [...profile.restrictions.dietary, ...profile.restrictions.physical];
    if (restr.length) lines.push(`Ограничения: ${restr.join(', ')}`);
    lines.push('');
  }

  for (const report of reports) {
    const totals = calculateDailyTotals(report, targets);
    lines.push(`---------------------------------------------------`);
    lines.push(`${formatDateRu(report.date)} | ${report.title} [${STATUS_LABELS[report.status]}]`);

    if (options.includeMacros) {
      lines.push(
        `Итого: ${formatEnergy(totals.caloriesIn, units)} / ${formatEnergy(targets.calories, units)} (${totals.calorieProgressPct}%) | Б ${totals.protein}г | Ж ${totals.fat}г | У ${totals.carbs}г | Вода ${totals.waterLiters}л`,
      );
      lines.push(
        `Тренировки: ${totals.workoutMinutes} мин, расход ${formatEnergy(totals.caloriesBurned, units)}, чистый баланс ${formatEnergy(totals.netCalories, units)}`,
      );
    }

    if (options.includeMeals && report.meals.length > 0) {
      lines.push('Питание:');
      for (const m of report.meals) {
        lines.push(
          `  * [${MEAL_SLOT_LABELS[m.slot] ?? m.slot}] ${m.title} — ${formatEnergy(m.calories, units)} (Б${m.protein}/Ж${m.fat}/У${m.carbs})`,
        );
      }
    }

    if (options.includeWorkouts && report.workouts.length > 0) {
      lines.push('Активность:');
      for (const w of report.workouts) {
        const dist = w.distanceKm ? `, ${formatDistance(w.distanceKm, units)}` : '';
        lines.push(`  * ${w.title}: ${w.durationMin} мин${dist}, −${formatEnergy(w.caloriesBurned, units)}`);
      }
    }

    if (options.includeNotes && report.summary) {
      lines.push(`Сводка: ${report.summary}`);
    }
    lines.push('');
  }

  return lines.join('\n').trim() + '\n';
}
