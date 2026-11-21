import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowUp,
  Check,
  CheckCircle2,
  FileText,
  Loader2,
  Maximize2,
  Minimize2,
  PanelRightClose,
  ShieldCheck,
  Sparkles,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import type { MealEntry, PendingParsedProposal, WorkoutEntry } from '../domain/types';
import { formatEnergy, rescaleMealByGrams } from '../engine/calculations';
import { useAppState } from '../state/AppStateContext';

interface AssistantPanelProps {
  mode: 'desktop' | 'mobile';
  onCloseMobile?: () => void;
  mobileFullscreen?: boolean;
  onToggleMobileFullscreen?: () => void;
}

const QUICK_PROMPTS = [
  'Завтрак: 200 г овсянки с бананом',
  'Обед: куриная грудка 180 г, рис 160 г и салат',
  'Пробежал 3 км и выпил 0.5 л воды',
  'Собери сводку за день',
  'Что съесть, чтобы добрать норму?',
];

const SCALE_STEPS = [0.9, 1, 1.1, 1.2];

interface ProposalCardProps {
  messageId: string;
  proposal: PendingParsedProposal;
}

const ProposalConfirmationCard: React.FC<ProposalCardProps> = ({ messageId, proposal }) => {
  const { confirmProposal, cancelProposal, units } = useAppState();
  const [meals, setMeals] = useState<MealEntry[]>(proposal.meals);
  const [selectedMealIds, setSelectedMealIds] = useState<Set<string>>(
    () => new Set(proposal.meals.map((m) => m.id)),
  );
  const [workouts, setWorkouts] = useState<WorkoutEntry[]>(proposal.workouts);
  const [selectedWorkoutIds, setSelectedWorkoutIds] = useState<Set<string>>(
    () => new Set(proposal.workouts.map((w) => w.id)),
  );
  const [waterLiters, setWaterLiters] = useState<number>(proposal.waterLiters);

  if (proposal.status !== 'pending') {
    return (
      <div className="mt-2 text-[11px] text-zinc-400">
        {proposal.status === 'confirmed'
          ? '✓ Добавлено в дневник.'
          : '× Отменено.'}
      </div>
    );
  }

  const activeMeals = meals.filter((m) => selectedMealIds.has(m.id));
  const activeWorkouts = workouts.filter((w) => selectedWorkoutIds.has(w.id));
  const totalKcal = activeMeals.reduce((s, m) => s + m.calories, 0);
  const totalBurned = activeWorkouts.reduce((s, w) => s + w.caloriesBurned, 0);

  return (
    <div className="mt-2.5 rounded-xl bg-[#101317] border border-[#B8F935]/35 p-3 space-y-2.5">
      <div className="text-[11px] font-semibold text-[#B8F935]">
        Проверьте перед записью
      </div>

      {meals.length > 0 && (
        <div className="space-y-1.5">
          {meals.map((meal) => {
            const checked = selectedMealIds.has(meal.id);
            return (
              <div
                key={meal.id}
                className={`rounded-lg border px-2.5 py-2 text-xs space-y-1.5 ${
                  checked
                    ? 'bg-[#161B21] border-[#2A313D]'
                    : 'bg-[#12151A] border-[#1F242C] opacity-50'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <label className="flex items-center gap-2 min-w-0 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => {
                        setSelectedMealIds((prev) => {
                          const next = new Set(prev);
                          if (next.has(meal.id)) next.delete(meal.id);
                          else next.add(meal.id);
                          return next;
                        });
                      }}
                      className="accent-[#B8F935]"
                    />
                    <span className="font-medium text-zinc-100 truncate">{meal.title}</span>
                  </label>
                  <span className="text-[#B8F935] font-semibold tabular-nums shrink-0">
                    {formatEnergy(meal.calories, units)}
                  </span>
                </div>

                <div className="flex items-center justify-between gap-2 text-[11px] text-zinc-400">
                  <div className="flex items-center gap-1.5">
                    <span>Вес:</span>
                    <input
                      type="number"
                      min="10"
                      max="3000"
                      value={meal.grams ?? 100}
                      onChange={(e) => {
                        const val = Math.max(10, Number(e.target.value) || 10);
                        setMeals((prev) =>
                          prev.map((m) => (m.id === meal.id ? rescaleMealByGrams(m, val) : m)),
                        );
                      }}
                      className="w-16 rounded bg-[#0D1013] border border-[#2B323E] px-1.5 py-0.5 text-zinc-100 tabular-nums"
                    />
                    <span>г</span>
                  </div>
                  <span className="tabular-nums">
                    Б {meal.protein} · Ж {meal.fat} · У {meal.carbs}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {workouts.length > 0 && (
        <div className="space-y-1.5">
          {workouts.map((w) => {
            const checked = selectedWorkoutIds.has(w.id);
            return (
              <div
                key={w.id}
                className={`rounded-lg border px-2.5 py-2 text-xs space-y-1.5 ${
                  checked
                    ? 'bg-[#161B21] border-[#2A313D]'
                    : 'bg-[#12151A] border-[#1F242C] opacity-50'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <label className="flex items-center gap-2 min-w-0 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => {
                        setSelectedWorkoutIds((prev) => {
                          const next = new Set(prev);
                          if (next.has(w.id)) next.delete(w.id);
                          else next.add(w.id);
                          return next;
                        });
                      }}
                      className="accent-[#B8F935]"
                    />
                    <span className="font-medium text-zinc-100 truncate">{w.title}</span>
                  </label>
                  <span className="text-orange-300 font-semibold tabular-nums shrink-0">
                    −{formatEnergy(w.caloriesBurned, units)}
                  </span>
                </div>

                <div className="flex items-center gap-2 text-[11px] text-zinc-400">
                  <span>Минут:</span>
                  <input
                    type="number"
                    min="5"
                    max="480"
                    value={w.durationMin}
                    onChange={(e) => {
                      const nextMin = Math.max(5, Number(e.target.value) || 5);
                      setWorkouts((prev) =>
                        prev.map((item) =>
                          item.id === w.id
                            ? {
                                ...item,
                                durationMin: nextMin,
                                caloriesBurned: Math.round(
                                  (item.caloriesBurned / Math.max(1, item.durationMin)) * nextMin,
                                ),
                              }
                            : item,
                        ),
                      );
                    }}
                    className="w-16 rounded bg-[#0D1013] border border-[#2B323E] px-1.5 py-0.5 text-zinc-100 tabular-nums"
                  />
                  {w.distanceKm ? <span className="tabular-nums">· {w.distanceKm} км</span> : null}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {waterLiters > 0 && (
        <div className="flex items-center justify-between rounded-lg bg-[#161B21] border border-cyan-500/30 px-2.5 py-1.5 text-xs">
          <span className="text-cyan-300">Вода</span>
          <div className="flex items-center gap-1.5">
            <input
              type="number"
              step="0.1"
              min="0"
              max="5"
              value={waterLiters}
              onChange={(e) => setWaterLiters(Math.max(0, Number(e.target.value) || 0))}
              className="w-16 rounded bg-[#0D1013] border border-[#2B323E] px-1.5 py-0.5 text-cyan-200 tabular-nums"
            />
            <span className="text-zinc-400">л</span>
          </div>
        </div>
      )}

      <div className="flex items-center justify-between gap-2 pt-1 border-t border-[#222832] text-[11px] text-zinc-400 tabular-nums">
        <span>
          Итого: +{formatEnergy(totalKcal, units)}
          {totalBurned > 0 ? ` · −${formatEnergy(totalBurned, units)}` : ''}
        </span>
      </div>

      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={() => confirmProposal(messageId, activeMeals, activeWorkouts, waterLiters)}
          disabled={activeMeals.length === 0 && activeWorkouts.length === 0 && waterLiters === 0}
          className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#B8F935] text-[#0B0D0F] py-1.5 text-xs font-semibold hover:bg-[#C8FF57] disabled:opacity-35 cursor-pointer"
        >
          <Check className="w-3.5 h-3.5" />
          <span>Записать</span>
        </button>
        <button
          type="button"
          onClick={() => cancelProposal(messageId)}
          className="px-2.5 py-1.5 rounded-lg bg-[#1A1F27] border border-[#2A313D] text-xs text-zinc-300 hover:text-rose-300 cursor-pointer"
        >
          Отмена
        </button>
      </div>
    </div>
  );
};

export const AssistantPanel: React.FC<AssistantPanelProps> = ({
  mode,
  onCloseMobile,
  mobileFullscreen = false,
  onToggleMobileFullscreen,
}) => {
  const {
    activeTab,
    todayReport,
    selectedReport,
    messages,
    isParsing,
    sendAssistantMessage,
    openReportInHistory,
    uiPrefs,
    updateUIPrefs,
    aiQuota,
  } = useAppState();

  const [input, setInput] = useState('');
  const listRef = useRef<HTMLDivElement | null>(null);

  const targetReport = activeTab === 'history' ? selectedReport : todayReport;

  useEffect(() => {
    if (listRef.current) {
      listRef.current.scrollTop = listRef.current.scrollHeight;
    }
  }, [messages.length, isParsing]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!input.trim() || isParsing) return;
    const text = input;
    setInput('');
    await sendAssistantMessage(text, targetReport.id);
  };

  const stepScale = (dir: -1 | 1) => {
    const idx = SCALE_STEPS.findIndex((s) => Math.abs(s - uiPrefs.scale) < 0.01);
    const currentIdx = idx === -1 ? 1 : idx;
    const nextIdx = Math.max(0, Math.min(SCALE_STEPS.length - 1, currentIdx + dir));
    updateUIPrefs({ scale: SCALE_STEPS[nextIdx] });
  };

  return (
    <div className="flex flex-col h-full bg-[#111418] text-zinc-100">
      {/* Header */}
      <div className="flex items-center justify-between gap-2 px-4 py-3 border-b border-[#22272F] shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="flex items-center justify-center w-8 h-8 rounded-xl bg-[#B8F935] text-[#0B0D0F] shrink-0">
            <Sparkles className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="text-xs font-semibold uppercase tracking-wider text-zinc-100 truncate">
                AI Ассистент
              </span>
              <span className="inline-block w-1.5 h-1.5 rounded-full bg-[#B8F935]" />
            </div>
            <p className="text-[11px] text-zinc-400 truncate">
              {activeTab === 'history' ? `Запись: ${targetReport.date}` : 'Питание, КБЖУ и тренировки'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          {/* Scale controls */}
          <div
            className="flex items-center rounded-lg bg-[#181C22] border border-[#262C36] p-0.5"
            title="Масштаб интерфейса и текста"
          >
            <button
              type="button"
              onClick={() => stepScale(-1)}
              disabled={uiPrefs.scale <= SCALE_STEPS[0]}
              className="p-1 text-zinc-400 hover:text-zinc-100 disabled:opacity-35 cursor-pointer"
              aria-label="Уменьшить масштаб"
            >
              <ZoomOut className="w-3.5 h-3.5" />
            </button>
            <span className="px-1 text-[11px] font-medium text-zinc-300 tabular-nums">
              {Math.round(uiPrefs.scale * 100)}%
            </span>
            <button
              type="button"
              onClick={() => stepScale(1)}
              disabled={uiPrefs.scale >= SCALE_STEPS[SCALE_STEPS.length - 1]}
              className="p-1 text-zinc-400 hover:text-zinc-100 disabled:opacity-35 cursor-pointer"
              aria-label="Увеличить масштаб"
            >
              <ZoomIn className="w-3.5 h-3.5" />
            </button>
          </div>

          {mode === 'desktop' ? (
            <button
              type="button"
              onClick={() => updateUIPrefs({ assistantOpenDesktop: false })}
              className="p-1.5 rounded-lg text-zinc-400 hover:text-zinc-100 hover:bg-[#1C2129] transition-colors cursor-pointer"
              title="Свернуть панель чата"
              aria-label="Свернуть панель чата"
            >
              <PanelRightClose className="w-4 h-4" />
            </button>
          ) : (
            <>
              {onToggleMobileFullscreen && (
                <button
                  type="button"
                  onClick={onToggleMobileFullscreen}
                  className="p-1.5 rounded-lg text-zinc-400 hover:text-zinc-100 hover:bg-[#1C2129] cursor-pointer"
                  aria-label="Переключить полноэкранный режим"
                >
                  {mobileFullscreen ? (
                    <Minimize2 className="w-4 h-4" />
                  ) : (
                    <Maximize2 className="w-4 h-4" />
                  )}
                </button>
              )}
              {onCloseMobile && (
                <button
                  type="button"
                  onClick={onCloseMobile}
                  className="p-1.5 rounded-lg text-zinc-400 hover:text-zinc-100 hover:bg-[#1C2129] cursor-pointer"
                  aria-label="Закрыть чат"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </>
          )}
        </div>
      </div>

      {/* Status strip: confirmation toggle + server-enforced AI quota (when LLM enabled) */}
      <div className="flex items-center justify-between gap-2 px-4 py-2 text-[11px] bg-[#0E1114] border-b border-[#1E232B] text-zinc-400 shrink-0">
        <label className="inline-flex items-center gap-1.5 cursor-pointer select-none">
          <input
            type="checkbox"
            checked={uiPrefs.confirmAiBeforeSave}
            onChange={(e) => updateUIPrefs({ confirmAiBeforeSave: e.target.checked })}
            className="accent-[#B8F935] w-3.5 h-3.5"
          />
          <ShieldCheck className="w-3.5 h-3.5 text-[#B8F935]" />
          <span className="text-zinc-300">Подтверждать запись</span>
        </label>

        {aiQuota?.llmEnabled ? (
          <span className="tabular-nums shrink-0 text-zinc-400">
            Умный ИИ: {aiQuota.remaining}/{aiQuota.limit}
          </span>
        ) : (
          <span className="shrink-0 text-zinc-500">Бесплатный режим</span>
        )}
      </div>

      {/* Messages */}
      <div ref={listRef} className="flex-1 overflow-y-auto px-4 py-4 space-y-3.5">
        {messages.map((msg) => {
          const isUser = msg.role === 'user';
          return (
            <div
              key={msg.id}
              className={`flex flex-col ${isUser ? 'items-end' : 'items-start'}`}
            >
              <div
                className={`max-w-[94%] rounded-2xl px-3.5 py-2.5 text-sm leading-relaxed ${
                  isUser
                    ? 'bg-[#B8F935] text-[#0B0D0F] font-medium rounded-br-sm'
                    : 'bg-[#181C22] border border-[#252B34] text-zinc-100 rounded-bl-sm'
                }`}
              >
                {!isUser && (
                  <div className="flex items-center gap-1.5 mb-1 text-[11px] text-[#B8F935] font-medium">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>Ассистент</span>
                  </div>
                )}

                <p className="whitespace-pre-wrap">{msg.text}</p>

                {msg.pendingProposal && (
                  <ProposalConfirmationCard
                    messageId={msg.id}
                    proposal={msg.pendingProposal}
                  />
                )}

                {msg.parsedSummary && (
                  <div className="mt-2.5 flex flex-wrap gap-1.5 text-[11px]">
                    {msg.parsedSummary.mealsAdded > 0 && (
                      <span className="rounded-md bg-[#111418] border border-[#2A303B] px-2 py-0.5 text-zinc-300 tabular-nums">
                        Блюд: +{msg.parsedSummary.mealsAdded}
                      </span>
                    )}
                    {msg.parsedSummary.workoutsAdded > 0 && (
                      <span className="rounded-md bg-[#111418] border border-[#2A303B] px-2 py-0.5 text-zinc-300 tabular-nums">
                        Тренировок: +{msg.parsedSummary.workoutsAdded}
                      </span>
                    )}
                    {msg.parsedSummary.waterAddedLiters && (
                      <span className="rounded-md bg-[#111418] border border-cyan-500/30 px-2 py-0.5 text-cyan-300 tabular-nums">
                        Вода: +{msg.parsedSummary.waterAddedLiters} л
                      </span>
                    )}
                  </div>
                )}

                {msg.warnings && msg.warnings.length > 0 && (
                  <div className="mt-2.5 space-y-1.5">
                    {msg.warnings.map((w) => (
                      <div
                        key={w.id}
                        className="flex items-start gap-2 rounded-xl bg-amber-500/10 border border-amber-500/30 px-2.5 py-2 text-xs text-amber-200"
                      >
                        <AlertTriangle className="w-3.5 h-3.5 text-amber-400 shrink-0 mt-0.5" />
                        <span>{w.message}</span>
                      </div>
                    ))}
                  </div>
                )}

                {msg.reportLinkId && (
                  <button
                    type="button"
                    onClick={() => {
                      openReportInHistory(msg.reportLinkId!);
                      if (mode === 'mobile' && onCloseMobile) onCloseMobile();
                    }}
                    className="mt-2.5 w-full flex items-center justify-between gap-2 rounded-xl bg-[#1A2411] border border-[#B8F935]/30 px-3 py-2 text-left hover:border-[#B8F935]/70 transition-colors cursor-pointer"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className="flex items-center justify-center w-7 h-7 rounded-lg bg-[#B8F935]/15 text-[#B8F935] shrink-0">
                        <FileText className="w-3.5 h-3.5" />
                      </div>
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-[#B8F935] truncate">
                          {msg.reportFileLabel ?? 'ОТЧЁТ ДНЯ'}
                        </div>
                        <div className="text-[11px] text-zinc-400 truncate">
                          Открыть и отредактировать отчёт
                        </div>
                      </div>
                    </div>
                  </button>
                )}
              </div>

              <span className="mt-1 px-1 text-[10px] text-zinc-500 tabular-nums">
                {msg.timestamp}
              </span>
            </div>
          );
        })}

        {isParsing && (
          <div className="flex items-center gap-2 text-xs text-zinc-400 px-2">
            <Loader2 className="w-3.5 h-3.5 animate-spin text-[#B8F935]" />
            <span>Обрабатываю сообщение...</span>
          </div>
        )}
      </div>

      {/* Quick prompts */}
      <div className="px-4 pb-2 flex gap-1.5 overflow-x-auto no-scrollbar shrink-0">
        {QUICK_PROMPTS.map((prompt) => (
          <button
            key={prompt}
            type="button"
            disabled={isParsing}
            onClick={() => void sendAssistantMessage(prompt, targetReport.id)}
            className="shrink-0 rounded-full bg-[#181C22] border border-[#262C36] px-2.5 py-1 text-[11px] text-zinc-300 hover:border-[#B8F935]/50 hover:text-[#B8F935] transition-colors cursor-pointer disabled:opacity-40"
          >
            {prompt}
          </button>
        ))}
      </div>

      {/* Composer */}
      <form
        onSubmit={handleSubmit}
        className="p-3 border-t border-[#22272F] bg-[#0E1114] shrink-0"
      >
        <div className="flex items-end gap-2 rounded-2xl bg-[#171B21] border border-[#282F3A] focus-within:border-[#B8F935]/60 px-3 py-2 transition-colors">
          <textarea
            value={input}
            maxLength={450}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                void handleSubmit(e);
              }
            }}
            rows={2}
            placeholder="Напишите, что съели или как потренировались..."
            className="flex-1 resize-none bg-transparent text-sm text-zinc-100 placeholder:text-zinc-500 focus:outline-none leading-snug"
          />
          <button
            type="submit"
            disabled={!input.trim() || isParsing}
            className="flex items-center justify-center w-9 h-9 rounded-xl bg-[#B8F935] text-[#0B0D0F] hover:bg-[#C8FF57] disabled:opacity-35 transition-colors shrink-0 cursor-pointer"
            aria-label="Отправить сообщение"
          >
            {isParsing ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <ArrowUp className="w-4 h-4 stroke-[2.5]" />
            )}
          </button>
        </div>
      </form>
    </div>
  );
};
