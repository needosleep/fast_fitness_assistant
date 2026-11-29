import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  BarChart3,
  CalendarPlus,
  FileText,
  MessageSquare,
  Plus,
  Search,
  Trash2,
} from 'lucide-react';
import { WORKOUT_CATEGORY_LABELS } from '../domain/foodCatalog';
import type { MealSlot, WorkoutCategory, WorkoutIntensity } from '../domain/types';
import { calculateDailyTotals, formatEnergy } from '../engine/calculations';
import { formatDateRu } from '../engine/exportFormatter';
import { validateDailyReport } from '../engine/validation';
import { useAppState } from '../state/AppStateContext';
import { AnalyticsPanel } from './AnalyticsPanel';
import { NumericInput } from './NumericInput';

export const HistoryView: React.FC = () => {
  const {
    reports,
    selectedReport,
    setSelectedReportId,
    targets,
    units,
    profile,
    updateReport,
    addMeal,
    updateMeal,
    deleteMeal,
    addWorkout,
    updateWorkout,
    deleteWorkout,
    createBlankReport,
  } = useAppState();

  const [subTab, setSubTab] = useState<'records' | 'analytics'>('records');
  const [query, setQuery] = useState('');
  const [newDate, setNewDate] = useState('');

  const filteredReports = useMemo(() => {
    return reports.filter((r) => {
      if (!query.trim()) return true;
      const q = query.toLowerCase();
      return (
        r.title.toLowerCase().includes(q) ||
        r.date.includes(q) ||
        r.summary.toLowerCase().includes(q) ||
        r.meals.some((m) => m.title.toLowerCase().includes(q)) ||
        r.workouts.some((w) => w.title.toLowerCase().includes(q))
      );
    });
  }, [reports, query]);

  const totals = useMemo(
    () => calculateDailyTotals(selectedReport, targets),
    [selectedReport, targets],
  );
  const issues = useMemo(
    () => validateDailyReport(selectedReport, profile),
    [selectedReport, profile],
  );

  const handleCreateDateReport = () => {
    if (!newDate) return;
    createBlankReport(newDate);
    setNewDate('');
  };

  return (
    <div className="space-y-5">
      {/* Minimal Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-xl font-semibold text-ink">История</h1>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-xl bg-card-inner border border-line p-1">
            <button
              type="button"
              onClick={() => setSubTab('records')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                subTab === 'records'
                  ? 'bg-card-elevated text-accent-text'
                  : 'text-ink-muted hover:text-ink'
              }`}
            >
              <FileText className="w-4 h-4" />
              <span>Записи</span>
            </button>
            <button
              type="button"
              onClick={() => setSubTab('analytics')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                subTab === 'analytics'
                  ? 'bg-card-elevated text-accent-text'
                  : 'text-ink-muted hover:text-ink'
              }`}
            >
              <BarChart3 className="w-4 h-4" />
              <span>Динамика</span>
            </button>
          </div>

          {subTab === 'records' && (
            <div className="flex items-center gap-1.5 min-w-0">
              <input
                type="date"
                value={newDate}
                onChange={(e) => setNewDate(e.target.value)}
                className="min-w-0 max-w-[142px] sm:max-w-none rounded-xl bg-input border border-line px-2 sm:px-2.5 py-1.5 text-xs text-ink"
              />
              <button
                type="button"
                onClick={handleCreateDateReport}
                disabled={!newDate}
                className="w-9 h-9 shrink-0 flex items-center justify-center rounded-xl bg-card-inner border border-line text-accent-text hover:border-accent-border disabled:opacity-40 cursor-pointer"
                title="Создать день"
                aria-label="Создать день"
              >
                <CalendarPlus className="w-4 h-4" />
              </button>
            </div>
          )}
        </div>
      </div>

      {subTab === 'analytics' ? (
        <AnalyticsPanel />
      ) : (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-start">
          {/* Left: Days List */}
          <aside className="xl:col-span-4 ff-card rounded-2xl p-3.5 space-y-3">
            <div className="relative">
              <Search className="w-4 h-4 text-ink-faint absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Поиск"
                className="w-full rounded-xl bg-input border border-line pl-9 pr-3 py-2 text-xs text-ink placeholder:text-ink-faint focus:outline-none focus:border-accent-border"
              />
            </div>

            <div className="space-y-2 max-h-[540px] overflow-y-auto pr-0.5">
              {filteredReports.map((rep) => {
                const t = calculateDailyTotals(rep, targets);
                const isSelected = rep.id === selectedReport.id;
                return (
                  <button
                    key={rep.id}
                    type="button"
                    onClick={() => setSelectedReportId(rep.id)}
                    className={`w-full text-left rounded-xl p-3 border transition-all cursor-pointer ${
                      isSelected
                        ? 'bg-accent-soft border-accent-border'
                        : 'bg-card-inner border-line hover:border-line-strong'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-ink tabular-nums">
                        {formatDateRu(rep.date)}
                      </span>
                      <span className="text-xs font-semibold text-accent-text tabular-nums">
                        {formatEnergy(t.caloriesIn, units)}
                      </span>
                    </div>
                    {rep.title && (
                      <div className="mt-1 text-xs text-ink-secondary truncate">{rep.title}</div>
                    )}
                    <div className="mt-1 text-[11px] text-ink-faint tabular-nums">
                      {rep.meals.length} блюд · {rep.workouts.length} трен.
                      {(rep.chatMessages?.filter((m) => m.role === 'user').length ?? 0) > 0
                        ? ` · ${rep.chatMessages!.filter((m) => m.role === 'user').length} сообщ.`
                        : ''}
                    </div>
                  </button>
                );
              })}
              {filteredReports.length === 0 && (
                <p className="text-xs text-ink-faint py-4 text-center">Ничего не найдено.</p>
              )}
            </div>
          </aside>

          {/* Right: Clean Day Editor */}
          <div className="xl:col-span-8 ff-card rounded-2xl p-5 space-y-5">
            <div className="space-y-2 pb-4 border-b border-line">
              <div className="text-xs font-medium text-ink-muted">
                {formatDateRu(selectedReport.date)}
              </div>
              <input
                value={selectedReport.title}
                onChange={(e) =>
                  updateReport(selectedReport.id, (r) => ({ ...r, title: e.target.value }))
                }
                className="w-full rounded-xl bg-input border border-line px-3 py-2 text-sm font-semibold text-ink focus:outline-none focus:border-accent-border"
              />
            </div>

            {/* Key metrics strip */}
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
              <div className="rounded-xl bg-card-inner border border-line p-2.5">
                <div className="text-[10px] uppercase tracking-wider text-ink-faint">Калории</div>
                <div className="mt-0.5 text-sm font-semibold text-accent-text tabular-nums">
                  {formatEnergy(totals.caloriesIn, units)}
                </div>
              </div>
              <div className="rounded-xl bg-card-inner border border-line p-2.5">
                <div className="text-[10px] uppercase tracking-wider text-ink-faint">Б / Ж / У</div>
                <div className="mt-0.5 text-sm font-semibold text-ink tabular-nums">
                  {totals.protein} / {totals.fat} / {totals.carbs}
                </div>
              </div>
              <div className="rounded-xl bg-card-inner border border-line p-2.5">
                <div className="text-[10px] uppercase tracking-wider text-ink-faint">Расход</div>
                <div className="mt-0.5 text-sm font-semibold text-orange-500 tabular-nums">
                  −{formatEnergy(totals.caloriesBurned, units)}
                </div>
              </div>
              <label className="rounded-xl bg-card-inner border border-line p-2.5 block">
                <div className="text-[10px] uppercase tracking-wider text-ink-faint">Вода (л)</div>
                <NumericInput
                  min={0}
                  max={10}
                  decimals={2}
                  value={selectedReport.waterLiters}
                  onCommit={(v) => {
                    if (v !== undefined) {
                      updateReport(selectedReport.id, (r) => ({ ...r, waterLiters: v }));
                    }
                  }}
                  className="mt-0.5 w-full bg-transparent text-sm font-semibold text-cyan-600 dark:text-cyan-300 tabular-nums focus:outline-none"
                />
              </label>
              <label className="rounded-xl bg-card-inner border border-line p-2.5 block">
                <div className="text-[10px] uppercase tracking-wider text-ink-faint">Вес (кг)</div>
                <NumericInput
                  min={30}
                  max={250}
                  decimals={1}
                  allowEmpty
                  value={selectedReport.bodyWeightKg}
                  onCommit={(v) =>
                    updateReport(selectedReport.id, (r) => ({ ...r, bodyWeightKg: v }))
                  }
                  className="mt-0.5 w-full bg-transparent text-sm font-semibold text-ink tabular-nums focus:outline-none"
                />
              </label>
            </div>

            {issues.length > 0 && (
              <div className="rounded-xl bg-amber-500/10 border border-amber-500/30 p-3 space-y-1">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-amber-600 dark:text-amber-300">
                  <AlertTriangle className="w-3.5 h-3.5" />
                  <span>Обратите внимание ({issues.length})</span>
                </div>
                {issues.map((i) => (
                  <p key={i.id} className="text-xs text-amber-900 dark:text-amber-100/90">
                    • {i.message}
                  </p>
                ))}
              </div>
            )}

            {/* Single unified Day Summary / Notes field */}
            <label className="block space-y-1.5">
              <span className="text-xs font-semibold uppercase tracking-wider text-ink-muted">
                Сводка дня
              </span>
              <textarea
                rows={3}
                value={selectedReport.summary}
                onChange={(e) =>
                  updateReport(selectedReport.id, (r) => ({ ...r, summary: e.target.value }))
                }
                className="w-full rounded-xl bg-input border border-line p-3 text-xs text-ink leading-relaxed focus:outline-none focus:border-accent-border"
              />
            </label>

            {/* Editable Meals */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-ink-secondary">
                  Питание ({selectedReport.meals.length})
                </h3>
                <button
                  type="button"
                  onClick={() =>
                    addMeal(selectedReport.id, {
                      slot: 'snack',
                      title: 'Новый приём пищи',
                      details: '150 г',
                      calories: 200,
                      protein: 12,
                      fat: 6,
                      carbs: 24,
                      source: 'manual',
                    })
                  }
                  className="inline-flex items-center gap-1 rounded-lg bg-card-inner border border-line px-2.5 py-1 text-[11px] font-medium text-ink-secondary hover:border-accent-border cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5 text-accent-text" />
                  <span>Добавить</span>
                </button>
              </div>

              <div className="space-y-2">
                {selectedReport.meals.map((meal) => (
                  <div
                    key={meal.id}
                    className="rounded-xl bg-card-inner border border-line p-3 space-y-2"
                  >
                    <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                      <select
                        value={meal.slot}
                        onChange={(e) =>
                          updateMeal(selectedReport.id, meal.id, {
                            slot: e.target.value as MealSlot,
                          })
                        }
                        className="sm:col-span-3 rounded-lg bg-input border border-line px-2 py-1.5 text-xs text-ink"
                      >
                        <option value="breakfast">Завтрак</option>
                        <option value="lunch">Обед</option>
                        <option value="dinner">Ужин</option>
                        <option value="snack">Перекус</option>
                      </select>
                      <input
                        value={meal.title}
                        onChange={(e) =>
                          updateMeal(selectedReport.id, meal.id, { title: e.target.value })
                        }
                        className="sm:col-span-5 rounded-lg bg-input border border-line px-2.5 py-1.5 text-xs text-ink"
                      />
                      <input
                        value={meal.details}
                        onChange={(e) =>
                          updateMeal(selectedReport.id, meal.id, { details: e.target.value })
                        }
                        className="sm:col-span-3 rounded-lg bg-input border border-line px-2.5 py-1.5 text-xs text-ink-secondary"
                      />
                      <button
                        type="button"
                        onClick={() => deleteMeal(selectedReport.id, meal.id)}
                        className="sm:col-span-1 flex items-center justify-center rounded-lg text-ink-faint hover:text-rose-500 hover:bg-rose-500/10 py-1.5 cursor-pointer"
                        aria-label="Удалить"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    <div className="grid grid-cols-4 gap-2">
                      {(
                        [
                          ['calories', 'Ккал', meal.calories],
                          ['protein', 'Белки', meal.protein],
                          ['fat', 'Жиры', meal.fat],
                          ['carbs', 'Углев.', meal.carbs],
                        ] as const
                      ).map(([field, label, val]) => (
                        <label key={field} className="text-[10px] text-ink-faint">
                          {label}
                          <NumericInput
                            min={0}
                            max={field === 'calories' ? 10000 : 1000}
                            value={val}
                            onCommit={(v) => {
                              if (v !== undefined) {
                                updateMeal(selectedReport.id, meal.id, { [field]: v });
                              }
                            }}
                            className="mt-0.5 w-full rounded-lg bg-input border border-line px-2 py-1 text-xs text-ink tabular-nums"
                          />
                        </label>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Editable Workouts */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-ink-secondary">
                  Активность ({selectedReport.workouts.length})
                </h3>
                <button
                  type="button"
                  onClick={() =>
                    addWorkout(selectedReport.id, {
                      category: 'walking',
                      title: 'Тренировка',
                      durationMin: 30,
                      caloriesBurned: 180,
                      intensity: 'moderate',
                      notes: '',
                      source: 'manual',
                    })
                  }
                  className="inline-flex items-center gap-1 rounded-lg bg-card-inner border border-line px-2.5 py-1 text-[11px] font-medium text-ink-secondary hover:border-accent-border cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5 text-accent-text" />
                  <span>Добавить</span>
                </button>
              </div>

              <div className="space-y-2">
                {selectedReport.workouts.map((w) => (
                  <div
                    key={w.id}
                    className="rounded-xl bg-card-inner border border-line p-3 space-y-2"
                  >
                    <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                      <select
                        value={w.category}
                        onChange={(e) =>
                          updateWorkout(selectedReport.id, w.id, {
                            category: e.target.value as WorkoutCategory,
                          })
                        }
                        className="sm:col-span-3 rounded-lg bg-input border border-line px-2 py-1.5 text-xs text-ink"
                      >
                        {Object.entries(WORKOUT_CATEGORY_LABELS).map(([k, lbl]) => (
                          <option key={k} value={k}>
                            {lbl}
                          </option>
                        ))}
                      </select>
                      <input
                        value={w.title}
                        onChange={(e) =>
                          updateWorkout(selectedReport.id, w.id, { title: e.target.value })
                        }
                        className="sm:col-span-4 rounded-lg bg-input border border-line px-2.5 py-1.5 text-xs text-ink"
                      />
                      <input
                        value={w.notes ?? ''}
                        onChange={(e) =>
                          updateWorkout(selectedReport.id, w.id, { notes: e.target.value })
                        }
                        className="sm:col-span-4 rounded-lg bg-input border border-line px-2.5 py-1.5 text-xs text-ink-secondary"
                      />
                      <button
                        type="button"
                        onClick={() => deleteWorkout(selectedReport.id, w.id)}
                        className="sm:col-span-1 flex items-center justify-center rounded-lg text-ink-faint hover:text-rose-500 hover:bg-rose-500/10 py-1.5 cursor-pointer"
                        aria-label="Удалить"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                      <label className="text-[10px] text-ink-faint">
                        Мин
                        <NumericInput
                          min={1}
                          max={600}
                          value={w.durationMin}
                          onCommit={(v) => {
                            if (v !== undefined) {
                              updateWorkout(selectedReport.id, w.id, { durationMin: v });
                            }
                          }}
                          className="mt-0.5 w-full rounded-lg bg-input border border-line px-2 py-1 text-xs text-ink tabular-nums"
                        />
                      </label>
                      <label className="text-[10px] text-ink-faint">
                        Дист. (км)
                        <NumericInput
                          min={0}
                          max={300}
                          decimals={2}
                          allowEmpty
                          value={w.distanceKm}
                          onCommit={(v) =>
                            updateWorkout(selectedReport.id, w.id, { distanceKm: v })
                          }
                          className="mt-0.5 w-full rounded-lg bg-input border border-line px-2 py-1 text-xs text-ink tabular-nums"
                        />
                      </label>
                      <label className="text-[10px] text-ink-faint">
                        Расход (ккал)
                        <NumericInput
                          min={0}
                          max={5000}
                          value={w.caloriesBurned}
                          onCommit={(v) => {
                            if (v !== undefined) {
                              updateWorkout(selectedReport.id, w.id, { caloriesBurned: v });
                            }
                          }}
                          className="mt-0.5 w-full rounded-lg bg-input border border-line px-2 py-1 text-xs text-ink tabular-nums"
                        />
                      </label>
                      <label className="text-[10px] text-ink-faint">
                        Интенсивность
                        <select
                          value={w.intensity}
                          onChange={(e) =>
                            updateWorkout(selectedReport.id, w.id, {
                              intensity: e.target.value as WorkoutIntensity,
                            })
                          }
                          className="mt-0.5 w-full rounded-lg bg-input border border-line px-2 py-1 text-xs text-ink"
                        >
                          <option value="low">Низкая</option>
                          <option value="moderate">Средняя</option>
                          <option value="high">Высокая</option>
                        </select>
                      </label>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Saved AI Chat History for this day */}
            <div className="space-y-2.5 pt-4 border-t border-line">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <MessageSquare className="w-4 h-4 text-accent-text" />
                  <h2 className="text-xs font-semibold uppercase tracking-wider text-ink-muted">
                    История AI-чата за этот день
                  </h2>
                </div>
                <span className="text-[11px] text-ink-faint tabular-nums">
                  {(selectedReport.chatMessages ?? []).length} сообщ.
                </span>
              </div>

              {(!selectedReport.chatMessages || selectedReport.chatMessages.length === 0) ? (
                <p className="text-xs text-ink-faint">За этот день переписки с ИИ не сохранено.</p>
              ) : (
                <div className="rounded-2xl bg-card-inner border border-line p-3 max-h-72 overflow-y-auto space-y-2">
                  {selectedReport.chatMessages.map((msg) => {
                    const isUser = msg.role === 'user';
                    return (
                      <div
                        key={msg.id}
                        className={`flex flex-col ${isUser ? 'items-end' : 'items-start'}`}
                      >
                        <div
                          className={`max-w-[90%] rounded-xl px-3 py-2 text-xs leading-relaxed whitespace-pre-wrap ${
                            isUser
                              ? 'bg-accent text-accent-ink font-medium rounded-br-xs'
                              : 'bg-card-solid border border-line text-ink rounded-bl-xs'
                          }`}
                        >
                          {msg.text}
                        </div>
                        <span className="mt-0.5 px-1 text-[10px] text-ink-faint tabular-nums">
                          {msg.timestamp}
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
