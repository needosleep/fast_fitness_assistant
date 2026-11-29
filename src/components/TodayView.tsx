import React, { useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  BarChart3,
  Crown,
  Flame,
  Pencil,
  Plus,
  ShieldCheck,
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

export const TodayView: React.FC = () => {
  const {
    profile,
    targets,
    units,
    reports,
    todayReport,
    isPro,
    customFoods,
    quickAddCustomFood,
    adjustWater,
    addMeal,
    deleteMeal,
    addWorkout,
    deleteWorkout,
    openReportInHistory,
    setActiveTab,
    uiPrefs,
    updateUIPrefs,
  } = useAppState();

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
      details: mealDetails.trim(),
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
      {/* Compact Onboarding Banner for brand new empty diary */}
      {showOnboarding && (
        <section className="rounded-2xl bg-accent-soft border border-accent-border p-4 flex flex-wrap items-center justify-between gap-3 animate-fade-up">
          <div className="text-sm font-semibold text-accent-text">
            Добро пожаловать в FastFitnessAssistant
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setActiveTab('settings')}
              className="rounded-xl bg-accent text-accent-ink px-3 py-1.5 text-xs font-semibold hover:bg-accent-hover cursor-pointer"
            >
              Настроить цель
            </button>
            <button
              type="button"
              onClick={() => updateUIPrefs({ onboardingDismissed: true })}
              className="p-1.5 text-ink-muted hover:text-ink cursor-pointer"
              aria-label="Скрыть"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </section>
      )}

      {/* Clean Greeting & Goal Card */}
      <section className="ff-card rounded-2xl p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-xl sm:text-2xl font-semibold tracking-tight text-ink">
              {profile.name && profile.name !== 'Гость' ? `Привет, ${profile.name}` : 'Сегодня'}
            </h1>
            <p className="text-sm text-ink-muted mt-0.5">{formatDateRu(todayReport.date)}</p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center rounded-full bg-accent text-accent-ink px-3.5 py-1 text-xs font-semibold">
              Цель: {profile.goalLabel}
            </span>
            <button
              type="button"
              onClick={() => openReportInHistory(todayReport.id)}
              className="w-8 h-8 flex items-center justify-center rounded-full bg-card-inner border border-line text-ink-muted hover:text-ink hover:border-line-strong transition-colors cursor-pointer"
              title="Редактировать день в Истории"
              aria-label="Редактировать день"
            >
              <Pencil className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {allRestrictions.length > 0 && (
          <div className="mt-3.5 pt-3 border-t border-line flex items-center gap-1.5 text-xs text-ink-muted">
            <ShieldCheck className="w-4 h-4 text-accent-text shrink-0" />
            <span className="truncate">{allRestrictions.join(' · ')}</span>
          </div>
        )}
      </section>

      {/* Daily Norm & Macro Rings */}
      <section className="ff-card rounded-2xl p-5 space-y-5">
        <div>
          <div className="flex flex-wrap items-baseline justify-between gap-2 mb-2.5">
            <span className="text-xs font-semibold uppercase tracking-wider text-ink-muted">
              {isPro && totals.caloriesBurned > 0
                ? 'Дневная норма (с учётом тренировок)'
                : 'Дневная норма'}
            </span>
            <div className="flex items-baseline gap-2 tabular-nums">
              <span className="text-lg font-semibold text-accent-text">
                {formatEnergy(totals.caloriesIn, units, false)}
              </span>
              <span className="text-sm text-ink-muted">
                / {formatEnergy(isPro ? totals.adjustedTargetCalories : targets.calories, units)}
              </span>
            </div>
          </div>

          <div className="h-2 w-full rounded-full bg-card-elevated overflow-hidden">
            <div
              className="h-full rounded-full bg-accent transition-all duration-500"
              style={{
                width: `${Math.min(100, isPro ? totals.adjustedProgressPct : totals.calorieProgressPct)}%`,
              }}
            />
          </div>

          <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-ink-muted tabular-nums">
            {isPro ? (
              <span>
                {totals.adjustedRemainingCalories >= 0
                  ? `С учётом тренировок осталось: ${formatEnergy(totals.adjustedRemainingCalories, units)}`
                  : `Превышение (с учётом тренировок): +${formatEnergy(Math.abs(totals.adjustedRemainingCalories), units)}`}
              </span>
            ) : (
              <span>
                {totals.remainingCalories >= 0
                  ? `Осталось: ${formatEnergy(totals.remainingCalories, units)}`
                  : `Превышение: +${formatEnergy(Math.abs(totals.remainingCalories), units)}`}
              </span>
            )}
            <span>
              Расход: −{formatEnergy(totals.caloriesBurned, units)}
            </span>
          </div>

          {isPro && (
            <div className="mt-3.5 rounded-2xl bg-card-inner border border-accent-border/60 p-3.5 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-accent-text">
                  <Crown className="w-3.5 h-3.5 text-amber-400" />
                  <span>Общее потребление с учётом тренировок</span>
                </span>
                <span className="text-[11px] text-ink-faint tabular-nums">
                  {totals.netBalanceVsTarget <= 0
                    ? `Дефицит ${formatEnergy(Math.abs(totals.netBalanceVsTarget), units)}`
                    : `Профицит +${formatEnergy(totals.netBalanceVsTarget, units)}`}
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs tabular-nums">
                <div className="rounded-xl bg-card-solid border border-line px-2.5 py-2 min-w-0">
                  <div className="text-[10px] text-ink-faint">Потреблено</div>
                  <div className="font-semibold text-ink mt-0.5 truncate">
                    +{formatEnergy(totals.caloriesIn, units)}
                  </div>
                </div>
                <div className="rounded-xl bg-card-solid border border-line px-2.5 py-2 min-w-0">
                  <div className="text-[10px] text-ink-faint">Тренировки</div>
                  <div className="font-semibold text-orange-500 mt-0.5 truncate">
                    −{formatEnergy(totals.caloriesBurned, units)}
                  </div>
                </div>
                <div className="rounded-xl bg-card-solid border border-line px-2.5 py-2 min-w-0">
                  <div className="text-[10px] text-ink-faint">Чистое (нетто)</div>
                  <div className="font-semibold text-accent-text mt-0.5 truncate">
                    {formatEnergy(totals.netCalories, units)}
                  </div>
                </div>
              </div>
            </div>
          )}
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
            color="#84CC16"
          />
          <MacroRing
            label="Вода"
            value={totals.waterLiters}
            targetText={`/ ${targets.waterLiters} л`}
            progressPct={totals.waterProgressPct}
            color="#06B6D4"
            onAction={() => adjustWater(todayReport.id, 0.25)}
            actionLabel="+0.25 л"
          />
        </div>

        {reports.length > 1 && (
          <div className="pt-3 border-t border-line flex items-center justify-between gap-3">
            <div className="flex items-end gap-1.5 h-6">
              {weeklyMini.map((d, idx) => (
                <div
                  key={d.id}
                  title={`${d.label}: ${d.pct}%`}
                  className={`w-2.5 rounded-sm transition-all ${
                    idx === weeklyMini.length - 1 ? 'bg-accent' : 'bg-line-strong'
                  }`}
                  style={{ height: `${Math.max(20, Math.min(100, d.pct))}%` }}
                />
              ))}
              <span className="ml-1.5 text-[11px] text-ink-faint">7 дней</span>
            </div>
            <button
              type="button"
              onClick={() => setActiveTab('history')}
              className="inline-flex items-center gap-1.5 text-[11px] font-medium text-ink-muted hover:text-accent-text transition-colors cursor-pointer"
            >
              <BarChart3 className="w-3.5 h-3.5" />
              <span>Динамика</span>
            </button>
          </div>
        )}
      </section>

      {/* Alerts */}
      {issues.length > 0 && (
        <section className="rounded-2xl bg-amber-500/10 border border-amber-500/30 p-4 space-y-2">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-amber-600 dark:text-amber-300">
            <AlertTriangle className="w-4 h-4" />
            <span>Обратите внимание ({issues.length})</span>
          </div>
          <ul className="space-y-1 text-xs text-amber-900 dark:text-amber-100/90">
            {issues.map((issue) => (
              <li key={issue.id}>• {issue.message}</li>
            ))}
          </ul>
        </section>
      )}

      {/* Meals Section */}
      <section className="ff-card rounded-2xl p-5 space-y-3.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Utensils className="w-4 h-4 text-accent-text" />
            <h2 className="text-sm font-semibold uppercase tracking-wider text-ink">Питание</h2>
          </div>
          <button
            type="button"
            onClick={() => setShowAddMeal((v) => !v)}
            className="inline-flex items-center gap-1 rounded-xl bg-card-inner border border-line px-2.5 py-1.5 text-xs font-medium text-ink-secondary hover:border-accent-border hover:text-accent-text transition-colors cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Добавить</span>
          </button>
        </div>

        {favoriteFoods.length > 0 && (
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
            <Star className="w-3.5 h-3.5 text-accent-text shrink-0" />
            {favoriteFoods.map((food) => {
              const portionKcal = Math.round((food.kcalPer100g * food.defaultGrams) / 100);
              return (
                <button
                  key={food.id}
                  type="button"
                  onClick={() => quickAddCustomFood(todayReport.id, food.id)}
                  className="shrink-0 inline-flex items-center gap-1.5 rounded-full bg-card-inner border border-line px-2.5 py-1 text-[11px] text-ink-secondary hover:border-accent-border hover:text-accent-text transition-colors cursor-pointer"
                >
                  <span>+ {food.name}</span>
                  <span className="text-ink-faint tabular-nums">{portionKcal} ккал</span>
                </button>
              );
            })}
          </div>
        )}

        {showAddMeal && (
          <form
            onSubmit={handleAddMeal}
            className="rounded-xl bg-card-inner border border-line p-3.5 space-y-3 animate-fade-up"
          >
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <select
                value={mealSlot}
                onChange={(e) => setMealSlot(e.target.value as MealSlot)}
                className="rounded-lg bg-input border border-line px-2.5 py-2 text-xs text-ink"
              >
                <option value="breakfast">Завтрак</option>
                <option value="lunch">Обед</option>
                <option value="dinner">Ужин</option>
                <option value="snack">Перекус</option>
              </select>
              <input
                value={mealTitle}
                onChange={(e) => setMealTitle(e.target.value)}
                placeholder="Название блюда"
                className="sm:col-span-2 rounded-lg bg-input border border-line px-2.5 py-2 text-xs text-ink placeholder:text-ink-faint"
                required
              />
            </div>
            <input
              value={mealDetails}
              onChange={(e) => setMealDetails(e.target.value)}
              placeholder="Состав / вес"
              className="w-full rounded-lg bg-input border border-line px-2.5 py-2 text-xs text-ink placeholder:text-ink-faint"
            />
            <div className="grid grid-cols-4 gap-2">
              <label className="text-[11px] text-ink-muted">
                Ккал
                <input
                  type="number"
                  min="0"
                  value={mealKcal}
                  onChange={(e) => setMealKcal(e.target.value)}
                  className="mt-1 w-full rounded-lg bg-input border border-line px-2 py-1.5 text-xs text-ink tabular-nums"
                />
              </label>
              <label className="text-[11px] text-ink-muted">
                Белки
                <input
                  type="number"
                  min="0"
                  value={mealP}
                  onChange={(e) => setMealP(e.target.value)}
                  className="mt-1 w-full rounded-lg bg-input border border-line px-2 py-1.5 text-xs text-ink tabular-nums"
                />
              </label>
              <label className="text-[11px] text-ink-muted">
                Жиры
                <input
                  type="number"
                  min="0"
                  value={mealF}
                  onChange={(e) => setMealF(e.target.value)}
                  className="mt-1 w-full rounded-lg bg-input border border-line px-2 py-1.5 text-xs text-ink tabular-nums"
                />
              </label>
              <label className="text-[11px] text-ink-muted">
                Углев.
                <input
                  type="number"
                  min="0"
                  value={mealC}
                  onChange={(e) => setMealC(e.target.value)}
                  className="mt-1 w-full rounded-lg bg-input border border-line px-2 py-1.5 text-xs text-ink tabular-nums"
                />
              </label>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowAddMeal(false)}
                className="px-3 py-1.5 rounded-lg text-xs text-ink-muted hover:text-ink cursor-pointer"
              >
                Отмена
              </button>
              <button
                type="submit"
                className="px-3.5 py-1.5 rounded-lg bg-accent text-accent-ink text-xs font-semibold hover:bg-accent-hover cursor-pointer"
              >
                Сохранить
              </button>
            </div>
          </form>
        )}

        <div className="divide-y divide-line">
          {todayReport.meals.length === 0 ? (
            <p className="py-3 text-sm text-ink-faint">Пока пусто.</p>
          ) : (
            todayReport.meals.map((meal) => (
              <div
                key={meal.id}
                className="py-3 first:pt-1 last:pb-1 flex items-center justify-between gap-3 group"
              >
                <div className="min-w-0">
                  <div className="text-sm font-medium text-ink truncate">
                    {MEAL_SLOT_LABELS[meal.slot] ?? meal.slot}
                  </div>
                  <p className="text-xs text-ink-muted truncate mt-0.5">
                    {meal.title}
                    {meal.details ? ` — ${meal.details}` : ''}
                  </p>
                  <p className="text-[11px] text-ink-faint mt-0.5 tabular-nums">
                    Б {meal.protein} г · Ж {meal.fat} г · У {meal.carbs} г
                  </p>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <span className="text-sm font-semibold text-accent-text tabular-nums">
                    {formatEnergy(meal.calories, units)}
                  </span>
                  <button
                    type="button"
                    onClick={() => deleteMeal(todayReport.id, meal.id)}
                    className="p-1.5 rounded-lg text-ink-faint opacity-70 sm:opacity-0 sm:group-hover:opacity-100 hover:text-rose-500 hover:bg-rose-500/10 transition-all cursor-pointer"
                    aria-label="Удалить"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      </section>

      {/* Activity & Workouts Section */}
      <section className="ff-card rounded-2xl p-5 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Activity className="w-4 h-4 text-accent-text" />
            <h2 className="text-sm font-semibold uppercase tracking-wider text-ink">Активность</h2>
          </div>
          <button
            type="button"
            onClick={() => setShowAddWorkout((v) => !v)}
            className="inline-flex items-center gap-1 rounded-xl bg-card-inner border border-line px-2.5 py-1.5 text-xs font-medium text-ink-secondary hover:border-accent-border hover:text-accent-text transition-colors cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Добавить</span>
          </button>
        </div>

        <div className="grid grid-cols-3 gap-2.5">
          <div className="rounded-xl bg-card-inner border border-line px-3 py-2.5">
            <div className="flex items-center gap-1.5 text-[11px] text-ink-muted">
              <Flame className="w-3.5 h-3.5 text-orange-500" />
              <span>Расход</span>
            </div>
            <div className="mt-1 text-base font-semibold text-ink tabular-nums">
              {formatEnergy(totals.caloriesBurned, units)}
            </div>
          </div>
          <div className="rounded-xl bg-card-inner border border-line px-3 py-2.5">
            <div className="text-[11px] text-ink-muted">Время</div>
            <div className="mt-1 text-base font-semibold text-ink tabular-nums">
              {totals.workoutMinutes} мин
            </div>
          </div>
          <div className="rounded-xl bg-card-inner border border-line px-3 py-2.5">
            <div className="text-[11px] text-ink-muted">Дистанция</div>
            <div className="mt-1 text-base font-semibold text-ink tabular-nums">
              {totals.workoutDistanceKm > 0
                ? formatDistance(totals.workoutDistanceKm, units)
                : '—'}
            </div>
          </div>
        </div>

        {showAddWorkout && (
          <form
            onSubmit={handleAddWorkout}
            className="rounded-xl bg-card-inner border border-line p-3.5 space-y-3 animate-fade-up"
          >
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <select
                value={wCat}
                onChange={(e) => setWCat(e.target.value as WorkoutCategory)}
                className="rounded-lg bg-input border border-line px-2.5 py-2 text-xs text-ink"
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
                placeholder="Название тренировки"
                className="sm:col-span-2 rounded-lg bg-input border border-line px-2.5 py-2 text-xs text-ink placeholder:text-ink-faint"
                required
              />
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              <label className="text-[11px] text-ink-muted">
                Мин
                <input
                  type="number"
                  min="1"
                  value={wDuration}
                  onChange={(e) => setWDuration(e.target.value)}
                  className="mt-1 w-full rounded-lg bg-input border border-line px-2 py-1.5 text-xs text-ink tabular-nums"
                />
              </label>
              <label className="text-[11px] text-ink-muted">
                Дист. (км)
                <input
                  type="number"
                  step="0.1"
                  min="0"
                  value={wDistance}
                  onChange={(e) => setWDistance(e.target.value)}
                  className="mt-1 w-full rounded-lg bg-input border border-line px-2 py-1.5 text-xs text-ink tabular-nums"
                />
              </label>
              <label className="text-[11px] text-ink-muted">
                Расход (ккал)
                <input
                  type="number"
                  min="0"
                  value={wBurned}
                  onChange={(e) => setWBurned(e.target.value)}
                  className="mt-1 w-full rounded-lg bg-input border border-line px-2 py-1.5 text-xs text-ink tabular-nums"
                />
              </label>
              <label className="text-[11px] text-ink-muted">
                Интенсивность
                <select
                  value={wIntensity}
                  onChange={(e) => setWIntensity(e.target.value as WorkoutIntensity)}
                  className="mt-1 w-full rounded-lg bg-input border border-line px-2 py-1.5 text-xs text-ink"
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
                className="px-3 py-1.5 rounded-lg text-xs text-ink-muted hover:text-ink cursor-pointer"
              >
                Отмена
              </button>
              <button
                type="submit"
                className="px-3.5 py-1.5 rounded-lg bg-accent text-accent-ink text-xs font-semibold hover:bg-accent-hover cursor-pointer"
              >
                Сохранить
              </button>
            </div>
          </form>
        )}

        <div className="space-y-2.5">
          {todayReport.workouts.length === 0 ? (
            <p className="py-2 text-sm text-ink-faint">Пока пусто.</p>
          ) : (
            todayReport.workouts.map((w) => (
              <div
                key={w.id}
                className="rounded-xl bg-card-inner border border-line px-3.5 py-3 flex items-center justify-between gap-3 group"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-medium text-ink truncate">{w.title}</span>
                    <span className="text-[10px] px-1.5 py-0.5 rounded bg-card-elevated text-ink-muted">
                      {WORKOUT_CATEGORY_LABELS[w.category]}
                    </span>
                  </div>
                  <p className="text-xs text-ink-muted mt-0.5 tabular-nums">
                    {w.durationMin} мин
                    {w.distanceKm ? ` · ${formatDistance(w.distanceKm, units)}` : ''}
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <span className="text-sm font-semibold text-orange-500 tabular-nums">
                    −{formatEnergy(w.caloriesBurned, units)}
                  </span>
                  <button
                    type="button"
                    onClick={() => deleteWorkout(todayReport.id, w.id)}
                    className="p-1.5 rounded-lg text-ink-faint opacity-70 sm:opacity-0 sm:group-hover:opacity-100 hover:text-rose-500 hover:bg-rose-500/10 transition-all cursor-pointer"
                    aria-label="Удалить"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      </section>
    </div>
  );
};
