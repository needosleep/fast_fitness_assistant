import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowUp,
  Check,
  Crown,
  FileText,
  Infinity as InfinityIcon,
  Loader2,
  Maximize2,
  Minimize2,
  PanelRightClose,
  Sparkles,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import type { MealEntry, PendingParsedProposal, WorkoutEntry } from '../domain/types';
import { formatEnergy, rescaleMealByGrams } from '../engine/calculations';
import { formatDateRu } from '../engine/exportFormatter';
import { useAppState } from '../state/AppStateContext';
import { NumericInput } from './NumericInput';

interface AssistantPanelProps {
  mode: 'desktop' | 'mobile';
  onCloseMobile?: () => void;
  mobileFullscreen?: boolean;
  onToggleMobileFullscreen?: () => void;
}

const QUICK_PROMPTS = [
  'Завтрак: 200 г овсянки с бананом',
  'Пробежал 3 км и выпил 0.5 л воды',
  'Что можно поесть на ужин?',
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
      <div className="mt-2 text-[11px] text-ink-muted">
        {proposal.status === 'confirmed' ? '✓ Добавлено.' : '× Отменено.'}
      </div>
    );
  }

  const activeMeals = meals.filter((m) => selectedMealIds.has(m.id));
  const activeWorkouts = workouts.filter((w) => selectedWorkoutIds.has(w.id));
  const totalKcal = activeMeals.reduce((s, m) => s + m.calories, 0);
  const totalBurned = activeWorkouts.reduce((s, w) => s + w.caloriesBurned, 0);

  return (
    <div className="mt-2.5 rounded-xl bg-card-solid border border-accent-border p-3 space-y-2.5">
      {meals.length > 0 && (
        <div className="space-y-1.5">
          {meals.map((meal) => {
            const checked = selectedMealIds.has(meal.id);
            return (
              <div
                key={meal.id}
                className={`rounded-lg border px-2.5 py-2 text-xs space-y-1.5 transition-opacity ${
                  checked
                    ? 'bg-card-inner border-line'
                    : 'bg-card-inner border-line opacity-50'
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
                      className="accent-[#84CC16]"
                    />
                    <span className="font-medium text-ink truncate">{meal.title}</span>
                  </label>
                  <span className="text-accent-text font-semibold tabular-nums shrink-0">
                    {formatEnergy(meal.calories, units)}
                  </span>
                </div>

                <div className="flex items-center justify-between gap-2 text-[11px] text-ink-muted">
                  <div className="flex items-center gap-1.5">
                    <NumericInput
                      min={10}
                      max={3000}
                      value={meal.grams ?? 100}
                      onCommit={(val) => {
                        if (val !== undefined) {
                          setMeals((prev) =>
                            prev.map((m) => (m.id === meal.id ? rescaleMealByGrams(m, val) : m)),
                          );
                        }
                      }}
                      className="w-16 rounded bg-input border border-line px-1.5 py-0.5 text-ink tabular-nums"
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
                className={`rounded-lg border px-2.5 py-2 text-xs space-y-1.5 transition-opacity ${
                  checked
                    ? 'bg-card-inner border-line'
                    : 'bg-card-inner border-line opacity-50'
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
                      className="accent-[#84CC16]"
                    />
                    <span className="font-medium text-ink truncate">{w.title}</span>
                  </label>
                  <span className="text-orange-500 font-semibold tabular-nums shrink-0">
                    −{formatEnergy(w.caloriesBurned, units)}
                  </span>
                </div>

                <div className="flex items-center gap-2 text-[11px] text-ink-muted">
                  <NumericInput
                    min={5}
                    max={480}
                    value={w.durationMin}
                    onCommit={(nextMin) => {
                      if (nextMin !== undefined) {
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
                      }
                    }}
                    className="w-16 rounded bg-input border border-line px-1.5 py-0.5 text-ink tabular-nums"
                  />
                  <span>мин</span>
                  {w.distanceKm ? <span className="tabular-nums">· {w.distanceKm} км</span> : null}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {waterLiters > 0 && (
        <div className="flex items-center justify-between rounded-lg bg-card-inner border border-cyan-500/35 px-2.5 py-1.5 text-xs">
          <span className="text-cyan-600 dark:text-cyan-300 font-medium">Вода</span>
          <div className="flex items-center gap-1.5">
            <NumericInput
              min={0}
              max={5}
              decimals={2}
              value={waterLiters}
              onCommit={(v) => {
                if (v !== undefined) setWaterLiters(v);
              }}
              className="w-16 rounded bg-input border border-line px-1.5 py-0.5 text-ink tabular-nums"
            />
            <span className="text-ink-muted">л</span>
          </div>
        </div>
      )}

      <div className="text-[11px] text-ink-muted tabular-nums pt-1 border-t border-line">
        Итого: +{formatEnergy(totalKcal, units)}
        {totalBurned > 0 ? ` · −${formatEnergy(totalBurned, units)}` : ''}
      </div>

      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={() => confirmProposal(messageId, activeMeals, activeWorkouts, waterLiters)}
          disabled={activeMeals.length === 0 && activeWorkouts.length === 0 && waterLiters === 0}
          className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-lg bg-accent text-accent-ink py-1.5 text-xs font-semibold hover:bg-accent-hover disabled:opacity-35 transition-colors cursor-pointer"
        >
          <Check className="w-3.5 h-3.5" />
          <span>Записать</span>
        </button>
        <button
          type="button"
          onClick={() => cancelProposal(messageId)}
          className="px-2.5 py-1.5 rounded-lg bg-card-elevated border border-line text-xs text-ink-secondary hover:text-rose-500 cursor-pointer"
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
    activeChatReport,
    todayISO,
    isPro,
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

  const targetReport = activeChatReport;
  const isTodayChat = targetReport.date === todayISO;

  useEffect(() => {
    if (listRef.current) {
      listRef.current.scrollTop = listRef.current.scrollHeight;
    }
  }, [messages.length, isParsing, targetReport.id]);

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
    <div className="flex flex-col h-full bg-card-solid text-ink">
      {/* Minimal Header */}
      <div className="flex items-center justify-between gap-2 px-4 py-3 border-b border-line shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="flex items-center justify-center w-8 h-8 rounded-xl bg-accent text-accent-ink shrink-0">
            <Sparkles className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2 min-w-0">
              <span className="text-sm font-semibold text-ink truncate">AI-чат</span>
              {aiQuota?.llmEnabled &&
                (isPro || aiQuota.isUnlimited ? (
                  <span
                    className="inline-flex items-center gap-1 rounded-md bg-accent-soft border border-accent-border px-1.5 py-0.5 text-[10px] font-bold text-accent-text shrink-0"
                    title="Безлимитные запросы в PRO"
                  >
                    <Crown className="w-2.5 h-2.5 text-amber-400" />
                    <InfinityIcon className="w-3 h-3" />
                  </span>
                ) : (
                  <span
                    className="text-[11px] text-ink-faint tabular-nums"
                    title="Остаток умных запросов на сегодня (обновляется в 00:00)"
                  >
                    {aiQuota.remaining}/{aiQuota.limit}
                  </span>
                ))}
            </div>
            <div className="text-[10px] text-ink-faint truncate">
              {isTodayChat ? 'Чат на сегодня' : `Чат за ${formatDateRu(targetReport.date)}`}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <div
            className="flex items-center rounded-lg bg-card-inner border border-line p-0.5"
            title="Масштаб"
          >
            <button
              type="button"
              onClick={() => stepScale(-1)}
              disabled={uiPrefs.scale <= SCALE_STEPS[0]}
              className="p-1 text-ink-muted hover:text-ink disabled:opacity-35 cursor-pointer"
              aria-label="Уменьшить масштаб"
            >
              <ZoomOut className="w-3.5 h-3.5" />
            </button>
            <span className="px-1 text-[11px] font-medium text-ink-secondary tabular-nums">
              {Math.round(uiPrefs.scale * 100)}%
            </span>
            <button
              type="button"
              onClick={() => stepScale(1)}
              disabled={uiPrefs.scale >= SCALE_STEPS[SCALE_STEPS.length - 1]}
              className="p-1 text-ink-muted hover:text-ink disabled:opacity-35 cursor-pointer"
              aria-label="Увеличить масштаб"
            >
              <ZoomIn className="w-3.5 h-3.5" />
            </button>
          </div>

          {mode === 'desktop' ? (
            <button
              type="button"
              onClick={() => updateUIPrefs({ assistantOpenDesktop: false })}
              className="w-8 h-8 flex items-center justify-center rounded-lg text-ink-muted hover:text-ink hover:bg-card-elevated transition-colors cursor-pointer"
              title="Свернуть"
              aria-label="Свернуть"
            >
              <PanelRightClose className="w-4 h-4" />
            </button>
          ) : (
            <>
              {onToggleMobileFullscreen && (
                <button
                  type="button"
                  onClick={onToggleMobileFullscreen}
                  className="w-8 h-8 flex items-center justify-center rounded-lg text-ink-muted hover:text-ink hover:bg-card-elevated cursor-pointer"
                  aria-label="На весь экран"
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
                  className="w-8 h-8 flex items-center justify-center rounded-lg text-ink-muted hover:text-ink hover:bg-card-elevated cursor-pointer"
                  aria-label="Закрыть"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </>
          )}
        </div>
      </div>

      {/* Messages */}
      <div ref={listRef} className="flex-1 overflow-y-auto px-4 py-4 space-y-3">
        {messages.length === 0 && !isTodayChat && (
          <div className="rounded-2xl bg-card-inner border border-line p-4 text-center text-xs text-ink-muted">
            За {formatDateRu(targetReport.date)} сообщений в чате не сохранено. Вы можете написать
            сюда, чтобы дополнить этот день.
          </div>
        )}
        {messages.map((msg) => {
          const isUser = msg.role === 'user';
          return (
            <div
              key={msg.id}
              className={`flex flex-col animate-msg-in ${isUser ? 'items-end' : 'items-start'}`}
            >
              <div
                className={`max-w-[92%] rounded-2xl px-3.5 py-2.5 text-sm leading-relaxed ${
                  isUser
                    ? 'bg-accent text-accent-ink font-medium rounded-br-sm'
                    : 'bg-card-inner border border-line text-ink rounded-bl-sm'
                }`}
              >
                <p className="whitespace-pre-wrap">{msg.text}</p>

                {msg.pendingProposal && (
                  <ProposalConfirmationCard messageId={msg.id} proposal={msg.pendingProposal} />
                )}

                {msg.warnings && msg.warnings.length > 0 && (
                  <div className="mt-2.5 space-y-1.5">
                    {msg.warnings.map((w) => (
                      <div
                        key={w.id}
                        className="flex items-start gap-2 rounded-xl bg-amber-500/12 border border-amber-500/35 px-2.5 py-2 text-xs text-amber-800 dark:text-amber-200"
                      >
                        <AlertTriangle className="w-3.5 h-3.5 text-amber-500 shrink-0 mt-0.5" />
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
                    className="mt-2.5 w-full flex items-center gap-2.5 rounded-xl bg-accent-soft border border-accent-border px-3 py-2 text-left hover:brightness-105 transition-all cursor-pointer"
                  >
                    <FileText className="w-4 h-4 text-accent-text shrink-0" />
                    <span className="text-xs font-semibold text-accent-text truncate">
                      Открыть в Истории
                    </span>
                  </button>
                )}
              </div>

              <span className="mt-1 px-1 text-[10px] text-ink-faint tabular-nums">
                {msg.timestamp}
              </span>
            </div>
          );
        })}

        {isParsing && (
          <div className="flex items-center gap-2 text-xs text-ink-muted px-2 animate-fade-up">
            <Loader2 className="w-3.5 h-3.5 animate-spin text-accent-text" />
            <span>Думаю...</span>
          </div>
        )}
      </div>

      {/* Compact Quick Prompts */}
      <div className="px-4 pb-2 flex gap-1.5 overflow-x-auto no-scrollbar shrink-0">
        {QUICK_PROMPTS.map((prompt) => (
          <button
            key={prompt}
            type="button"
            disabled={isParsing}
            onClick={() => void sendAssistantMessage(prompt, targetReport.id)}
            className="shrink-0 rounded-full bg-card-inner border border-line px-2.5 py-1 text-[11px] text-ink-secondary hover:border-accent-border hover:text-accent-text transition-colors cursor-pointer disabled:opacity-40"
          >
            {prompt}
          </button>
        ))}
      </div>

      {/* Composer */}
      <form
        onSubmit={handleSubmit}
        className="p-3 border-t border-line bg-card-inner shrink-0"
      >
        <div className="flex items-end gap-2 rounded-2xl bg-input border border-line focus-within:border-accent-border px-3 py-2 transition-colors">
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
            placeholder="Напишите сообщение..."
            className="flex-1 resize-none bg-transparent text-sm text-ink placeholder:text-ink-faint focus:outline-none leading-snug"
          />
          <button
            type="submit"
            disabled={!input.trim() || isParsing}
            className="flex items-center justify-center w-9 h-9 rounded-xl bg-accent text-accent-ink hover:bg-accent-hover disabled:opacity-35 transition-all active:scale-95 shrink-0 cursor-pointer"
            aria-label="Отправить"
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
