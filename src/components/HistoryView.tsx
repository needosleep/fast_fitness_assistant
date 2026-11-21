import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  BarChart3,
  CalendarPlus,
  CheckCircle2,
  FileEdit,
  FileText,
  MessageSquare,
  Plus,
  Search,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { WORKOUT_CATEGORY_LABELS } from '../domain/foodCatalog';
import type {
  MealSlot,
  ReportStatus,
  WorkoutCategory,
  WorkoutIntensity,
} from '../domain/types';
import { calculateDailyTotals, formatEnergy } from '../engine/calculations';
import { formatDateRu } from '../engine/exportFormatter';
import { validateDailyReport } from '../engine/validation';
import { useAppState } from '../state/AppStateContext';
import { AnalyticsPanel } from './AnalyticsPanel';

const STATUS_META: Record<
  ReportStatus,
  { label: string; className: string }
> = {
  draft_ai: {
    label: 'Черновик ИИ',
    className: 'bg-[#B8F935]/15 text-[#B8F935] border-[#B8F935]/30',
  },
  partial_ai: {
    label: 'Частично ИИ',
    className: 'bg-sky-500/15 text-sky-300 border-sky-500/30',
  },
  verified: {
    label: 'Подтверждён',
    className: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
  },
};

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
    setMobileChatOpen,
    updateUIPrefs,
    sendAssistantMessage,
  } = useAppState();

  const [subTab, setSubTab] = useState<'reports' | 'analytics'>('reports');
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | ReportStatus>('all');
  const [newDate, setNewDate] = useState('');

  const filteredReports = useMemo(() => {
    return reports.filter((r) => {
      if (statusFilter !== 'all' && r.status !== statusFilter) return false;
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
  }, [reports, query, statusFilter]);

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

  const handleDiscussWithAI = () => {
    if (window.innerWidth < 1024) {
      setMobileChatOpen(true);
    } else {
      updateUIPrefs({ assistantOpenDesktop: true });
    }
    sendAssistantMessage('Создай черновик отчёта за день', selectedReport.id);
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-zinc-100">История и отчёты</h1>
          <p className="text-xs text-zinc-400 mt-0.5">
            Редактируйте прошлые дни и сводки ассистента или отслеживайте прогресс за неделю.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-xl bg-[#121519] border border-[#22272F] p-1">
            <button
              type="button"
              onClick={() => setSubTab('reports')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                subTab === 'reports'
                  ? 'bg-[#1D222B] text-[#B8F935]'
                  : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              <FileText className="w-3.5 h-3.5" />
              <span>Отчёты</span>
            </button>
            <button
              type="button"
              onClick={() => setSubTab('analytics')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                subTab === 'analytics'
                  ? 'bg-[#1D222B] text-[#B8F935]'
                  : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              <BarChart3 className="w-3.5 h-3.5" />
              <span>Динамика</span>
            </button>
          </div>

          {subTab === 'reports' && (
            <div className="flex items-center gap-2">
              <input
                type="date"
                value={newDate}
                onChange={(e) => setNewDate(e.target.value)}
                className="rounded-xl bg-[#13161A] border border-[#252A32] px-2.5 py-1.5 text-xs text-zinc-200"
              />
              <button
                type="button"
                onClick={handleCreateDateReport}
                disabled={!newDate}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#1A1F26] border border-[#2A313C] px-3 py-1.5 text-xs font-medium text-zinc-200 hover:border-[#B8F935]/50 disabled:opacity-40 cursor-pointer"
              >
                <CalendarPlus className="w-3.5 h-3.5 text-[#B8F935]" />
                <span>Создать день</span>
              </button>
            </div>
          )}
        </div>
      </div>

      {subTab === 'analytics' ? (
        <AnalyticsPanel />
      ) : (
      /* Master-Detail Grid */
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-start">
        {/* Left: Report List */}
        <aside className="xl:col-span-4 rounded-2xl bg-[#13161A] border border-[#22272F] p-3.5 space-y-3">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Поиск по дате, блюду, отчёту..."
              className="w-full rounded-xl bg-[#0D1013] border border-[#232932] pl-8 pr-3 py-2 text-xs text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:border-[#B8F935]/50"
            />
          </div>

          <div className="flex flex-wrap gap-1.5">
            {(
              [
                ['all', 'Все'],
                ['draft_ai', 'Черновики ИИ'],
                ['partial_ai', 'Частично ИИ'],
                ['verified', 'Подтверждены'],
              ] as const
            ).map(([k, label]) => (
              <button
                key={k}
                type="button"
                onClick={() => setStatusFilter(k)}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-medium border transition-colors cursor-pointer ${
                  statusFilter === k
                    ? 'bg-[#B8F935]/15 text-[#B8F935] border-[#B8F935]/35'
                    : 'bg-[#0E1115] text-zinc-400 border-[#22272F] hover:text-zinc-200'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="space-y-2 max-h-[520px] overflow-y-auto pr-0.5">
            {filteredReports.map((rep) => {
              const t = calculateDailyTotals(rep, targets);
              const isSelected = rep.id === selectedReport.id;
              const badge = STATUS_META[rep.status];
              return (
                <button
                  key={rep.id}
                  type="button"
                  onClick={() => setSelectedReportId(rep.id)}
                  className={`w-full text-left rounded-xl p-3 border transition-colors cursor-pointer ${
                    isSelected
                      ? 'bg-[#192014] border-[#B8F935]/50'
                      : 'bg-[#0E1115] border-[#21262F] hover:border-[#323A46]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-zinc-200 tabular-nums">
                      {formatDateRu(rep.date)}
                    </span>
                    <span
                      className={`text-[10px] px-1.5 py-0.5 rounded border font-medium ${badge.className}`}
                    >
                      {badge.label}
                    </span>
                  </div>
                  <div className="mt-1 text-xs text-zinc-300 truncate font-medium">
                    {rep.title}
                  </div>
                  <div className="mt-1.5 flex items-center justify-between text-[11px] text-zinc-400 tabular-nums">
                    <span>{formatEnergy(t.caloriesIn, units)}</span>
                    <span>
                      {rep.meals.length} приёмов · {rep.workouts.length} трен.
                    </span>
                  </div>
                </button>
              );
            })}
            {filteredReports.length === 0 && (
              <p className="text-xs text-zinc-500 py-4 text-center">
                Ничего не найдено по фильтру.
              </p>
            )}
          </div>
        </aside>

        {/* Right: Editable Report Detail */}
        <div className="xl:col-span-8 rounded-2xl bg-[#13161A] border border-[#22272F] p-5 space-y-5">
          {/* Top bar */}
          <div className="flex flex-wrap items-start justify-between gap-3 pb-4 border-b border-[#1E232B]">
            <div className="flex-1 min-w-[220px] space-y-2">
              <div className="flex items-center gap-2 text-xs text-zinc-400">
                <FileEdit className="w-3.5 h-3.5 text-[#B8F935]" />
                <span>Редактор записи · {formatDateRu(selectedReport.date)}</span>
              </div>
              <input
                value={selectedReport.title}
                onChange={(e) =>
                  updateReport(selectedReport.id, (r) => ({ ...r, title: e.target.value }))
                }
                className="w-full rounded-xl bg-[#0D1013] border border-[#252B34] px-3 py-2 text-sm font-semibold text-zinc-100 focus:outline-none focus:border-[#B8F935]/60"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <select
                value={selectedReport.status}
                onChange={(e) =>
                  updateReport(selectedReport.id, (r) => ({
                    ...r,
                    status: e.target.value as ReportStatus,
                  }))
                }
                className="rounded-xl bg-[#0D1013] border border-[#252B34] px-3 py-2 text-xs text-zinc-200"
              >
                <option value="draft_ai">Черновик ИИ</option>
                <option value="partial_ai">Частично ИИ</option>
                <option value="verified">Подтверждён</option>
              </select>

              <button
                type="button"
                onClick={handleDiscussWithAI}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#B8F935] text-[#0B0D0F] px-3 py-2 text-xs font-semibold hover:bg-[#C8FF57] cursor-pointer"
              >
                <MessageSquare className="w-3.5 h-3.5" />
                <span>Пересобрать в ИИ</span>
              </button>
            </div>
          </div>

          {/* Live deterministic totals strip */}
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
            <div className="rounded-xl bg-[#0E1115] border border-[#21262F] p-2.5">
              <div className="text-[10px] uppercase tracking-wider text-zinc-500">Калории</div>
              <div className="mt-0.5 text-sm font-semibold text-[#B8F935] tabular-nums">
                {formatEnergy(totals.caloriesIn, units)}
              </div>
            </div>
            <div className="rounded-xl bg-[#0E1115] border border-[#21262F] p-2.5">
              <div className="text-[10px] uppercase tracking-wider text-zinc-500">Б / Ж / У</div>
              <div className="mt-0.5 text-sm font-semibold text-zinc-100 tabular-nums">
                {totals.protein} / {totals.fat} / {totals.carbs}
              </div>
            </div>
            <div className="rounded-xl bg-[#0E1115] border border-[#21262F] p-2.5">
              <div className="text-[10px] uppercase tracking-wider text-zinc-500">Расход</div>
              <div className="mt-0.5 text-sm font-semibold text-orange-300 tabular-nums">
                −{formatEnergy(totals.caloriesBurned, units)}
              </div>
            </div>
            <label className="rounded-xl bg-[#0E1115] border border-[#21262F] p-2.5 block">
              <div className="text-[10px] uppercase tracking-wider text-zinc-500">Вода (л)</div>
              <input
                type="number"
                step="0.1"
                min="0"
                max="10"
                value={selectedReport.waterLiters}
                onChange={(e) =>
                  updateReport(selectedReport.id, (r) => ({
                    ...r,
                    waterLiters: Math.max(0, Number(e.target.value) || 0),
                  }))
                }
                className="mt-0.5 w-full bg-transparent text-sm font-semibold text-cyan-300 tabular-nums focus:outline-none"
              />
            </label>
            <label className="rounded-xl bg-[#0E1115] border border-[#21262F] p-2.5 block">
              <div className="text-[10px] uppercase tracking-wider text-zinc-500">Вес (кг)</div>
              <input
                type="number"
                step="0.1"
                min="30"
                max="250"
                value={selectedReport.bodyWeightKg ?? ''}
                placeholder="—"
                onChange={(e) =>
                  updateReport(selectedReport.id, (r) => ({
                    ...r,
                    bodyWeightKg: e.target.value ? Number(e.target.value) : undefined,
                  }))
                }
                className="mt-0.5 w-full bg-transparent text-sm font-semibold text-zinc-100 tabular-nums focus:outline-none"
              />
            </label>
          </div>

          {/* Inline validation notices */}
          {issues.length > 0 ? (
            <div className="rounded-xl bg-amber-500/10 border border-amber-500/30 p-3 space-y-1">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-amber-300">
                <AlertTriangle className="w-3.5 h-3.5" />
                <span>Обратите внимание ({issues.length})</span>
              </div>
              {issues.map((i) => (
                <p key={i.id} className="text-xs text-amber-100/90">
                  • {i.message}
                </p>
              ))}
            </div>
          ) : (
            <div className="flex items-center gap-2 text-xs text-emerald-400">
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>Записи соответствуют вашим настройкам и ограничениям.</span>
            </div>
          )}

          {/* Editable Summary & AI Notes */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-zinc-400">Текст сводки дня</span>
              <textarea
                rows={3}
                value={selectedReport.summary}
                onChange={(e) =>
                  updateReport(selectedReport.id, (r) => ({ ...r, summary: e.target.value }))
                }
                placeholder="Краткий итог дня..."
                className="w-full rounded-xl bg-[#0D1013] border border-[#252B34] p-2.5 text-xs text-zinc-100 leading-relaxed focus:outline-none focus:border-[#B8F935]/60"
              />
            </label>
            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-zinc-400 flex items-center gap-1">
                <Sparkles className="w-3 h-3 text-[#B8F935]" />
                Заметка ассистента (можно править)
              </span>
              <textarea
                rows={3}
                value={selectedReport.aiNotes ?? ''}
                onChange={(e) =>
                  updateReport(selectedReport.id, (r) => ({ ...r, aiNotes: e.target.value }))
                }
                placeholder="Комментарий ИИ-ассистента..."
                className="w-full rounded-xl bg-[#0D1013] border border-[#252B34] p-2.5 text-xs text-zinc-200 leading-relaxed focus:outline-none focus:border-[#B8F935]/60"
              />
            </label>
          </div>

          {/* Editable Meals Table */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-300">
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
                className="inline-flex items-center gap-1 rounded-lg bg-[#1A1F26] border border-[#2A313C] px-2.5 py-1 text-[11px] font-medium text-zinc-200 hover:border-[#B8F935]/50 cursor-pointer"
              >
                <Plus className="w-3 h-3 text-[#B8F935]" />
                <span>Добавить блюдо</span>
              </button>
            </div>

            <div className="space-y-2">
              {selectedReport.meals.map((meal) => (
                <div
                  key={meal.id}
                  className="rounded-xl bg-[#0D1013] border border-[#22272F] p-3 space-y-2"
                >
                  <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                    <select
                      value={meal.slot}
                      onChange={(e) =>
                        updateMeal(selectedReport.id, meal.id, {
                          slot: e.target.value as MealSlot,
                        })
                      }
                      className="sm:col-span-3 rounded-lg bg-[#161A20] border border-[#282F3A] px-2 py-1.5 text-xs text-zinc-100"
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
                      className="sm:col-span-5 rounded-lg bg-[#161A20] border border-[#282F3A] px-2.5 py-1.5 text-xs text-zinc-100"
                      placeholder="Название"
                    />
                    <input
                      value={meal.details}
                      onChange={(e) =>
                        updateMeal(selectedReport.id, meal.id, { details: e.target.value })
                      }
                      className="sm:col-span-3 rounded-lg bg-[#161A20] border border-[#282F3A] px-2.5 py-1.5 text-xs text-zinc-300"
                      placeholder="Состав / граммы"
                    />
                    <button
                      type="button"
                      onClick={() => deleteMeal(selectedReport.id, meal.id)}
                      className="sm:col-span-1 flex items-center justify-center rounded-lg text-zinc-500 hover:text-rose-400 hover:bg-rose-500/10 py-1.5 cursor-pointer"
                      aria-label="Удалить блюдо"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  <div className="grid grid-cols-4 gap-2">
                    {(
                      [
                        ['calories', 'Ккал', meal.calories],
                        ['protein', 'Белки (г)', meal.protein],
                        ['fat', 'Жиры (г)', meal.fat],
                        ['carbs', 'Углев. (г)', meal.carbs],
                      ] as const
                    ).map(([field, label, val]) => (
                      <label key={field} className="text-[10px] text-zinc-500">
                        {label}
                        <input
                          type="number"
                          min="0"
                          value={val}
                          onChange={(e) =>
                            updateMeal(selectedReport.id, meal.id, {
                              [field]: Math.max(0, Number(e.target.value) || 0),
                            })
                          }
                          className="mt-0.5 w-full rounded-lg bg-[#161A20] border border-[#282F3A] px-2 py-1 text-xs text-zinc-100 tabular-nums"
                        />
                      </label>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Editable Workouts Table */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-300">
                Тренировки ({selectedReport.workouts.length})
              </h3>
              <button
                type="button"
                onClick={() =>
                  addWorkout(selectedReport.id, {
                    category: 'walking',
                    title: 'Новая тренировка',
                    durationMin: 30,
                    caloriesBurned: 180,
                    intensity: 'moderate',
                    notes: '',
                    source: 'manual',
                  })
                }
                className="inline-flex items-center gap-1 rounded-lg bg-[#1A1F26] border border-[#2A313C] px-2.5 py-1 text-[11px] font-medium text-zinc-200 hover:border-[#B8F935]/50 cursor-pointer"
              >
                <Plus className="w-3 h-3 text-[#B8F935]" />
                <span>Добавить активность</span>
              </button>
            </div>

            <div className="space-y-2">
              {selectedReport.workouts.map((w) => (
                <div
                  key={w.id}
                  className="rounded-xl bg-[#0D1013] border border-[#22272F] p-3 space-y-2"
                >
                  <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                    <select
                      value={w.category}
                      onChange={(e) =>
                        updateWorkout(selectedReport.id, w.id, {
                          category: e.target.value as WorkoutCategory,
                        })
                      }
                      className="sm:col-span-3 rounded-lg bg-[#161A20] border border-[#282F3A] px-2 py-1.5 text-xs text-zinc-100"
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
                      className="sm:col-span-4 rounded-lg bg-[#161A20] border border-[#282F3A] px-2.5 py-1.5 text-xs text-zinc-100"
                    />
                    <input
                      value={w.notes ?? ''}
                      onChange={(e) =>
                        updateWorkout(selectedReport.id, w.id, { notes: e.target.value })
                      }
                      placeholder="Заметка"
                      className="sm:col-span-4 rounded-lg bg-[#161A20] border border-[#282F3A] px-2.5 py-1.5 text-xs text-zinc-300"
                    />
                    <button
                      type="button"
                      onClick={() => deleteWorkout(selectedReport.id, w.id)}
                      className="sm:col-span-1 flex items-center justify-center rounded-lg text-zinc-500 hover:text-rose-400 hover:bg-rose-500/10 py-1.5 cursor-pointer"
                      aria-label="Удалить тренировку"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    <label className="text-[10px] text-zinc-500">
                      Длительность (мин)
                      <input
                        type="number"
                        min="1"
                        value={w.durationMin}
                        onChange={(e) =>
                          updateWorkout(selectedReport.id, w.id, {
                            durationMin: Math.max(1, Number(e.target.value) || 0),
                          })
                        }
                        className="mt-0.5 w-full rounded-lg bg-[#161A20] border border-[#282F3A] px-2 py-1 text-xs text-zinc-100 tabular-nums"
                      />
                    </label>
                    <label className="text-[10px] text-zinc-500">
                      Дистанция (км)
                      <input
                        type="number"
                        step="0.1"
                        min="0"
                        value={w.distanceKm ?? ''}
                        placeholder="—"
                        onChange={(e) =>
                          updateWorkout(selectedReport.id, w.id, {
                            distanceKm: e.target.value ? Number(e.target.value) : undefined,
                          })
                        }
                        className="mt-0.5 w-full rounded-lg bg-[#161A20] border border-[#282F3A] px-2 py-1 text-xs text-zinc-100 tabular-nums"
                      />
                    </label>
                    <label className="text-[10px] text-zinc-500">
                      Расход (ккал)
                      <input
                        type="number"
                        min="0"
                        value={w.caloriesBurned}
                        onChange={(e) =>
                          updateWorkout(selectedReport.id, w.id, {
                            caloriesBurned: Math.max(0, Number(e.target.value) || 0),
                          })
                        }
                        className="mt-0.5 w-full rounded-lg bg-[#161A20] border border-[#282F3A] px-2 py-1 text-xs text-zinc-100 tabular-nums"
                      />
                    </label>
                    <label className="text-[10px] text-zinc-500">
                      Интенсивность
                      <select
                        value={w.intensity}
                        onChange={(e) =>
                          updateWorkout(selectedReport.id, w.id, {
                            intensity: e.target.value as WorkoutIntensity,
                          })
                        }
                        className="mt-0.5 w-full rounded-lg bg-[#161A20] border border-[#282F3A] px-2 py-1 text-xs text-zinc-100"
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
        </div>
      </div>
      )}
    </div>
  );
};
