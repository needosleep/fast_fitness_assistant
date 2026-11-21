import React, { useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  BarChart3,
  Droplets,
  Flame,
  Pencil,
  Plus,
  ShieldCheck,
  Sparkles,
  Star,
  Trash2,
  Utensils,
  X,
} from 'lucide-react';
import { MEAL_SLOT_LABELS, WORKOUT_CATEGORY_LABELS } from '../domain/foodCatalog';
import type { MealSlot, WorkoutCategory, WorkoutIntensity } from '../domain/types';
import {
  calculateDailyTotals,
  formatDistance,
  formatEnergy,
} from '../engine/calculations';
import { formatDateRu } from '../engine/exportFormatter';
import { validateDailyReport } from '../engine/validation';
import { useAppState } from '../state/AppStateContext';
import { MacroRing } from './MacroRing';

type FocusTab = 'all' | 'nutrition' | 'activity';

export const TodayView: React.FC = () => {
  const {
    profile,
    targets,
    units,
    reports,
    todayReport,
    customFoods,
    quickAddCustomFood,
    adjustWater,
    addMeal,
    deleteMeal,
    addWorkout,
    deleteWorkout,
    openReportInHistory,
    setActiveTab,
    setMobileChatOpen,
    uiPrefs,
    updateUIPrefs,
    loadSampleData,
  } = useAppState();

  const [focus, setFocus] = useState<FocusTab>('all');
  const [showAddMeal, setShowAddMeal] = useState(false);
  const [showAddWorkout, setShowAddWorkout] = useState(false);

  const [mealSlot, setMealSlot] = useState<MealSlot>('snack');
  const [mealTitle, setMealTitle] = useState('');
  const [mealDetails, setMealDetails] = useState('');
  const [mealKcal, setMealKcal] = useState('250');
  const [mealP, setMealP] = useState('15');
  const [mealF, setMealF] = useState('8');
  const [mealC, setMealC] = useState('28');

  const [wCat, setWCat] = useState<WorkoutCategory>('walking');
  const [wTitle, setWTitle] = useState('');
  const [wDuration, setWDuration] = useState('35');
  const [wDistance, setWDistance] = useState('');
  const [wBurned, setWBurned] = useState('220');
  const [wIntensity, setWIntensity] = useState<WorkoutIntensity>('moderate');

  const totals = useMemo(
    () => calculateDailyTotals(todayReport, targets),
    [todayReport, targets],
  );
  const issues = useMemo(
    () => validateDailyReport(todayReport, profile),
    [todayReport, profile],
  );
  const favoriteFoods = useMemo(
    () => customFoods.filter((f) => f.isFavorite),
    [customFoods],
  );

  const weeklyMini = useMemo(() => {
    return [...reports]
      .sort((a, b) => a.date.localeCompare(b.date))
      .slice(-7)
      .map((r) => ({
        id: r.id,
        label: r.date.slice(8),
        pct: Math.min(115, calculateDailyTotals(r, targets).calorieProgressPct),
      }));
  }, [reports, targets]);

  const showOnboarding =
    !uiPrefs.onboardingDismissed &&
    todayReport.meals.length === 0 &&
    todayReport.workouts.length === 0;

  const handleAddMeal = (e: React.FormEvent) => {
    e.preventDefault();
    if (!mealTitle.trim()) return;
    addMeal(todayReport.id, {
      slot: mealSlot,
      title: mealTitle.trim(),
      details: mealDetails.trim() || 'Добавлено вручную',
      calories: Math.max(0, Number(mealKcal) || 0),
      protein: Math.max(0, Number(mealP) || 0),
      fat: Math.max(0, Number(mealF) || 0),
      carbs: Math.max(0, Number(mealC) || 0),
      source: 'manual',
      time: new Date().toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' }),
    });
    setMealTitle('');
    setMealDetails('');
    setShowAddMeal(false);
  };

  const handleAddWorkout = (e: React.FormEvent) => {
    e.preventDefault();
    if (!wTitle.trim()) return;
    addWorkout(todayReport.id, {
      category: wCat,
      title: wTitle.trim(),
      durationMin: Math.max(1, Number(wDuration) || 30),
      distanceKm: wDistance ? Math.max(0, Number(wDistance)) : undefined,
      caloriesBurned: Math.max(0, Number(wBurned) || 0),
      intensity: wIntensity,
      source: 'manual',
      time: new Date().toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' }),
    });
    setWTitle('');
    setWDistance('');
    setShowAddWorkout(false);
  };

  const allRestrictions = [...profile.restrictions.dietary, ...profile.restrictions.physical];

  return (
    <div className="space-y-5">
      {/* Clean Onboarding Banner for first-time users */}
      {showOnboarding && (
        <section className="rounded-2xl bg-[#161D12] border border-[#B8F935]/35 p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-0.5 min-w-0">
            <div className="text-sm font-semibold text-[#B8F935]">
              Добро пожаловать в FastFitness
            </div>
            <p className="text-xs text-zinc-300">
              Напишите ассистенту в свободной форме, что вы съели или как потренировались — или сначала укажите цель и ограничения в настройках.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setActiveTab('settings')}
              className="rounded-xl bg-[#B8F935] text-[#0B0D0F] px-3 py-1.5 text-xs font-semibold hover:bg-[#C8FF57] cursor-pointer"
            >
              Настроить цель
            </button>
            <button
              type="button"
              onClick={loadSampleData}
              className="rounded-xl bg-[#1A2116] border border-[#B8F935]/35 text-zinc-200 px-3 py-1.5 text-xs hover:border-[#B8F935]/70 cursor-pointer"
            >
              Загрузить пример
            </button>
            <button
              type="button"
              onClick={() => updateUIPrefs({ onboardingDismissed: true })}
              className="p-1.5 text-zinc-400 hover:text-zinc-200 cursor-pointer"
              aria-label="Скрыть подсказку"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </section>
      )}

      {/* Greeting & Goal Banner */}
      <section className="rounded-2xl bg-[#13161A] border border-[#22272F] p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1 className="text-xl sm:text-2xl font-semibold tracking-tight text-zinc-100">
              {profile.name && profile.name !== 'Гость' ? `Привет, ${profile.name}` : 'Сегодня'}
            </h1>
            <p className="text-sm text-zinc-400 mt-0.5">
              {formatDateRu(todayReport.date)}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center rounded-full bg-[#B8F935] text-[#0B0D0F] px-3.5 py-1 text-xs font-semibold">
              Цель: {profile.goalLabel}
            </span>
            <button
              type="button"
              onClick={() => openReportInHistory(todayReport.id)}
              className="inline-flex items-center gap-1.5 rounded-full bg-[#1A1F26] border border-[#2A303B] px-3 py-1 text-xs text-zinc-300 hover:border-zinc-500 transition-colors cursor-pointer"
            >
              <Pencil className="w-3 h-3" />
              <span>Редактировать день</span>
            </button>
          </div>
        </div>

        {/* Clean segmented focus tabs */}
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-[#1E232B] pt-3.5">
          <div className="inline-flex rounded-xl bg-[#0D1013] border border-[#22272F] p-1">
            {(
              [
                ['all', 'Обзор'],
                ['nutrition', 'Питание'],
                ['activity', 'Активность'],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setFocus(key)}
                className={`px-3 py-1 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                  focus === key
                    ? 'bg-[#1C2129] text-[#B8F935]'
                    : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          {allRestrictions.length > 0 && (
            <div className="flex items-center gap-1.5 text-xs text-zinc-400">
              <ShieldCheck className="w-3.5 h-3.5 text-[#B8F935] shrink-0" />
              <span className="truncate max-w-[260px] sm:max-w-none">
                Учтено: {allRestrictions.join(' · ')}
              </span>
            </div>
          )}
        </div>
      </section>

      {/* Daily Norm & Key KPIs */}
      {(focus === 'all' || focus === 'nutrition') && (
        <section className="rounded-2xl bg-[#13161A] border border-[#22272F] p-5 space-y-5">
          <div>
            <div className="flex flex-wrap items-baseline justify-between gap-2 mb-2.5">
              <span className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
                Дневная норма
              </span>
              <div className="flex items-baseline gap-2 tabular-nums">
                <span className="text-lg font-semibold text-[#B8F935]">
                  {formatEnergy(totals.caloriesIn, units, false)}
                </span>
                <span className="text-sm text-zinc-400">
                  / {formatEnergy(targets.calories, units)}
                </span>
              </div>
            </div>

            <div className="h-2 w-full rounded-full bg-[#1E232B] overflow-hidden">
              <div
                className="h-full rounded-full bg-[#B8F935] transition-all duration-300"
                style={{ width: `${Math.min(100, totals.calorieProgressPct)}%` }}
              />
            </div>

            <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-zinc-400 tabular-nums">
              <span>
                {totals.remainingCalories >= 0
                  ? `Осталось: ${formatEnergy(totals.remainingCalories, units)}`
                  : `Превышение: +${formatEnergy(Math.abs(totals.remainingCalories), units)}`}
              </span>
              <span>
                Активность: −{formatEnergy(totals.caloriesBurned, units)} · Нетто:{' '}
                <strong className="text-zinc-200">{formatEnergy(totals.netCalories, units)}</strong>
              </span>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <MacroRing
              label="Белки"
              value={totals.protein}
              targetText={`/ ${targets.protein} г`}
              progressPct={totals.proteinProgressPct}
              color="#3B82F6"
            />
            <MacroRing
              label="Жиры"
              value={totals.fat}
              targetText={`/ ${targets.fat} г`}
              progressPct={totals.fatProgressPct}
              color="#F97316"
            />
            <MacroRing
              label="Углеводы"
              value={totals.carbs}
              targetText={`/ ${targets.carbs} г`}
              progressPct={totals.carbsProgressPct}
              color="#B8F935"
            />
            <MacroRing
              label="Вода"
              value={totals.waterLiters}
              targetText={`/ ${targets.waterLiters} л`}
              progressPct={totals.waterProgressPct}
              color="#22D3EE"
              onAction={() => adjustWater(todayReport.id, 0.25)}
              actionLabel="+0.25 л"
            />
          </div>

          {reports.length > 1 && (
            <div className="pt-3 border-t border-[#1E232B] flex items-center justify-between gap-3">
              <div className="flex items-end gap-1.5 h-6">
                {weeklyMini.map((d, idx) => (
                  <div
                    key={d.id}
                    title={`День ${d.label}: ${d.pct}% нормы`}
                    className={`w-2.5 rounded-sm transition-all ${
                      idx === weeklyMini.length - 1 ? 'bg-[#B8F935]' : 'bg-[#2A313D]'
                    }`}
                    style={{ height: `${Math.max(20, Math.min(100, d.pct))}%` }}
                  />
                ))}
                <span className="ml-1.5 text-[11px] text-zinc-500">Динамика за неделю</span>
              </div>
              <button
                type="button"
                onClick={() => setActiveTab('history')}
                className="inline-flex items-center gap-1 text-[11px] font-medium text-zinc-400 hover:text-[#B8F935] transition-colors cursor-pointer"
              >
                <BarChart3 className="w-3.5 h-3.5" />
                <span>Открыть графики</span>
              </button>
            </div>
          )}
        </section>
      )}

      {/* Alerts */}
      {issues.length > 0 && (
        <section className="rounded-2xl bg-amber-500/8 border border-amber-500/25 p-4 space-y-2">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-amber-300">
            <AlertTriangle className="w-4 h-4" />
            <span>Обратите внимание ({issues.length})</span>
          </div>
          <ul className="space-y-1 text-xs text-amber-100/90">
            {issues.map((issue) => (
              <li key={issue.id}>• {issue.message}</li>
            ))}
          </ul>
        </section>
      )}

      {/* Meals Section */}
      {(focus === 'all' || focus === 'nutrition') && (
        <section className="rounded-2xl bg-[#13161A] border border-[#22272F] p-5 space-y-3.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Utensils className="w-4 h-4 text-[#B8F935]" />
              <h2 className="text-sm font-semibold uppercase tracking-wider text-zinc-200">
                Питание за сегодня
              </h2>
            </div>
            <button
              type="button"
              onClick={() => setShowAddMeal((v) => !v)}
              className="inline-flex items-center gap-1 rounded-xl bg-[#1A1F26] border border-[#2A313C] px-2.5 py-1.5 text-xs font-medium text-zinc-200 hover:border-[#B8F935]/50 hover:text-[#B8F935] transition-colors cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Добавить</span>
            </button>
          </div>

          {favoriteFoods.length > 0 && (
            <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
              <Star className="w-3.5 h-3.5 text-[#B8F935] shrink-0" />
              {favoriteFoods.map((food) => {
                const portionKcal = Math.round((food.kcalPer100g * food.defaultGrams) / 100);
                return (
                  <button
                    key={food.id}
                    type="button"
                    onClick={() => quickAddCustomFood(todayReport.id, food.id)}
                    className="shrink-0 inline-flex items-center gap-1.5 rounded-full bg-[#0E1115] border border-[#242B35] px-2.5 py-1 text-[11px] text-zinc-300 hover:border-[#B8F935]/50 hover:text-[#B8F935] transition-colors cursor-pointer"
                  >
                    <span>+ {food.name}</span>
                    <span className="text-zinc-500 tabular-nums">{portionKcal} ккал</span>
                  </button>
                );
              })}
            </div>
          )}

          {showAddMeal && (
            <form
              onSubmit={handleAddMeal}
              className="rounded-xl bg-[#0E1115] border border-[#262C36] p-3.5 space-y-3"
            >
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <select
                  value={mealSlot}
                  onChange={(e) => setMealSlot(e.target.value as MealSlot)}
                  className="rounded-lg bg-[#161A20] border border-[#2A313C] px-2.5 py-2 text-xs text-zinc-100"
                >
                  <option value="breakfast">Завтрак</option>
                  <option value="lunch">Обед</option>
                  <option value="dinner">Ужин</option>
                  <option value="snack">Перекус</option>
                </select>
                <input
                  value={mealTitle}
                  onChange={(e) => setMealTitle(e.target.value)}
                  placeholder="Название блюда *"
                  className="sm:col-span-2 rounded-lg bg-[#161A20] border border-[#2A313C] px-2.5 py-2 text-xs text-zinc-100 placeholder:text-zinc-500"
                  required
                />
              </div>
              <input
                value={mealDetails}
                onChange={(e) => setMealDetails(e.target.value)}
                placeholder="Состав / граммовка (например: 200 г)"
                className="w-full rounded-lg bg-[#161A20] border border-[#2A313C] px-2.5 py-2 text-xs text-zinc-100 placeholder:text-zinc-500"
              />
              <div className="grid grid-cols-4 gap-2">
                <label className="text-[11px] text-zinc-400">
                  Ккал
                  <input
                    type="number"
                    min="0"
                    value={mealKcal}
                    onChange={(e) => setMealKcal(e.target.value)}
                    className="mt-1 w-full rounded-lg bg-[#161A20] border border-[#2A313C] px-2 py-1.5 text-xs text-zinc-100 tabular-nums"
                  />
                </label>
                <label className="text-[11px] text-zinc-400">
                  Белки (г)
                  <input
                    type="number"
                    min="0"
                    value={mealP}
                    onChange={(e) => setMealP(e.target.value)}
                    className="mt-1 w-full rounded-lg bg-[#161A20] border border-[#2A313C] px-2 py-1.5 text-xs text-zinc-100 tabular-nums"
                  />
                </label>
                <label className="text-[11px] text-zinc-400">
                  Жиры (г)
                  <input
                    type="number"
                    min="0"
                    value={mealF}
                    onChange={(e) => setMealF(e.target.value)}
                    className="mt-1 w-full rounded-lg bg-[#161A20] border border-[#2A313C] px-2 py-1.5 text-xs text-zinc-100 tabular-nums"
                  />
                </label>
                <label className="text-[11px] text-zinc-400">
                  Углев. (г)
                  <input
                    type="number"
                    min="0"
                    value={mealC}
                    onChange={(e) => setMealC(e.target.value)}
                    className="mt-1 w-full rounded-lg bg-[#161A20] border border-[#2A313C] px-2 py-1.5 text-xs text-zinc-100 tabular-nums"
                  />
                </label>
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowAddMeal(false)}
                  className="px-3 py-1.5 rounded-lg text-xs text-zinc-400 hover:text-zinc-200 cursor-pointer"
                >
                  Отмена
                </button>
                <button
                  type="submit"
                  className="px-3.5 py-1.5 rounded-lg bg-[#B8F935] text-[#0B0D0F] text-xs font-semibold hover:bg-[#C8FF57] cursor-pointer"
                >
                  Добавить
                </button>
              </div>
            </form>
          )}

          <div className="divide-y divide-[#1E232B]">
            {todayReport.meals.length === 0 ? (
              <p className="py-4 text-sm text-zinc-500">
                Записей о питании пока нет — напишите ассистенту или добавьте блюдо вручную.
              </p>
            ) : (
              todayReport.meals.map((meal) => (
                <div
                  key={meal.id}
                  className="py-3 first:pt-1 last:pb-1 flex items-center justify-between gap-3 group"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-medium text-zinc-100 truncate">
                        {MEAL_SLOT_LABELS[meal.slot] ?? meal.slot}
                      </span>
                      {meal.source === 'ai' && (
                        <span className="text-[10px] px-1.5 py-0.5 rounded bg-[#B8F935]/12 text-[#B8F935] font-medium">
                          AI
                        </span>
                      )}
                      {meal.source === 'ai_edited' && (
                        <span className="text-[10px] px-1.5 py-0.5 rounded bg-zinc-800 text-zinc-300">
                          AI · ред.
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-zinc-400 truncate mt-0.5">
                      {meal.title}
                      {meal.details ? ` — ${meal.details}` : ''}
                    </p>
                    <p className="text-[11px] text-zinc-500 mt-0.5 tabular-nums">
                      Б {meal.protein} г · Ж {meal.fat} г · У {meal.carbs} г
                    </p>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <span className="text-sm font-semibold text-[#B8F935] tabular-nums">
                      {formatEnergy(meal.calories, units)}
                    </span>
                    <button
                      type="button"
                      onClick={() => deleteMeal(todayReport.id, meal.id)}
                      className="p-1.5 rounded-lg text-zinc-500 opacity-70 sm:opacity-0 sm:group-hover:opacity-100 hover:text-rose-400 hover:bg-rose-500/10 transition-all cursor-pointer"
                      aria-label="Удалить запись"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </section>
      )}

      {/* Activity & Workouts Section */}
      {(focus === 'all' || focus === 'activity') && (
        <section className="rounded-2xl bg-[#13161A] border border-[#22272F] p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Activity className="w-4 h-4 text-[#B8F935]" />
              <h2 className="text-sm font-semibold uppercase tracking-wider text-zinc-200">
                Активность сегодня
              </h2>
            </div>
            <button
              type="button"
              onClick={() => setShowAddWorkout((v) => !v)}
              className="inline-flex items-center gap-1 rounded-xl bg-[#1A1F26] border border-[#2A313C] px-2.5 py-1.5 text-xs font-medium text-zinc-200 hover:border-[#B8F935]/50 hover:text-[#B8F935] transition-colors cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Тренировка</span>
            </button>
          </div>

          <div className="grid grid-cols-3 gap-2.5">
            <div className="rounded-xl bg-[#0E1115] border border-[#21262F] px-3 py-2.5">
              <div className="flex items-center gap-1.5 text-[11px] text-zinc-400">
                <Flame className="w-3.5 h-3.5 text-orange-400" />
                <span>Расход</span>
              </div>
              <div className="mt-1 text-base font-semibold text-zinc-100 tabular-nums">
                {formatEnergy(totals.caloriesBurned, units)}
              </div>
            </div>
            <div className="rounded-xl bg-[#0E1115] border border-[#21262F] px-3 py-2.5">
              <div className="text-[11px] text-zinc-400">Время</div>
              <div className="mt-1 text-base font-semibold text-zinc-100 tabular-nums">
                {totals.workoutMinutes} мин
              </div>
            </div>
            <div className="rounded-xl bg-[#0E1115] border border-[#21262F] px-3 py-2.5">
              <div className="text-[11px] text-zinc-400">Дистанция</div>
              <div className="mt-1 text-base font-semibold text-zinc-100 tabular-nums">
                {totals.workoutDistanceKm > 0
                  ? formatDistance(totals.workoutDistanceKm, units)
                  : '—'}
              </div>
            </div>
          </div>

          {showAddWorkout && (
            <form
              onSubmit={handleAddWorkout}
              className="rounded-xl bg-[#0E1115] border border-[#262C36] p-3.5 space-y-3"
            >
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <select
                  value={wCat}
                  onChange={(e) => setWCat(e.target.value as WorkoutCategory)}
                  className="rounded-lg bg-[#161A20] border border-[#2A313C] px-2.5 py-2 text-xs text-zinc-100"
                >
                  {Object.entries(WORKOUT_CATEGORY_LABELS).map(([k, lbl]) => (
                    <option key={k} value={k}>
                      {lbl}
                    </option>
                  ))}
                </select>
                <input
                  value={wTitle}
                  onChange={(e) => setWTitle(e.target.value)}
                  placeholder="Название тренировки *"
                  className="sm:col-span-2 rounded-lg bg-[#161A20] border border-[#2A313C] px-2.5 py-2 text-xs text-zinc-100 placeholder:text-zinc-500"
                  required
                />
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                <label className="text-[11px] text-zinc-400">
                  Мин
                  <input
                    type="number"
                    min="1"
                    value={wDuration}
                    onChange={(e) => setWDuration(e.target.value)}
                    className="mt-1 w-full rounded-lg bg-[#161A20] border border-[#2A313C] px-2 py-1.5 text-xs text-zinc-100 tabular-nums"
                  />
                </label>
                <label className="text-[11px] text-zinc-400">
                  Дист. (км)
                  <input
                    type="number"
                    step="0.1"
                    min="0"
                    value={wDistance}
                    onChange={(e) => setWDistance(e.target.value)}
                    placeholder="—"
                    className="mt-1 w-full rounded-lg bg-[#161A20] border border-[#2A313C] px-2 py-1.5 text-xs text-zinc-100 tabular-nums"
                  />
                </label>
                <label className="text-[11px] text-zinc-400">
                  Расход (ккал)
                  <input
                    type="number"
                    min="0"
                    value={wBurned}
                    onChange={(e) => setWBurned(e.target.value)}
                    className="mt-1 w-full rounded-lg bg-[#161A20] border border-[#2A313C] px-2 py-1.5 text-xs text-zinc-100 tabular-nums"
                  />
                </label>
                <label className="text-[11px] text-zinc-400">
                  Интенсивность
                  <select
                    value={wIntensity}
                    onChange={(e) => setWIntensity(e.target.value as WorkoutIntensity)}
                    className="mt-1 w-full rounded-lg bg-[#161A20] border border-[#2A313C] px-2 py-1.5 text-xs text-zinc-100"
                  >
                    <option value="low">Низкая</option>
                    <option value="moderate">Средняя</option>
                    <option value="high">Высокая</option>
                  </select>
                </label>
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowAddWorkout(false)}
                  className="px-3 py-1.5 rounded-lg text-xs text-zinc-400 hover:text-zinc-200 cursor-pointer"
                >
                  Отмена
                </button>
                <button
                  type="submit"
                  className="px-3.5 py-1.5 rounded-lg bg-[#B8F935] text-[#0B0D0F] text-xs font-semibold hover:bg-[#C8FF57] cursor-pointer"
                >
                  Сохранить
                </button>
              </div>
            </form>
          )}

          <div className="space-y-2.5">
            {todayReport.workouts.length === 0 ? (
              <p className="py-2 text-sm text-zinc-500">
                Тренировок сегодня пока нет. Напишите в чат, например: «пробежал 3 км» или «силовая 45 мин».
              </p>
            ) : (
              todayReport.workouts.map((w) => (
                <div
                  key={w.id}
                  className="rounded-xl bg-[#0E1115] border border-[#21262F] px-3.5 py-3 flex items-center justify-between gap-3 group"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-medium text-zinc-100 truncate">{w.title}</span>
                      <span className="text-[10px] px-1.5 py-0.5 rounded bg-[#1A1F26] text-zinc-400">
                        {WORKOUT_CATEGORY_LABELS[w.category]}
                      </span>
                    </div>
                    <p className="text-xs text-zinc-400 mt-0.5 tabular-nums">
                      {w.durationMin} мин
                      {w.distanceKm ? ` · ${formatDistance(w.distanceKm, units)}` : ''}
                      {w.notes ? ` · ${w.notes}` : ''}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="text-sm font-semibold text-orange-300 tabular-nums">
                      −{formatEnergy(w.caloriesBurned, units)}
                    </span>
                    <button
                      type="button"
                      onClick={() => deleteWorkout(todayReport.id, w.id)}
                      className="p-1.5 rounded-lg text-zinc-500 opacity-70 sm:opacity-0 sm:group-hover:opacity-100 hover:text-rose-400 hover:bg-rose-500/10 transition-all cursor-pointer"
                      aria-label="Удалить тренировку"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </section>
      )}

      {/* Quick chat banner */}
      <section className="rounded-2xl bg-[#13161A] border border-[#22272F] px-4 py-3.5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 text-xs text-zinc-400">
          <Droplets className="w-4 h-4 text-cyan-400 shrink-0" />
          <span>Опишите приём пищи или тренировку одной фразой — ассистент сам подсчитает КБЖУ.</span>
        </div>
        <button
          type="button"
          onClick={() => {
            if (window.innerWidth < 1024) {
              setMobileChatOpen(true);
            } else {
              updateUIPrefs({ assistantOpenDesktop: true });
            }
          }}
          className="inline-flex items-center gap-1.5 rounded-xl bg-[#B8F935] text-[#0B0D0F] px-3 py-1.5 text-xs font-semibold hover:bg-[#C8FF57] transition-colors cursor-pointer"
        >
          <Sparkles className="w-3.5 h-3.5" />
          <span>Написать ассистенту</span>
        </button>
      </section>
    </div>
  );
};
