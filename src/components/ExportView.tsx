import React, { useMemo, useState } from 'react';
import { Check, Copy, Download, FileCode2, FileText, Printer } from 'lucide-react';
import { MEAL_SLOT_LABELS, WORKOUT_CATEGORY_LABELS } from '../domain/foodCatalog';
import { calculateDailyTotals, formatDistance, formatEnergy } from '../engine/calculations';
import {
  formatDateRu,
  generateMarkdownExport,
  generatePlainTextExport,
} from '../engine/exportFormatter';
import { useAppState } from '../state/AppStateContext';

type ExportFormat = 'markdown' | 'text' | 'pdf';

export const ExportView: React.FC = () => {
  const { reports, selectedReport, profile, targets, units } = useAppState();

  const sortedReports = useMemo(
    () => [...reports].sort((a, b) => b.date.localeCompare(a.date)),
    [reports],
  );

  const [reportId, setReportId] = useState<string>(selectedReport.id);
  const [format, setFormat] = useState<ExportFormat>('markdown');
  const [copied, setCopied] = useState(false);

  const currentReport = useMemo(
    () => sortedReports.find((r) => r.id === reportId) ?? sortedReports[0],
    [sortedReports, reportId],
  );

  const previewText = useMemo(() => {
    if (!currentReport) return '';
    if (format === 'text') {
      return generatePlainTextExport([currentReport], profile, targets, units);
    }
    return generateMarkdownExport([currentReport], profile, targets, units);
  }, [format, currentReport, profile, targets, units]);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(previewText);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // clipboard blocked
    }
  };

  const handleDownload = () => {
    if (!currentReport) return;
    const ext = format === 'text' ? 'txt' : 'md';
    const mime = format === 'text' ? 'text/plain;charset=utf-8' : 'text/markdown;charset=utf-8';
    const blob = new Blob([previewText], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `FastFitnessAssistant_${currentReport.date}.${ext}`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handlePrintPdf = () => {
    setFormat('pdf');
    setTimeout(() => window.print(), 80);
  };

  const totals = currentReport ? calculateDailyTotals(currentReport, targets) : null;

  return (
    <div className="space-y-5">
      <h1 className="no-print text-xl font-semibold text-ink">Экспорт</h1>

      {/* Essential controls only: Day + Format + Action */}
      <section className="no-print ff-card rounded-2xl p-4 sm:p-5">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
          {/* Day selector */}
          <label className="md:col-span-5 block space-y-1.5">
            <span className="text-xs font-medium text-ink-muted">День</span>
            <select
              value={currentReport?.id ?? ''}
              onChange={(e) => setReportId(e.target.value)}
              className="w-full h-10 rounded-xl bg-input border border-line px-3 text-xs font-medium text-ink focus:outline-none focus:border-accent-border"
            >
              {sortedReports.map((r) => (
                <option key={r.id} value={r.id}>
                  {formatDateRu(r.date)}
                  {r.title ? ` — ${r.title}` : ''}
                </option>
              ))}
            </select>
          </label>

          {/* Format selector */}
          <div className="md:col-span-4 space-y-1.5">
            <span className="text-xs font-medium text-ink-muted block">Формат</span>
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
                  className={`inline-flex items-center justify-center gap-1 sm:gap-1.5 h-10 px-1.5 sm:px-2 rounded-xl border text-[11px] sm:text-xs font-medium min-w-0 transition-colors cursor-pointer ${
                    format === k
                      ? 'bg-accent-soft border-accent-border text-accent-text'
                      : 'bg-card-inner border-line text-ink-secondary hover:border-line-strong'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">{label}</span>
                </button>
              ))}
            </div>
          </div>

          {/* Action buttons */}
          <div className="md:col-span-3 flex items-center gap-2">
            {format === 'pdf' ? (
              <button
                type="button"
                onClick={handlePrintPdf}
                className="w-full h-10 inline-flex items-center justify-center gap-1.5 rounded-xl bg-accent text-accent-ink text-xs font-semibold hover:bg-accent-hover cursor-pointer"
              >
                <Printer className="w-4 h-4" />
                <span>Сохранить PDF</span>
              </button>
            ) : (
              <>
                <button
                  type="button"
                  onClick={handleDownload}
                  className="flex-1 h-10 inline-flex items-center justify-center gap-1.5 rounded-xl bg-accent text-accent-ink text-xs font-semibold hover:bg-accent-hover cursor-pointer"
                >
                  <Download className="w-4 h-4" />
                  <span>Скачать</span>
                </button>
                <button
                  type="button"
                  onClick={handleCopy}
                  className="w-10 h-10 flex items-center justify-center rounded-xl bg-card-inner border border-line text-ink-secondary hover:border-line-strong cursor-pointer shrink-0"
                  title="Копировать"
                  aria-label="Копировать"
                >
                  {copied ? (
                    <Check className="w-4 h-4 text-accent-text" />
                  ) : (
                    <Copy className="w-4 h-4" />
                  )}
                </button>
              </>
            )}
          </div>
        </div>
      </section>

      {/* Live Preview */}
      {format !== 'pdf' ? (
        <section className="no-print ff-card rounded-2xl overflow-hidden">
          <div className="px-4 py-2.5 border-b border-line bg-card-inner text-xs font-medium text-ink-muted">
            Предпросмотр ({format === 'markdown' ? 'Markdown' : 'Текст'})
          </div>
          <pre className="p-4 text-xs text-ink font-mono whitespace-pre-wrap leading-relaxed max-h-[540px] overflow-y-auto">
            {previewText}
          </pre>
        </section>
      ) : (
        currentReport &&
        totals && (
          <section className="print-report rounded-2xl bg-white text-zinc-900 p-6 sm:p-8 border border-zinc-200 space-y-5">
            <div className="flex items-start justify-between border-b border-zinc-300 pb-4">
              <div>
                <div className="text-xs font-bold uppercase tracking-widest text-zinc-500">
                  FastFitnessAssistant
                </div>
                <h2 className="text-xl font-bold text-zinc-900 mt-1">
                  {formatDateRu(currentReport.date)}
                </h2>
              </div>
              <div className="text-right text-xs text-zinc-600">
                <div className="font-semibold text-zinc-900">{profile.name}</div>
                <div>Цель: {profile.goalLabel}</div>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs bg-zinc-100 rounded-xl p-3.5 tabular-nums">
              <div>
                <div className="text-zinc-500">Калории</div>
                <div className="font-semibold">
                  {formatEnergy(totals.caloriesIn, units)} / {formatEnergy(targets.calories, units)}
                </div>
              </div>
              <div>
                <div className="text-zinc-500">Б / Ж / У</div>
                <div className="font-semibold">
                  {totals.protein} / {totals.fat} / {totals.carbs} г
                </div>
              </div>
              <div>
                <div className="text-zinc-500">Вода</div>
                <div className="font-semibold">
                  {totals.waterLiters} / {targets.waterLiters} л
                </div>
              </div>
              <div>
                <div className="text-zinc-500">Активность</div>
                <div className="font-semibold">
                  {totals.workoutMinutes} мин (−{formatEnergy(totals.caloriesBurned, units)})
                </div>
              </div>
            </div>

            {currentReport.meals.length > 0 && (
              <div className="space-y-1.5">
                <div className="text-xs font-bold uppercase tracking-wider text-zinc-500">
                  Питание
                </div>
                <ul className="text-xs space-y-1">
                  {currentReport.meals.map((m) => (
                    <li key={m.id} className="flex justify-between gap-2">
                      <span>
                        <strong>{MEAL_SLOT_LABELS[m.slot] ?? m.slot}:</strong> {m.title}
                        {m.details ? ` (${m.details})` : ''}
                      </span>
                      <span className="tabular-nums font-medium shrink-0">
                        {formatEnergy(m.calories, units)}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {currentReport.workouts.length > 0 && (
              <div className="space-y-1.5">
                <div className="text-xs font-bold uppercase tracking-wider text-zinc-500">
                  Активность
                </div>
                <ul className="text-xs space-y-1">
                  {currentReport.workouts.map((w) => (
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

            {currentReport.summary.trim() && (
              <p className="text-xs text-zinc-600 pt-2 border-t border-zinc-200">
                {currentReport.summary}
              </p>
            )}
          </section>
        )
      )}
    </div>
  );
};
