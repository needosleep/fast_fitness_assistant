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
): string {
  const lines: string[] = [];

  lines.push('# FastFitnessAssistant — Отчёт');
  lines.push('');
  lines.push(
    `**${profile.name}** · Цель: ${profile.goalLabel} · Норма: ${formatEnergy(targets.calories, units)} (Б ${targets.protein} г / Ж ${targets.fat} г / У ${targets.carbs} г · Вода ${targets.waterLiters} л)`,
  );
  lines.push('');

  for (const report of reports) {
    const totals = calculateDailyTotals(report, targets);
    lines.push('---');
    lines.push(`## ${formatDateRu(report.date)}${report.title ? ` — ${report.title}` : ''}`);
    if (report.bodyWeightKg) {
      lines.push(`Вес: ${formatWeight(report.bodyWeightKg, units)}`);
    }
    lines.push('');

    lines.push('### Итоги дня');
    lines.push('| Показатель | Факт | Норма | Выполнение |');
    lines.push('|---|---:|---:|---:|');
    lines.push(
      `| Калории | ${formatEnergy(totals.caloriesIn, units)} | ${formatEnergy(targets.calories, units)} | ${totals.calorieProgressPct}% |`,
    );
    lines.push(`| Белки | ${totals.protein} г | ${targets.protein} г | ${totals.proteinProgressPct}% |`);
    lines.push(`| Жиры | ${totals.fat} г | ${targets.fat} г | ${totals.fatProgressPct}% |`);
    lines.push(`| Углеводы | ${totals.carbs} г | ${targets.carbs} г | ${totals.carbsProgressPct}% |`);
    lines.push(`| Вода | ${totals.waterLiters} л | ${targets.waterLiters} л | ${totals.waterProgressPct}% |`);
    lines.push(
      `| Активность | −${formatEnergy(totals.caloriesBurned, units)} | — | ${totals.workoutMinutes} мин |`,
    );
    lines.push('');

    if (report.meals.length > 0) {
      lines.push('### Питание');
      for (const m of report.meals) {
        const slot = MEAL_SLOT_LABELS[m.slot] ?? m.slot;
        lines.push(
          `- **${slot}:** ${m.title}${m.details ? ` (${m.details})` : ''} — **${formatEnergy(m.calories, units)}** (Б ${m.protein} / Ж ${m.fat} / У ${m.carbs})`,
        );
      }
      lines.push('');
    }

    if (report.workouts.length > 0) {
      lines.push('### Активность');
      for (const w of report.workouts) {
        const dist = w.distanceKm ? `, ${formatDistance(w.distanceKm, units)}` : '';
        lines.push(
          `- **${w.title}** (${WORKOUT_CATEGORY_LABELS[w.category]}): ${w.durationMin} мин${dist} · −${formatEnergy(w.caloriesBurned, units)}`,
        );
      }
      lines.push('');
    }

    if (report.summary.trim()) {
      lines.push('### Заметки');
      lines.push(report.summary.trim());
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
): string {
  const lines: string[] = [];
  lines.push('FASTFITNESSASSISTANT — ОТЧЁТ');
  lines.push('============================');
  lines.push(
    `${profile.name} | Цель: ${profile.goalLabel} | Норма: ${formatEnergy(targets.calories, units)}`,
  );
  lines.push('');

  for (const report of reports) {
    const totals = calculateDailyTotals(report, targets);
    lines.push(`${formatDateRu(report.date)}${report.title ? ` — ${report.title}` : ''}`);
    lines.push(
      `Калории: ${formatEnergy(totals.caloriesIn, units)} / ${formatEnergy(targets.calories, units)} (${totals.calorieProgressPct}%) | Б ${totals.protein}г | Ж ${totals.fat}г | У ${totals.carbs}г | Вода ${totals.waterLiters}л`,
    );
    lines.push(
      `Активность: ${totals.workoutMinutes} мин, расход ${formatEnergy(totals.caloriesBurned, units)}`,
    );

    if (report.meals.length > 0) {
      lines.push('Питание:');
      for (const m of report.meals) {
        lines.push(
          `  • [${MEAL_SLOT_LABELS[m.slot] ?? m.slot}] ${m.title} — ${formatEnergy(m.calories, units)}`,
        );
      }
    }

    if (report.workouts.length > 0) {
      lines.push('Активность:');
      for (const w of report.workouts) {
        const dist = w.distanceKm ? `, ${formatDistance(w.distanceKm, units)}` : '';
        lines.push(`  • ${w.title}: ${w.durationMin} мин${dist}, −${formatEnergy(w.caloriesBurned, units)}`);
      }
    }

    if (report.summary.trim()) {
      lines.push(`Заметки: ${report.summary.trim()}`);
    }
    lines.push('');
  }

  return lines.join('\n').trim() + '\n';
}
