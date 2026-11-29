import React, { useMemo, useState } from 'react';
import { Flame, CalendarCheck2, Trophy } from 'lucide-react';
import type { CalculatedTargets, DailyReport, UnitPreferences } from '../domain/types';
import { calculateDailyTotals, formatEnergy } from '../engine/calculations';
import { formatDateRu } from '../engine/exportFormatter';

interface RegularityHeatmapProps {
  reports: DailyReport[];
  targets: CalculatedTargets;
  units: UnitPreferences;
  weeks?: number;
  previewMode?: boolean;
}

interface DayCell {
  dateISO: string;
  level: 0 | 1 | 2 | 3 | 4;
  mealsCount: number;
  workoutsCount: number;
  caloriesIn: number;
  caloriesBurned: number;
  isFuture: boolean;
}

const MONTH_NAMES_SHORT = [
  'Янв',
  'Фев',
  'Мар',
  'Апр',
  'Май',
  'Июн',
  'Июл',
  'Авг',
  'Сен',
  'Окт',
  'Ноя',
  'Дек',
];

function toLocalISO(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function getLevelClass(level: 0 | 1 | 2 | 3 | 4, isFuture: boolean): string {
  if (isFuture) return 'bg-transparent border border-transparent';
  switch (level) {
    case 0:
      return 'bg-card-elevated border border-line/60';
    case 1:
      return 'bg-lime-500/25 border border-lime-500/30 dark:bg-[#B8F935]/20 dark:border-[#B8F935]/25';
    case 2:
      return 'bg-lime-500/50 border border-lime-500/50 dark:bg-[#B8F935]/45 dark:border-[#B8F935]/45';
    case 3:
      return 'bg-lime-500/80 border border-lime-500/80 dark:bg-[#B8F935]/75 dark:border-[#B8F935]/75';
    case 4:
      return 'bg-lime-500 border border-lime-400 dark:bg-[#B8F935] dark:border-[#D4FF73] shadow-[0_0_8px_rgba(184,249,53,0.35)]';
  }
}

export const RegularityHeatmap: React.FC<RegularityHeatmapProps> = ({
  reports,
  targets,
  units,
  weeks = 18,
  previewMode = false,
}) => {
  const [hovered, setHovered] = useState<DayCell | null>(null);

  const { columns, monthLabels, activeDays, currentStreak, bestStreak } = useMemo(() => {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const todayISO = toLocalISO(today);

    const reportByDate = new Map<string, DailyReport>();
    for (const r of reports) {
      reportByDate.set(r.date, r);
    }

    // Align grid so each column starts on Monday (0=Mon..6=Sun)
    const todayDow = (today.getDay() + 6) % 7;
    const endOfCurrentWeek = new Date(today);
    endOfCurrentWeek.setDate(today.getDate() + (6 - todayDow));

    const totalDays = weeks * 7;
    const startDate = new Date(endOfCurrentWeek);
    startDate.setDate(endOfCurrentWeek.getDate() - (totalDays - 1));

    const cols: DayCell[][] = [];
    const rawMonthStarts: { colIndex: number; label: string }[] = [];
    let prevMonth = -1;

    const flatPastCells: DayCell[] = [];

    for (let w = 0; w < weeks; w++) {
      const col: DayCell[] = [];
      for (let d = 0; d < 7; d++) {
        const cur = new Date(startDate);
        cur.setDate(startDate.getDate() + w * 7 + d);
        const iso = toLocalISO(cur);
        const isFuture = iso > todayISO;

        if (d === 0) {
          const m = cur.getMonth();
          if (m !== prevMonth) {
            rawMonthStarts.push({ colIndex: w, label: MONTH_NAMES_SHORT[m] });
            prevMonth = m;
          }
        }

        let cell: DayCell;
        if (previewMode) {
          // Deterministic pleasant sample pattern for PRO preview
          const seed = (w * 7 + d) * 37 + cur.getDate() * 13;
          const mod = seed % 11;
          const level: 0 | 1 | 2 | 3 | 4 = isFuture
            ? 0
            : mod <= 2
              ? 0
              : mod <= 4
                ? 1
                : mod <= 6
                  ? 2
                  : mod <= 8
                    ? 3
                    : 4;
          cell = {
            dateISO: iso,
            level,
            mealsCount: level === 0 ? 0 : Math.min(4, level + 1),
            workoutsCount: level >= 3 ? 1 : 0,
            caloriesIn: level === 0 ? 0 : 1200 + level * 220,
            caloriesBurned: level >= 3 ? 320 : 0,
            isFuture,
          };
        } else {
          const rep = reportByDate.get(iso);
          if (!rep || isFuture) {
            cell = {
              dateISO: iso,
              level: 0,
              mealsCount: 0,
              workoutsCount: 0,
              caloriesIn: 0,
              caloriesBurned: 0,
              isFuture,
            };
          } else {
            const totals = calculateDailyTotals(rep, targets);
            let score = 0;
            if (rep.meals.length > 0 || rep.waterLiters > 0 || rep.workouts.length > 0) score += 1;
            if (rep.meals.length >= 2 || rep.workouts.length >= 1) score += 1;
            if (totals.caloriesIn >= targets.calories * 0.55) score += 1;
            if (
              rep.workouts.length >= 1 ||
              (totals.caloriesIn >= targets.calories * 0.8 &&
                totals.caloriesIn <= targets.calories * 1.15 &&
                totals.waterLiters >= targets.waterLiters * 0.7)
            ) {
              score += 1;
            }
            cell = {
              dateISO: iso,
              level: Math.min(4, score) as 0 | 1 | 2 | 3 | 4,
              mealsCount: rep.meals.length,
              workoutsCount: rep.workouts.length,
              caloriesIn: totals.caloriesIn,
              caloriesBurned: totals.caloriesBurned,
              isFuture: false,
            };
          }
        }

        col.push(cell);
        if (!isFuture) flatPastCells.push(cell);
      }
      cols.push(col);
    }

    const active = flatPastCells.filter((c) => c.level > 0).length;

    // Best streak across window
    let best = 0;
    let run = 0;
    for (const c of flatPastCells) {
      if (c.level > 0) {
        run += 1;
        if (run > best) best = run;
      } else {
        run = 0;
      }
    }

    // Current streak ending today (or yesterday if today hasn't been logged yet)
    let current = 0;
    for (let i = flatPastCells.length - 1; i >= 0; i--) {
      const c = flatPastCells[i];
      if (c.level > 0) {
        current += 1;
      } else if (i === flatPastCells.length - 1) {
        // Allow today to still be empty without breaking yesterday's active streak
        continue;
      } else {
        break;
      }
    }

    // Filter month labels so adjacent labels always have at least 3 columns (~54px) between them
    const mLabels: { colIndex: number; label: string }[] = [];
    for (let i = 0; i < rawMonthStarts.length; i++) {
      const item = rawMonthStarts[i];
      const next = rawMonthStarts[i + 1];
      // Skip a 1-2 week stub at the very beginning if the next month starts right away
      if (i === 0 && next && next.colIndex - item.colIndex < 3) {
        continue;
      }
      const prev = mLabels[mLabels.length - 1];
      if (!prev || item.colIndex - prev.colIndex >= 3) {
        mLabels.push(item);
      }
    }

    return {
      columns: cols,
      monthLabels: mLabels,
      activeDays: active,
      currentStreak: current,
      bestStreak: best,
    };
  }, [reports, targets, weeks, previewMode]);

  return (
    <div className="space-y-3">
      {/* Compact Stats Strip */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex flex-wrap items-center gap-3">
          <span className="inline-flex items-center gap-1.5 text-ink-secondary">
            <Flame className="w-3.5 h-3.5 text-orange-500" />
            <span>
              Серия: <strong className="text-ink tabular-nums">{currentStreak} дн.</strong>
            </span>
          </span>
          <span className="inline-flex items-center gap-1.5 text-ink-secondary">
            <Trophy className="w-3.5 h-3.5 text-accent-text" />
            <span>
              Рекорд: <strong className="text-ink tabular-nums">{bestStreak} дн.</strong>
            </span>
          </span>
          <span className="inline-flex items-center gap-1.5 text-ink-secondary">
            <CalendarCheck2 className="w-3.5 h-3.5 text-cyan-500" />
            <span>
              Активных дней: <strong className="text-ink tabular-nums">{activeDays}</strong>
            </span>
          </span>
        </div>

        {/* Legend */}
        <div className="flex items-center gap-1 text-[10px] text-ink-faint">
          <span>Меньше</span>
          {([0, 1, 2, 3, 4] as const).map((lvl) => (
            <span
              key={lvl}
              className={`w-2.5 h-2.5 rounded-[3px] inline-block ${getLevelClass(lvl, false)}`}
            />
          ))}
          <span>Больше</span>
        </div>
      </div>

      {/* Scrollable Contribution Grid */}
      <div className="overflow-x-auto pb-1">
        <div className="inline-flex flex-col gap-1.5 min-w-max">
          {/* Month headers aligned identically to week columns (14px cell + 4px gap = 18px/col) */}
          <div className="relative h-4 ml-6" style={{ width: `${columns.length * 18 - 4}px` }}>
            {monthLabels.map((m) => (
              <span
                key={`${m.colIndex}-${m.label}`}
                style={{ left: `${m.colIndex * 18}px` }}
                className="absolute top-0 text-[10px] font-medium text-ink-faint leading-4 whitespace-nowrap select-none"
              >
                {m.label}
              </span>
            ))}
          </div>

          <div className="flex gap-1">
            {/* Weekday labels */}
            <div className="flex flex-col justify-between pr-1.5 py-0.5 text-[9px] text-ink-faint w-5 shrink-0 select-none">
              <span>Пн</span>
              <span>Ср</span>
              <span>Пт</span>
              <span>Вс</span>
            </div>

            {/* Week columns */}
            {columns.map((col, wi) => (
              <div key={wi} className="flex flex-col gap-1">
                {col.map((cell) => (
                  <button
                    key={cell.dateISO}
                    type="button"
                    disabled={cell.isFuture}
                    onMouseEnter={() => !cell.isFuture && setHovered(cell)}
                    onFocus={() => !cell.isFuture && setHovered(cell)}
                    onClick={() => !cell.isFuture && setHovered(cell)}
                    className={`w-3.5 h-3.5 rounded-[3.5px] transition-transform ${
                      cell.isFuture ? '' : 'hover:scale-125 cursor-pointer'
                    } ${getLevelClass(cell.level, cell.isFuture)}`}
                    aria-label={`${cell.dateISO}: ${cell.mealsCount} блюд, ${cell.workoutsCount} тренировок`}
                  />
                ))}
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Hover / Selected Day Detail Bar */}
      <div className="min-h-[22px] text-[11px] text-ink-muted flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-line/70">
        {hovered ? (
          <>
            <span className="font-medium text-ink">{formatDateRu(hovered.dateISO)}</span>
            <span className="tabular-nums">
              {hovered.level === 0
                ? 'Нет записей за этот день'
                : `${hovered.mealsCount} блюд · ${hovered.workoutsCount} трен. · +${formatEnergy(hovered.caloriesIn, units)}${
                    hovered.caloriesBurned > 0
                      ? ` / −${formatEnergy(hovered.caloriesBurned, units)}`
                      : ''
                  }`}
            </span>
          </>
        ) : (
          <span>Наведите или нажмите на клетку, чтобы посмотреть подробности дня</span>
        )}
      </div>
    </div>
  );
};
