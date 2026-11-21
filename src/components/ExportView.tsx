import React, { useMemo, useState } from 'react';
import { Check, Copy, Download, FileCode2, FileText, Printer } from 'lucide-react';
import { MEAL_SLOT_LABELS, WORKOUT_CATEGORY_LABELS } from '../domain/foodCatalog';
import { calculateDailyTotals, formatDistance, formatEnergy } from '../engine/calculations';
import {
  type ExportOptions,
  formatDateRu,
  generateMarkdownExport,
  generatePlainTextExport,
} from '../engine/exportFormatter';
import { useAppState } from '../state/AppStateContext';

type ExportScope = 'single' | 'last7' | 'all';
type ExportFormat = 'markdown' | 'text' | 'pdf';

export const ExportView: React.FC = () => {
  const { reports, selectedReport, profile, targets, units } = useAppState();

  const [scope, setScope] = useState<ExportScope>('single');
  const [singleReportId, setSingleReportId] = useState<string>(selectedReport.id);
  const [format, setFormat] = useState<ExportFormat>('markdown');
  const [copied, setCopied] = useState(false);

  const [options, setOptions] = useState<ExportOptions>({
    includeProfileHeader: true,
    includeMacros: true,
    includeMeals: true,
    includeWorkouts: true,
    includeNotes: true,
  });

  const includedReports = useMemo(() => {
    const sorted = [...reports].sort((a, b) => b.date.localeCompare(a.date));
    if (scope === 'single') {
      const target = sorted.find((r) => r.id === singleReportId) ?? sorted[0];
      return target ? [target] : [];
    }
    if (scope === 'last7') {
      return sorted.slice(0, 7);
    }
    return sorted;
  }, [reports, scope, singleReportId]);

  const previewText = useMemo(() => {
    if (format === 'text') {
      return generatePlainTextExport(includedReports, profile, targets, units, options);
    }
    return generateMarkdownExport(includedReports, profile, targets, units, options);
  }, [format, includedReports, profile, targets, units, options]);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(previewText);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // clipboard blocked fallback
    }
  };

  const handleDownload = () => {
    const ext = format === 'text' ? 'txt' : 'md';
    const mime = format === 'text' ? 'text/plain;charset=utf-8' : 'text/markdown;charset=utf-8';
    const blob = new Blob([previewText], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    const suffix =
      scope === 'single' && includedReports[0]
        ? includedReports[0].date
        : `period_${includedReports.length}d`;
    a.href = url;
    a.download = `FastFitness_Report_${suffix}.${ext}`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handlePrintPdf = () => {
    setFormat('pdf');
    setTimeout(() => window.print(), 80);
  };

  return (
    <div className="space-y-5">
      <div className="no-print">
        <h1 className="text-xl font-semibold text-zinc-100">Экспорт отчётов</h1>
        <p className="text-xs text-zinc-400 mt-0.5">
          Выберите период, настройте состав сводки и выгрузите готовый файл в Markdown, текст или PDF для печати.
        </p>
      </div>

      {/* Controls */}
      <section className="no-print rounded-2xl bg-[#13161A] border border-[#22272F] p-5 space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {/* Period */}
          <div className="space-y-2">
            <span className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
              1. Период или отчёт
            </span>
            <div className="flex flex-col gap-1.5">
              {(
                [
                  ['single', 'Один выбранный день'],
                  ['last7', 'Последние 7 записей'],
                  ['all', `Весь журнал (${reports.length})`],
                ] as const
              ).map(([k, label]) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => setScope(k)}
                  className={`text-left px-3 py-2 rounded-xl border text-xs font-medium transition-colors cursor-pointer ${
                    scope === k
                      ? 'bg-[#B8F935]/15 border-[#B8F935]/45 text-[#B8F935]'
                      : 'bg-[#0D1013] border-[#22272F] text-zinc-300 hover:border-[#323A46]'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
            {scope === 'single' && (
              <select
                value={singleReportId}
                onChange={(e) => setSingleReportId(e.target.value)}
                className="w-full rounded-xl bg-[#0D1013] border border-[#252B34] px-3 py-2 text-xs text-zinc-100"
              >
                {reports.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.date} — {r.title}
                  </option>
                ))}
              </select>
            )}
          </div>

          {/* Sections */}
          <div className="space-y-2">
            <span className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
              2. Состав документа
            </span>
            <div className="space-y-2 rounded-xl bg-[#0D1013] border border-[#22272F] p-3">
              {(
                [
                  ['includeProfileHeader', 'Профиль, цель и ограничения'],
                  ['includeMacros', 'Сводка КБЖУ, вода и баланс'],
                  ['includeMeals', 'Детализация приёмов пищи'],
                  ['includeWorkouts', 'Тренировки и активность'],
                  ['includeNotes', 'Комментарии и заметки ИИ'],
                ] as const
              ).map(([key, label]) => (
                <label
                  key={key}
                  className="flex items-center gap-2.5 text-xs text-zinc-200 cursor-pointer"
                >
                  <input
                    type="checkbox"
                    checked={options[key]}
                    onChange={(e) =>
                      setOptions((prev) => ({ ...prev, [key]: e.target.checked }))
                    }
                    className="accent-[#B8F935] rounded w-3.5 h-3.5"
                  />
                  <span>{label}</span>
                </label>
              ))}
            </div>
          </div>

          {/* Format & Actions */}
          <div className="space-y-2">
            <span className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
              3. Формат и выгрузка
            </span>
            <div className="grid grid-cols-3 gap-1.5">
              {(
                [
                  ['markdown', 'Markdown', FileCode2],
                  ['text', 'Текст', FileText],
                  ['pdf', 'PDF', Printer],
                ] as const
              ).map(([k, label, Icon]) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => setFormat(k)}
                  className={`flex flex-col items-center gap-1 rounded-xl border py-2.5 text-xs font-medium transition-colors cursor-pointer ${
                    format === k
                      ? 'bg-[#B8F935]/15 border-[#B8F935]/45 text-[#B8F935]'
                      : 'bg-[#0D1013] border-[#22272F] text-zinc-300 hover:border-[#323A46]'
                  }`}
                >
                  <Icon className="w-4 h-4" />
                  <span>{label}</span>
                </button>
              ))}
            </div>

            <div className="pt-2 flex flex-col gap-2">
              {format === 'pdf' ? (
                <button
                  type="button"
                  onClick={handlePrintPdf}
                  className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[#B8F935] text-[#0B0D0F] py-2.5 text-xs font-semibold hover:bg-[#C8FF57] cursor-pointer"
                >
                  <Printer className="w-4 h-4" />
                  <span>Печать / Сохранить в PDF</span>
                </button>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={handleDownload}
                    className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[#B8F935] text-[#0B0D0F] py-2.5 text-xs font-semibold hover:bg-[#C8FF57] cursor-pointer"
                  >
                    <Download className="w-4 h-4" />
                    <span>Скачать .{format === 'text' ? 'txt' : 'md'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleCopy}
                    className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[#1A1F26] border border-[#2A313C] text-zinc-200 py-2 text-xs font-medium hover:border-zinc-500 cursor-pointer"
                  >
                    {copied ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-[#B8F935]" />
                        <span>Скопировано</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" />
                        <span>Копировать в буфер</span>
                      </>
                    )}
                  </button>
                </>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* Live Preview */}
      {format !== 'pdf' ? (
        <section className="no-print rounded-2xl bg-[#13161A] border border-[#22272F] overflow-hidden">
          <div className="flex items-center justify-between px-4 py-2.5 border-b border-[#22272F] bg-[#0E1115]">
            <span className="text-xs font-medium text-zinc-300">
              Предпросмотр ({format === 'markdown' ? 'Markdown' : 'Обычный текст'})
            </span>
            <span className="text-[11px] text-zinc-500 tabular-nums">
              Записей: {includedReports.length}
            </span>
          </div>
          <pre className="p-4 text-xs text-zinc-200 font-mono whitespace-pre-wrap leading-relaxed max-h-[540px] overflow-y-auto">
            {previewText}
          </pre>
        </section>
      ) : (
        /* Print-ready executive sheet */
        <section className="print-report rounded-2xl bg-zinc-50 text-zinc-900 p-6 sm:p-8 border border-zinc-200 space-y-6">
          <div className="flex items-start justify-between border-b border-zinc-300 pb-4">
            <div>
              <div className="text-xs font-bold uppercase tracking-widest text-zinc-500">
                FastFitnessAssistent · Отчёт
              </div>
              <h2 className="text-xl font-bold text-zinc-900 mt-1">
                Сводка питания и физической активности
              </h2>
            </div>
            <div className="text-right text-xs text-zinc-600">
              <div>{profile.name}</div>
              <div>Цель: {profile.goalLabel}</div>
            </div>
          </div>

          {options.includeProfileHeader && (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs bg-zinc-100 rounded-xl p-3.5">
              <div>
                <div className="text-zinc-500">Дневная норма</div>
                <div className="font-semibold">{formatEnergy(targets.calories, units)}</div>
              </div>
              <div>
                <div className="text-zinc-500">Б / Ж / У</div>
                <div className="font-semibold">
                  {targets.protein} / {targets.fat} / {targets.carbs} г
                </div>
              </div>
              <div>
                <div className="text-zinc-500">Вода</div>
                <div className="font-semibold">{targets.waterLiters} л</div>
              </div>
              <div>
                <div className="text-zinc-500">Ограничения</div>
                <div className="font-semibold">
                  {[...profile.restrictions.dietary, ...profile.restrictions.physical].join(', ') ||
                    'Нет'}
                </div>
              </div>
            </div>
          )}

          {includedReports.map((rep) => {
            const t = calculateDailyTotals(rep, targets);
            return (
              <div key={rep.id} className="space-y-3 border-t border-zinc-200 pt-4">
                <div className="flex items-baseline justify-between">
                  <h3 className="text-base font-bold text-zinc-900">
                    {formatDateRu(rep.date)} — {rep.title}
                  </h3>
                  <span className="text-xs font-semibold text-zinc-700 tabular-nums">
                    {formatEnergy(t.caloriesIn, units)} / {formatEnergy(targets.calories, units)}
                  </span>
                </div>

                {options.includeMacros && (
                  <div className="text-xs text-zinc-700 tabular-nums">
                    Белки: <strong>{t.protein} г</strong> · Жиры: <strong>{t.fat} г</strong> ·
                    Углеводы: <strong>{t.carbs} г</strong> · Вода: <strong>{t.waterLiters} л</strong>{' '}
                    · Тренировки: <strong>{t.workoutMinutes} мин</strong> (−
                    {formatEnergy(t.caloriesBurned, units)})
                  </div>
                )}

                {options.includeMeals && rep.meals.length > 0 && (
                  <div className="space-y-1">
                    <div className="text-xs font-bold uppercase tracking-wider text-zinc-500">
                      Питание
                    </div>
                    <ul className="text-xs space-y-1">
                      {rep.meals.map((m) => (
                        <li key={m.id} className="flex justify-between gap-2">
                          <span>
                            <strong>{MEAL_SLOT_LABELS[m.slot] ?? m.slot}:</strong> {m.title} (
                            {m.details})
                          </span>
                          <span className="tabular-nums font-medium shrink-0">
                            {formatEnergy(m.calories, units)}
                          </span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {options.includeWorkouts && rep.workouts.length > 0 && (
                  <div className="space-y-1">
                    <div className="text-xs font-bold uppercase tracking-wider text-zinc-500">
                      Активность
                    </div>
                    <ul className="text-xs space-y-1">
                      {rep.workouts.map((w) => (
                        <li key={w.id} className="flex justify-between gap-2">
                          <span>
                            <strong>{w.title}</strong> ({WORKOUT_CATEGORY_LABELS[w.category]}):{' '}
                            {w.durationMin} мин
                            {w.distanceKm ? `, ${formatDistance(w.distanceKm, units)}` : ''}
                          </span>
                          <span className="tabular-nums font-medium shrink-0">
                            −{formatEnergy(w.caloriesBurned, units)}
                          </span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {options.includeNotes && rep.summary && (
                  <p className="text-xs text-zinc-600 italic">{rep.summary}</p>
                )}
              </div>
            );
          })}
        </section>
      )}
    </div>
  );
};
