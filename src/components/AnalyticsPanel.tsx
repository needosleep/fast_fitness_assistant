import React, { useMemo } from 'react';
import { BarChart3, Crown, Flame, Grid3X3, Lock, Scale, TrendingDown } from 'lucide-react';
import { calculateDailyTotals, formatEnergy, formatWeight } from '../engine/calculations';
import { useAppState } from '../state/AppStateContext';
import { RegularityHeatmap } from './RegularityHeatmap';

function shortDayLabel(iso: string): string {
  const parts = iso.split('-');
  if (parts.length !== 3) return iso;
  return `${parts[2]}.${parts[1]}`;
}

export const AnalyticsPanel: React.FC = () => {
  const { reports, targets, profile, units, isPro, setProModalOpen } = useAppState();

  const weeklySeries = useMemo(() => {
    const sorted = [...reports]
      .sort((a, b) => a.date.localeCompare(b.date))
      .slice(-7);

    return sorted.map((rep) => {
      const totals = calculateDailyTotals(rep, targets);
      return {
        id: rep.id,
        date: rep.date,
        label: shortDayLabel(rep.date),
        caloriesIn: totals.caloriesIn,
        caloriesBurned: totals.caloriesBurned,
        netCalories: totals.netCalories,
        protein: totals.protein,
        fat: totals.fat,
        carbs: totals.carbs,
        workoutMinutes: totals.workoutMinutes,
        weightKg: rep.bodyWeightKg,
      };
    });
  }, [reports, targets]);

  const weeklySummary = useMemo(() => {
    const n = Math.max(1, weeklySeries.length);
    const avgKcal = Math.round(weeklySeries.reduce((s, d) => s + d.caloriesIn, 0) / n);
    const avgBurned = Math.round(weeklySeries.reduce((s, d) => s + d.caloriesBurned, 0) / n);
    const avgNet = Math.round(weeklySeries.reduce((s, d) => s + d.netCalories, 0) / n);
    const totalIn = weeklySeries.reduce((s, d) => s + d.caloriesIn, 0);
    const totalBurned = weeklySeries.reduce((s, d) => s + d.caloriesBurned, 0);
    const totalNet = weeklySeries.reduce((s, d) => s + d.netCalories, 0);
    const avgProtein = Math.round(weeklySeries.reduce((s, d) => s + d.protein, 0) / n);
    const totalMinutes = weeklySeries.reduce((s, d) => s + d.workoutMinutes, 0);
    const weights = weeklySeries
      .map((d) => d.weightKg)
      .filter((w): w is number => typeof w === 'number');
    const weightDelta =
      weights.length >= 2 ? Number((weights[weights.length - 1] - weights[0]).toFixed(1)) : 0;

    return {
      avgKcal,
      avgBurned,
      avgNet,
      totalIn,
      totalBurned,
      totalNet,
      avgProtein,
      totalMinutes,
      weights,
      weightDelta,
    };
  }, [weeklySeries]);

  const maxKcal = Math.max(
    targets.calories * 1.15,
    ...weeklySeries.map((d) => d.caloriesIn),
    1500,
  );

  const weightPoints = weeklySeries.filter((d) => typeof d.weightKg === 'number');
  const weightValues = weightPoints.map((d) => d.weightKg as number);
  const minW = weightValues.length ? Math.min(...weightValues, profile.targetWeightKg) - 0.5 : 70;
  const maxW = weightValues.length ? Math.max(...weightValues, profile.targetWeightKg) + 0.5 : 80;
  const rangeW = Math.max(0.5, maxW - minW);

  return (
    <div className="space-y-4 animate-fade-up">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="ff-card rounded-2xl p-4">
          <div className="text-[11px] uppercase tracking-wider text-ink-muted">
            Сред. калории ({weeklySeries.length} дн.)
          </div>
          <div className="mt-1 text-lg font-semibold text-accent-text tabular-nums">
            {formatEnergy(weeklySummary.avgKcal, units)}
          </div>
          <div className="text-[11px] text-ink-faint tabular-nums">
            Цель: {formatEnergy(targets.calories, units)}
          </div>
        </div>

        <div className="ff-card rounded-2xl p-4">
          <div className="text-[11px] uppercase tracking-wider text-ink-muted">Сред. белок</div>
          <div className="mt-1 text-lg font-semibold text-blue-500 tabular-nums">
            {weeklySummary.avgProtein} г/день
          </div>
          <div className="text-[11px] text-ink-faint tabular-nums">Норма: {targets.protein} г</div>
        </div>

        <div className="ff-card rounded-2xl p-4">
          <div className="text-[11px] uppercase tracking-wider text-ink-muted">Активность</div>
          <div className="mt-1 text-lg font-semibold text-orange-500 tabular-nums">
            {weeklySummary.totalMinutes} мин
          </div>
          <div className="text-[11px] text-ink-faint">За последние {weeklySeries.length} дн.</div>
        </div>

        <div className="ff-card rounded-2xl p-4">
          <div className="text-[11px] uppercase tracking-wider text-ink-muted flex items-center gap-1">
            <TrendingDown className="w-3.5 h-3.5 text-accent-text" />
            <span>Динамика веса</span>
          </div>
          <div className="mt-1 text-lg font-semibold text-ink tabular-nums">
            {weeklySummary.weightDelta > 0
              ? `+${weeklySummary.weightDelta}`
              : weeklySummary.weightDelta}{' '}
            кг
          </div>
          <div className="text-[11px] text-ink-faint tabular-nums">
            Цель: {formatWeight(profile.targetWeightKg, units)}
          </div>
        </div>
      </div>

      {/* PRO: GitHub-style Regularity Heatmap & Workout-Adjusted Weekly Balance */}
      <section className="ff-card rounded-2xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Grid3X3 className="w-4 h-4 text-accent-text" />
            <h2 className="text-xs font-semibold uppercase tracking-wider text-ink">
              Тепловая карта регулярности
            </h2>
            <span className="inline-flex items-center gap-1 rounded-full bg-accent-soft border border-accent-border px-2 py-0.5 text-[10px] font-semibold text-accent-text">
              <Crown className="w-2.5 h-2.5 text-amber-400" />
              PRO
            </span>
          </div>

          {!isPro && (
            <button
              type="button"
              onClick={() => setProModalOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-card-inner border border-line px-3 py-1.5 text-xs font-semibold text-accent-text hover:border-accent-border transition-colors cursor-pointer"
            >
              <Lock className="w-3 h-3" />
              <span>Открыть в PRO · 499 ₽</span>
            </button>
          )}
        </div>

        <div className={isPro ? '' : 'opacity-65 pointer-events-none select-none'}>
          <RegularityHeatmap
            reports={reports}
            targets={targets}
            units={units}
            weeks={18}
            previewMode={!isPro}
          />
        </div>
      </section>

      {isPro && (
        <section className="ff-card rounded-2xl p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Flame className="w-4 h-4 text-orange-500" />
              <h2 className="text-xs font-semibold uppercase tracking-wider text-ink">
                Общий баланс калорий с учётом тренировок ({weeklySeries.length} дн.)
              </h2>
            </div>
            <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-accent-text">
              <Crown className="w-3 h-3 text-amber-400" />
              PRO
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 tabular-nums">
            <div className="rounded-xl bg-card-inner border border-line p-3.5">
              <div className="text-[11px] text-ink-muted">Потреблено всего</div>
              <div className="mt-1 text-base font-semibold text-ink">
                +{formatEnergy(weeklySummary.totalIn, units)}
              </div>
              <div className="text-[11px] text-ink-faint mt-0.5">
                В среднем {formatEnergy(weeklySummary.avgKcal, units)}/день
              </div>
            </div>
            <div className="rounded-xl bg-card-inner border border-line p-3.5">
              <div className="text-[11px] text-ink-muted">Сожжено тренировками</div>
              <div className="mt-1 text-base font-semibold text-orange-500">
                −{formatEnergy(weeklySummary.totalBurned, units)}
              </div>
              <div className="text-[11px] text-ink-faint mt-0.5">
                В среднем −{formatEnergy(weeklySummary.avgBurned, units)}/день
              </div>
            </div>
            <div className="rounded-xl bg-card-inner border border-accent-border/60 p-3.5">
              <div className="text-[11px] text-ink-muted">Чистое потребление (нетто)</div>
              <div className="mt-1 text-base font-semibold text-accent-text">
                {formatEnergy(weeklySummary.totalNet, units)}
              </div>
              <div className="text-[11px] text-ink-faint mt-0.5">
                В среднем {formatEnergy(weeklySummary.avgNet, units)}/день (цель:{' '}
                {formatEnergy(targets.calories, units)})
              </div>
            </div>
          </div>
        </section>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <section className="ff-card rounded-2xl p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <BarChart3 className="w-4 h-4 text-accent-text" />
              <h2 className="text-xs font-semibold uppercase tracking-wider text-ink">
                Калорийность за неделю
              </h2>
            </div>
            <span className="text-[11px] text-ink-faint tabular-nums">
              Норма: {formatEnergy(targets.calories, units)}
            </span>
          </div>

          <div className="w-full overflow-x-auto">
            <svg viewBox="0 0 380 175" className="w-full h-44">
              {(() => {
                const targetY = 140 - (targets.calories / maxKcal) * 115;
                return (
                  <g>
                    <line
                      x1="8"
                      x2="372"
                      y1={targetY}
                      y2={targetY}
                      stroke="var(--ff-accent-text)"
                      strokeDasharray="4 4"
                      strokeOpacity="0.6"
                      strokeWidth="1.2"
                    />
                    <text
                      x="370"
                      y={targetY - 4}
                      textAnchor="end"
                      fill="var(--ff-accent-text)"
                      fontSize="9"
                    >
                      норма
                    </text>
                  </g>
                );
              })()}

              {weeklySeries.map((day, i) => {
                const step = 356 / Math.max(1, weeklySeries.length);
                const barW = Math.min(30, step * 0.56);
                const x = 14 + i * step + (step - barW) / 2;
                const h = Math.max(4, (day.caloriesIn / maxKcal) * 115);
                const y = 140 - h;
                const over = day.caloriesIn > targets.calories * 1.05;

                return (
                  <g key={day.id}>
                    <rect
                      x={x}
                      y={y}
                      width={barW}
                      height={h}
                      rx="6"
                      fill={over ? '#F97316' : 'var(--ff-accent)'}
                      fillOpacity={i === weeklySeries.length - 1 ? '1' : '0.72'}
                    />
                    <text
                      x={x + barW / 2}
                      y={y - 5}
                      textAnchor="middle"
                      fill="var(--ff-ink-muted)"
                      fontSize="9"
                    >
                      {day.caloriesIn}
                    </text>
                    <text
                      x={x + barW / 2}
                      y="158"
                      textAnchor="middle"
                      fill="var(--ff-ink-faint)"
                      fontSize="10"
                    >
                      {day.label}
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>
        </section>

        <section className="ff-card rounded-2xl p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Scale className="w-4 h-4 text-cyan-500" />
              <h2 className="text-xs font-semibold uppercase tracking-wider text-ink">
                График веса (кг)
              </h2>
            </div>
            <span className="text-[11px] text-ink-faint tabular-nums">
              Цель: {profile.targetWeightKg} кг
            </span>
          </div>

          {weightPoints.length < 2 ? (
            <p className="text-xs text-ink-faint py-10 text-center">
              Укажите вес минимум за 2 дня в журнале, чтобы увидеть график динамики.
            </p>
          ) : (
            <svg viewBox="0 0 380 175" className="w-full h-44">
              {(() => {
                const ty = 135 - ((profile.targetWeightKg - minW) / rangeW) * 105;
                return (
                  <g>
                    <line
                      x1="12"
                      x2="368"
                      y1={ty}
                      y2={ty}
                      stroke="#06B6D4"
                      strokeDasharray="4 4"
                      strokeOpacity="0.5"
                      strokeWidth="1.2"
                    />
                    <text x="366" y={ty - 4} textAnchor="end" fill="#06B6D4" fontSize="9">
                      цель {profile.targetWeightKg}
                    </text>
                  </g>
                );
              })()}

              <polyline
                fill="none"
                stroke="#06B6D4"
                strokeWidth="2.5"
                strokeLinecap="round"
                strokeLinejoin="round"
                points={weightPoints
                  .map((pt, i) => {
                    const x = 24 + (i / Math.max(1, weightPoints.length - 1)) * 332;
                    const y = 135 - (((pt.weightKg as number) - minW) / rangeW) * 105;
                    return `${x},${y}`;
                  })
                  .join(' ')}
              />

              {weightPoints.map((pt, i) => {
                const x = 24 + (i / Math.max(1, weightPoints.length - 1)) * 332;
                const y = 135 - (((pt.weightKg as number) - minW) / rangeW) * 105;
                return (
                  <g key={pt.id}>
                    <circle
                      cx={x}
                      cy={y}
                      r="4"
                      fill="var(--ff-card-solid)"
                      stroke="#06B6D4"
                      strokeWidth="2.2"
                    />
                    <text
                      x={x}
                      y={y - 9}
                      textAnchor="middle"
                      fill="var(--ff-ink)"
                      fontSize="9.5"
                    >
                      {pt.weightKg}
                    </text>
                    <text
                      x={x}
                      y="158"
                      textAnchor="middle"
                      fill="var(--ff-ink-faint)"
                      fontSize="10"
                    >
                      {pt.label}
                    </text>
                  </g>
                );
              })}
            </svg>
          )}
        </section>
      </div>
    </div>
  );
};
