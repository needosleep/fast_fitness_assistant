import React, { useMemo } from 'react';
import { BarChart3, Scale, TrendingDown } from 'lucide-react';
import { calculateDailyTotals, formatEnergy, formatWeight } from '../engine/calculations';
import { useAppState } from '../state/AppStateContext';

function shortDayLabel(iso: string): string {
  const parts = iso.split('-');
  if (parts.length !== 3) return iso;
  return `${parts[2]}.${parts[1]}`;
}

export const AnalyticsPanel: React.FC = () => {
  const { reports, targets, profile, units } = useAppState();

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
    const avgProtein = Math.round(weeklySeries.reduce((s, d) => s + d.protein, 0) / n);
    const totalMinutes = weeklySeries.reduce((s, d) => s + d.workoutMinutes, 0);
    const weights = weeklySeries
      .map((d) => d.weightKg)
      .filter((w): w is number => typeof w === 'number');
    const weightDelta =
      weights.length >= 2 ? Number((weights[weights.length - 1] - weights[0]).toFixed(1)) : 0;

    return { avgKcal, avgProtein, totalMinutes, weights, weightDelta };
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
    <div className="space-y-4">
      {/* Compact KPI Row */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="rounded-2xl bg-[#13161A] border border-[#22272F] p-4">
          <div className="text-[11px] uppercase tracking-wider text-zinc-400">
            Сред. калории ({weeklySeries.length} дн.)
          </div>
          <div className="mt-1 text-lg font-semibold text-[#B8F935] tabular-nums">
            {formatEnergy(weeklySummary.avgKcal, units)}
          </div>
          <div className="text-[11px] text-zinc-500 tabular-nums">
            Цель: {formatEnergy(targets.calories, units)}
          </div>
        </div>

        <div className="rounded-2xl bg-[#13161A] border border-[#22272F] p-4">
          <div className="text-[11px] uppercase tracking-wider text-zinc-400">Сред. белок</div>
          <div className="mt-1 text-lg font-semibold text-blue-400 tabular-nums">
            {weeklySummary.avgProtein} г/день
          </div>
          <div className="text-[11px] text-zinc-500 tabular-nums">Норма: {targets.protein} г</div>
        </div>

        <div className="rounded-2xl bg-[#13161A] border border-[#22272F] p-4">
          <div className="text-[11px] uppercase tracking-wider text-zinc-400">Активность</div>
          <div className="mt-1 text-lg font-semibold text-orange-300 tabular-nums">
            {weeklySummary.totalMinutes} мин
          </div>
          <div className="text-[11px] text-zinc-500">За последние {weeklySeries.length} дн.</div>
        </div>

        <div className="rounded-2xl bg-[#13161A] border border-[#22272F] p-4">
          <div className="text-[11px] uppercase tracking-wider text-zinc-400 flex items-center gap-1">
            <TrendingDown className="w-3.5 h-3.5 text-[#B8F935]" />
            <span>Динамика веса</span>
          </div>
          <div className="mt-1 text-lg font-semibold text-zinc-100 tabular-nums">
            {weeklySummary.weightDelta > 0
              ? `+${weeklySummary.weightDelta}`
              : weeklySummary.weightDelta}{' '}
            кг
          </div>
          <div className="text-[11px] text-zinc-500 tabular-nums">
            Цель: {formatWeight(profile.targetWeightKg, units)}
          </div>
        </div>
      </div>

      {/* Charts Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* 1. Weekly Calories Bar Chart */}
        <section className="rounded-2xl bg-[#13161A] border border-[#22272F] p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <BarChart3 className="w-4 h-4 text-[#B8F935]" />
              <h2 className="text-xs font-semibold uppercase tracking-wider text-zinc-200">
                Калорийность за неделю
              </h2>
            </div>
            <span className="text-[11px] text-zinc-500 tabular-nums">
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
                      stroke="#B8F935"
                      strokeDasharray="4 4"
                      strokeOpacity="0.55"
                      strokeWidth="1.2"
                    />
                    <text x="370" y={targetY - 4} textAnchor="end" fill="#B8F935" fontSize="9">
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
                      fill={over ? '#F97316' : '#B8F935'}
                      fillOpacity={i === weeklySeries.length - 1 ? '1' : '0.72'}
                    />
                    <text
                      x={x + barW / 2}
                      y={y - 5}
                      textAnchor="middle"
                      fill="#A1A1AA"
                      fontSize="9"
                    >
                      {day.caloriesIn}
                    </text>
                    <text
                      x={x + barW / 2}
                      y="158"
                      textAnchor="middle"
                      fill="#71717A"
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

        {/* 2. Weight Trend Line Chart */}
        <section className="rounded-2xl bg-[#13161A] border border-[#22272F] p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Scale className="w-4 h-4 text-cyan-400" />
              <h2 className="text-xs font-semibold uppercase tracking-wider text-zinc-200">
                График веса (кг)
              </h2>
            </div>
            <span className="text-[11px] text-zinc-500 tabular-nums">
              Цель: {profile.targetWeightKg} кг
            </span>
          </div>

          {weightPoints.length < 2 ? (
            <p className="text-xs text-zinc-500 py-10 text-center">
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
                      stroke="#22D3EE"
                      strokeDasharray="4 4"
                      strokeOpacity="0.45"
                      strokeWidth="1.2"
                    />
                    <text x="366" y={ty - 4} textAnchor="end" fill="#22D3EE" fontSize="9">
                      цель {profile.targetWeightKg}
                    </text>
                  </g>
                );
              })()}

              <polyline
                fill="none"
                stroke="#22D3EE"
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
                    <circle cx={x} cy={y} r="4" fill="#0B0D0F" stroke="#22D3EE" strokeWidth="2.2" />
                    <text x={x} y={y - 9} textAnchor="middle" fill="#E4E4E7" fontSize="9.5">
                      {pt.weightKg}
                    </text>
                    <text x={x} y="158" textAnchor="middle" fill="#71717A" fontSize="10">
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
