import React, { useState } from 'react';
import {
  Check,
  CheckCircle2,
  Crown,
  ExternalLink,
  Flame,
  Infinity as InfinityIcon,
  RefreshCw,
  Sparkles,
  Tag,
  X,
} from 'lucide-react';
import { useAppState } from '../state/AppStateContext';
import { RegularityHeatmap } from './RegularityHeatmap';

export const ProModal: React.FC = () => {
  const {
    proModalOpen,
    setProModalOpen,
    isPro,
    authUser,
    startProCheckout,
    verifyProPayment,
    redeemProPromo,
    reports,
    targets,
    units,
  } = useAppState();

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [showPromo, setShowPromo] = useState(false);
  const [promoCode, setPromoCode] = useState('');
  const [paymentType, setPaymentType] = useState<'AC' | 'PC'>('AC');
  const [justActivated, setJustActivated] = useState(false);
  const [paymentPending, setPaymentPending] = useState(false);

  if (!proModalOpen) return null;

  const handleCheckout = async () => {
    setError('');
    setNotice('');
    setBusy(true);
    try {
      const res = await startProCheckout(paymentType);
      if (!res.ok) {
        setError(res.error || 'Не удалось перейти к оплате.');
        return;
      }
      if (res.alreadyPro) {
        setJustActivated(true);
        return;
      }
      if (res.confirmationUrl) {
        setPaymentPending(true);
        window.location.href = res.confirmationUrl;
      }
    } finally {
      setBusy(false);
    }
  };

  const handleCheckPayment = async () => {
    setError('');
    setNotice('');
    setBusy(true);
    try {
      const res = await verifyProPayment();
      if (!res.ok) {
        setError(res.error || 'Не удалось проверить статус оплаты.');
      } else if (res.paid) {
        setJustActivated(true);
        setPaymentPending(false);
      } else {
        setNotice('Оплата ещё не подтверждена. Если вы уже оплатили, повторите проверку через пару секунд.');
      }
    } finally {
      setBusy(false);
    }
  };

  const handlePromo = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!promoCode.trim()) return;
    setError('');
    setNotice('');
    setBusy(true);
    try {
      const res = await redeemProPromo(promoCode.trim());
      if (!res.ok) {
        setError(res.error || 'Неверный промокод.');
      } else {
        setJustActivated(true);
        setPromoCode('');
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div
        onClick={() => setProModalOpen(false)}
        className="absolute inset-0 bg-black/65 backdrop-blur-xs"
      />

      <div className="relative z-10 w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-3xl bg-card-solid border border-line p-5 sm:p-6 shadow-2xl animate-fade-up space-y-5">
        {/* Top Header */}
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-accent text-accent-ink flex items-center justify-center shadow-[0_6px_22px_rgba(184,249,53,0.3)] shrink-0">
              <Crown className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-lg sm:text-xl font-bold text-ink">FastFitnessAssistant PRO</h2>
                {isPro ? (
                  <span className="inline-flex items-center gap-1 rounded-full bg-accent-soft border border-accent-border px-2.5 py-0.5 text-[11px] font-semibold text-accent-text">
                    <CheckCircle2 className="w-3 h-3" />
                    Активен навсегда
                  </span>
                ) : (
                  <span className="inline-flex items-center rounded-full bg-accent text-accent-ink px-2.5 py-0.5 text-xs font-bold">
                    499 ₽ · навсегда
                  </span>
                )}
              </div>
              <p className="text-xs text-ink-muted mt-0.5">
                Без подписок и ежемесячных списаний — один платёж открывает все PRO-функции навсегда.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setProModalOpen(false)}
            className="w-8 h-8 flex items-center justify-center rounded-xl text-ink-muted hover:text-ink hover:bg-card-elevated cursor-pointer shrink-0"
            aria-label="Закрыть"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Feature 1 & 3 Compact Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {/* Unlimited AI */}
          <div className="rounded-2xl bg-card-inner border border-line p-4 space-y-2.5">
            <div className="flex items-center justify-between">
              <div className="w-8 h-8 rounded-xl bg-accent-soft border border-accent-border flex items-center justify-center text-accent-text">
                <InfinityIcon className="w-4 h-4" />
              </div>
              <span className="text-[11px] font-semibold text-accent-text">Без лимита 15/день</span>
            </div>
            <div>
              <div className="text-sm font-semibold text-ink">Безлимитный умный ИИ</div>
              <p className="text-xs text-ink-muted mt-1 leading-relaxed">
                Общайтесь с ИИ-ассистентом без суточного ограничения — записывайте блюда, тренировки
                и спрашивайте советы сколько угодно раз.
              </p>
            </div>
          </div>

          {/* Workout-adjusted calorie calculation preview */}
          <div className="rounded-2xl bg-card-inner border border-line p-4 space-y-2.5">
            <div className="flex items-center justify-between">
              <div className="w-8 h-8 rounded-xl bg-orange-500/15 border border-orange-500/30 flex items-center justify-center text-orange-500">
                <Flame className="w-4 h-4" />
              </div>
              <span className="text-[11px] font-semibold text-orange-500">Умный баланс</span>
            </div>
            <div>
              <div className="text-sm font-semibold text-ink">Баланс калорий с учётом тренировок</div>
              <p className="text-xs text-ink-muted mt-1 leading-relaxed">
                Автоматический пересчёт доступной дневной нормы и чистого остатка с учётом сожжённых
                на тренировках калорий.
              </p>
            </div>
            <div className="rounded-xl bg-card-solid border border-line px-3 py-2 text-[11px] tabular-nums space-y-1">
              <div className="flex items-center justify-between text-ink-muted">
                <span>Цель + Тренировки</span>
                <span className="text-ink font-medium">2 100 + 420 = 2 520 ккал</span>
              </div>
              <div className="flex items-center justify-between text-ink-muted">
                <span>Съедено / Чистый остаток</span>
                <span className="text-accent-text font-semibold">1 840 / +680 ккал</span>
              </div>
            </div>
          </div>
        </div>

        {/* Feature 2: Regularity Heatmap Interactive Preview */}
        <div className="rounded-2xl bg-card-inner border border-line p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div>
              <div className="text-sm font-semibold text-ink flex items-center gap-1.5">
                <Sparkles className="w-4 h-4 text-accent-text" />
                <span>Тепловая карта регулярности</span>
              </div>
              <p className="text-xs text-ink-muted mt-0.5">
                Наглядная календарная сетка активности по дням, текущие серии без пропусков и личные рекорды в разделе «История → Динамика».
              </p>
            </div>
            <span className="text-[10px] uppercase tracking-wider font-semibold text-ink-faint px-2 py-0.5 rounded-md bg-card-solid border border-line shrink-0">
              {isPro ? 'Ваши данные' : 'Превью'}
            </span>
          </div>

          <RegularityHeatmap
            reports={reports}
            targets={targets}
            units={units}
            weeks={14}
            previewMode={!isPro}
          />
        </div>

        {/* Action / Status Footer */}
        {isPro ? (
          <div className="rounded-2xl bg-accent-soft border border-accent-border p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <Check className="w-5 h-5 text-accent-text shrink-0" />
              <div>
                <div className="text-sm font-semibold text-ink">
                  {justActivated ? 'Поздравляем! PRO-версия активирована' : 'У вас подключена PRO-версия'}
                </div>
                <div className="text-xs text-ink-muted">
                  Все функции открыты навсегда
                  {authUser?.proActivatedAt
                    ? ` · с ${new Date(authUser.proActivatedAt).toLocaleDateString('ru-RU')}`
                    : ''}
                  .
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setProModalOpen(false)}
              className="rounded-xl bg-accent text-accent-ink px-4 py-2 text-xs font-bold hover:bg-accent-hover cursor-pointer"
            >
              Продолжить
            </button>
          </div>
        ) : (
          <div className="space-y-3 pt-1">
            {notice && (
              <div className="rounded-xl bg-accent-soft border border-accent-border px-3 py-2 text-xs text-accent-text">
                {notice}
              </div>
            )}

            {error && (
              <div className="rounded-xl bg-rose-500/10 border border-rose-500/30 px-3 py-2 text-xs text-rose-500">
                {error}
              </div>
            )}

            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="text-ink-muted shrink-0">Способ оплаты:</span>
              <div className="inline-flex rounded-xl bg-card-inner border border-line p-0.5 max-w-full">
                <button
                  type="button"
                  onClick={() => setPaymentType('AC')}
                  className={`px-2.5 sm:px-3 py-1.5 rounded-lg font-medium transition-colors cursor-pointer ${
                    paymentType === 'AC'
                      ? 'bg-card-elevated text-accent-text'
                      : 'text-ink-muted hover:text-ink'
                  }`}
                >
                  Банковская карта
                </button>
                <button
                  type="button"
                  onClick={() => setPaymentType('PC')}
                  className={`px-2.5 sm:px-3 py-1.5 rounded-lg font-medium transition-colors cursor-pointer ${
                    paymentType === 'PC'
                      ? 'bg-card-elevated text-accent-text'
                      : 'text-ink-muted hover:text-ink'
                  }`}
                >
                  ЮMoney
                </button>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleCheckout()}
                className="flex-1 inline-flex items-center justify-center gap-2 rounded-2xl bg-accent text-accent-ink py-3 px-5 text-sm font-bold hover:bg-accent-hover shadow-[0_10px_28px_rgba(184,249,53,0.28)] disabled:opacity-50 transition-all cursor-pointer"
              >
                <Crown className="w-4 h-4" />
                <span>{busy ? 'Переход к оплате...' : 'Оплатить 499 ₽ навсегда'}</span>
                {!busy && <ExternalLink className="w-3.5 h-3.5" />}
              </button>

              {paymentPending && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleCheckPayment()}
                  className="inline-flex items-center justify-center gap-1.5 rounded-2xl bg-card-inner border border-accent-border px-4 py-3 text-xs font-semibold text-accent-text hover:brightness-105 cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>Проверить оплату</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => setShowPromo((v) => !v)}
                className="inline-flex items-center justify-center gap-1.5 rounded-2xl bg-card-inner border border-line px-4 py-3 text-xs font-semibold text-ink-secondary hover:text-ink hover:border-line-strong transition-colors cursor-pointer"
              >
                <Tag className="w-3.5 h-3.5" />
                <span>Промокод</span>
              </button>
            </div>

            {showPromo && (
              <form onSubmit={handlePromo} className="flex items-center gap-2 animate-fade-up">
                <input
                  value={promoCode}
                  onChange={(e) => setPromoCode(e.target.value)}
                  placeholder="Введите промокод"
                  className="flex-1 rounded-xl bg-input border border-line px-3 py-2 text-xs text-ink uppercase tracking-wider focus:outline-none focus:border-accent-border"
                />
                <button
                  type="submit"
                  disabled={busy || !promoCode.trim()}
                  className="rounded-xl bg-card-elevated border border-line px-4 py-2 text-xs font-semibold text-accent-text hover:border-accent-border disabled:opacity-40 cursor-pointer"
                >
                  Применить
                </button>
              </form>
            )}

            <p className="text-[11px] text-ink-faint text-center">
              Единоразовый платёж 499 ₽ — доступ к PRO закрепляется за вашим аккаунтом навсегда.
            </p>
          </div>
        )}
      </div>
    </div>
  );
};
