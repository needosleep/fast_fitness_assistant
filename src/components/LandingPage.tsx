import React, { useEffect, useState } from 'react';
import {
  Activity,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Download,
  FileText,
  MailCheck,
  Menu,
  Moon,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Sun,
  Utensils,
  X,
} from 'lucide-react';
import { useAppState } from '../state/AppStateContext';
import { AmbientBackground } from './AmbientBackground';
import { BrandLogo } from './BrandLogo';

const DEMO_CHAT_SCENARIOS = [
  {
    user: 'Завтрак: 200 г овсянки с бананом и пробежка 3 км',
    reply: 'Записал завтрак (325 ккал) и пробежку 3 км (−235 ккал). Баланс в норме!',
    badge: 'Б 9 · Ж 5 · У 63',
  },
  {
    user: 'Обед: 400 г йогурта с мюсли и 0.5 л воды',
    reply: 'Готово! Добавил йогурт с мюсли (480 ккал) и +0.5 л воды к дневной цели.',
    badge: 'Б 16 · Ж 12 · У 80',
  },
  {
    user: 'Силовая 45 мин, ужин: куриная грудка 180 г и салат',
    reply: 'Тренировка (−295 ккал) и ужин (380 ккал) сохранены. Отчёт дня готов к экспорту.',
    badge: 'ОТЧЁТ_ДНЯ.PDF',
  },
];

const PREVIEW_RINGS = [
  { label: 'Белки', value: '94', pct: 76, color: '#3B82F6' },
  { label: 'Жиры', value: '62', pct: 84, color: '#F97316' },
  { label: 'Углеводы', value: '210', pct: 82, color: '#84CC16' },
  { label: 'Вода', value: '1.8', pct: 72, color: '#06B6D4' },
];

const MENU_FEATURES = [
  {
    icon: Sparkles,
    title: 'ИИ-ассистент 2-в-1',
    desc: 'Записывайте еду, воду и тренировки одной фразой на русском языке.',
  },
  {
    icon: Utensils,
    title: 'Точный подсчёт КБЖУ',
    desc: 'Авторасчёт дневной нормы, макросов и расхода калорий по нагрузке.',
  },
  {
    icon: ShieldCheck,
    title: 'Учёт особенностей',
    desc: 'Ассистент помнит аллергии, пищевые и физические ограничения.',
  },
  {
    icon: Download,
    title: 'Умный экспорт',
    desc: 'Выгрузка отчётов за любой день в Markdown, текст или PDF.',
  },
];

export const LandingPage: React.FC = () => {
  const {
    uiPrefs,
    toggleTheme,
    registerAccount,
    verifyEmailAccount,
    resendVerificationCode,
    loginAccount,
  } = useAppState();

  const [menuOpen, setMenuOpen] = useState(false);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authMode, setAuthMode] = useState<'register' | 'login' | 'verify'>('register');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [verifyCode, setVerifyCode] = useState('');
  const [verifyEmailAddr, setVerifyEmailAddr] = useState('');
  const [devCodeHint, setDevCodeHint] = useState<string | null>(null);
  const [resendCooldown, setResendCooldown] = useState(0);
  const [authError, setAuthError] = useState('');
  const [authNotice, setAuthNotice] = useState('');
  const [authBusy, setAuthBusy] = useState(false);
  const [demoIdx, setDemoIdx] = useState(0);

  useEffect(() => {
    const id = setInterval(() => {
      setDemoIdx((prev) => (prev + 1) % DEMO_CHAT_SCENARIOS.length);
    }, 4500);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    if (resendCooldown <= 0) return;
    const id = window.setTimeout(() => setResendCooldown((v) => Math.max(0, v - 1)), 1000);
    return () => window.clearTimeout(id);
  }, [resendCooldown]);

  const openAuth = (mode: 'register' | 'login') => {
    setMenuOpen(false);
    setAuthMode(mode);
    setAuthError('');
    setAuthNotice('');
    setDevCodeHint(null);
    setVerifyCode('');
    setAuthModalOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError('');
    setAuthNotice('');
    setAuthBusy(true);
    try {
      if (authMode === 'verify') {
        const res = await verifyEmailAccount(verifyEmailAddr || email, verifyCode.trim());
        if (!res.ok) {
          setAuthError(res.error || 'Неверный код подтверждения.');
        } else {
          setAuthModalOpen(false);
        }
        return;
      }

      if (authMode === 'register') {
        const res = await registerAccount(email, password, name.trim() || 'Пользователь');
        if (!res.ok) {
          setAuthError(res.error || 'Проверьте введённые данные.');
        } else if (res.requiresVerification) {
          setVerifyEmailAddr(res.email || email);
          setVerifyCode('');
          setDevCodeHint(res.smtpConfigured ? null : (res.devCode ?? null));
          setResendCooldown(45);
          setAuthMode('verify');
        } else {
          setAuthModalOpen(false);
        }
        return;
      }

      const res = await loginAccount(email, password);
      if (!res.ok) {
        if (res.needsVerification) {
          setVerifyEmailAddr(res.email || email);
          setVerifyCode('');
          setDevCodeHint(null);
          setAuthMode('verify');
          setAuthError(res.error || 'Подтвердите email кодом из письма.');
        } else {
          setAuthError(res.error || 'Проверьте введённые данные.');
        }
      } else {
        setAuthModalOpen(false);
      }
    } finally {
      setAuthBusy(false);
    }
  };

  const handleResendCode = async () => {
    if (resendCooldown > 0 || authBusy) return;
    setAuthError('');
    setAuthNotice('');
    setAuthBusy(true);
    try {
      const targetEmail = verifyEmailAddr || email;
      const res = await resendVerificationCode(targetEmail);
      if (!res.ok) {
        setAuthError(res.error || 'Не удалось отправить код повторно.');
      } else {
        setDevCodeHint(res.smtpConfigured ? null : (res.devCode ?? null));
        setResendCooldown(45);
        setAuthNotice('Новый код отправлен.');
      }
    } finally {
      setAuthBusy(false);
    }
  };

  const currentDemo = DEMO_CHAT_SCENARIOS[demoIdx];

  return (
    <div className="min-h-screen relative bg-canvas text-ink flex flex-col overflow-x-hidden">
      <AmbientBackground variant="landing" />

      {/* Top Navigation (no duplicate Login/Register buttons; moved into hamburger menu) */}
      <header
        className="sticky top-0 z-30 border-b border-line backdrop-blur-md"
        style={{ backgroundColor: 'var(--ff-header)' }}
      >
        <div className="max-w-6xl mx-auto px-3 sm:px-6 h-16 flex items-center justify-between gap-2 sm:gap-4 min-w-0">
          <a href="#top" className="focus:outline-none min-w-0 shrink">
            <BrandLogo size="sm" />
          </a>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <button
              type="button"
              onClick={toggleTheme}
              className="w-9 h-9 flex items-center justify-center rounded-xl bg-card-inner border border-line text-ink-muted hover:text-ink hover:border-line-strong transition-colors cursor-pointer"
              title={uiPrefs.theme === 'dark' ? 'Светлая тема' : 'Тёмная тема'}
              aria-label="Переключить тему"
            >
              {uiPrefs.theme === 'dark' ? (
                <Sun className="w-4 h-4 text-amber-300" />
              ) : (
                <Moon className="w-4 h-4 text-slate-700" />
              )}
            </button>

            <button
              type="button"
              onClick={() => setMenuOpen(true)}
              className="w-9 h-9 flex items-center justify-center rounded-xl bg-card-inner border border-line text-ink hover:border-accent-border transition-colors cursor-pointer"
              aria-label="Открыть меню"
            >
              <Menu className="w-4 h-4" />
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main id="top" className="relative z-10 flex-1">
        {/* HERO SECTION */}
        <section className="max-w-6xl mx-auto px-4 sm:px-6 pt-10 pb-14 lg:pt-16 lg:pb-20">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-8 items-center">
            {/* Left copy */}
            <div className="lg:col-span-6 space-y-6 animate-fade-up">
              <h1 className="text-3xl sm:text-5xl lg:text-[54px] font-extrabold tracking-tight leading-[1.06] text-ink">
                КОНТРОЛЬ ПИТАНИЯ{' '}
                <span className="text-accent-text block mt-1">И ФИТНЕСА</span>
              </h1>

              <p className="text-base sm:text-lg text-ink-muted leading-relaxed max-w-xl">
                Умный дневник с ИИ-ассистентом — опишите еду и тренировку одной фразой, а сервис
                сам посчитает КБЖУ, учтёт ваши ограничения и соберёт отчёт.
              </p>

              {/* Concise primary CTA buttons */}
              <div className="flex flex-wrap items-center gap-3 pt-1">
                <button
                  type="button"
                  onClick={() => openAuth('register')}
                  className="inline-flex items-center gap-2 rounded-2xl bg-accent text-accent-ink px-6 py-3.5 text-sm font-bold hover:bg-accent-hover shadow-[0_12px_32px_rgba(184,249,53,0.3)] transition-all hover:-translate-y-0.5 cursor-pointer"
                >
                  <span>Зарегистрироваться</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => openAuth('login')}
                  className="inline-flex items-center gap-2 rounded-2xl bg-card border border-line px-6 py-3.5 text-sm font-semibold text-ink hover:border-accent-border transition-all cursor-pointer"
                >
                  <span>Войти</span>
                </button>
              </div>

              {/* Compact promo strip ("Начни бесплатно" instead of "100% бесплатно") */}
              <div className="grid grid-cols-3 gap-2 sm:gap-2.5 pt-2 max-w-md">
                <div className="ff-card rounded-2xl p-2.5 sm:p-3 text-center flex items-center justify-center">
                  <div className="text-xs sm:text-sm font-bold text-accent-text leading-snug">
                    Начни бесплатно
                  </div>
                </div>
                <div className="ff-card rounded-2xl p-2.5 sm:p-3 text-center">
                  <div className="text-sm sm:text-base font-bold text-ink leading-none">0</div>
                  <div className="text-[10px] sm:text-[11px] text-ink-muted mt-1">Рекламы</div>
                </div>
                <div className="ff-card rounded-2xl p-2.5 sm:p-3 text-center">
                  <div className="text-sm sm:text-base font-bold text-accent-text leading-none">2-в-1</div>
                  <div className="text-[10px] sm:text-[11px] text-ink-muted mt-1">Еда + спорт</div>
                </div>
              </div>
            </div>

            {/* Right interactive preview */}
            <div className="lg:col-span-6 space-y-4 animate-fade-up">
              <div className="ff-card rounded-3xl p-5 sm:p-6 space-y-5 relative overflow-hidden">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <div className="text-sm font-semibold text-ink">Привет, Алексей</div>
                    <div className="text-xs text-ink-muted">Сегодня</div>
                  </div>
                  <span className="rounded-full bg-accent text-accent-ink px-3 py-1 text-xs font-bold">
                    Цель: −1 кг/мес
                  </span>
                </div>

                <div>
                  <div className="flex items-baseline justify-between text-xs mb-2">
                    <span className="uppercase tracking-wider font-semibold text-ink-muted">
                      Дневная норма
                    </span>
                    <span className="font-semibold text-accent-text tabular-nums">
                      1 840 / 2 200 ккал
                    </span>
                  </div>
                  <div className="h-2 rounded-full bg-card-elevated overflow-hidden">
                    <div className="h-full w-[83%] rounded-full bg-accent transition-all duration-700" />
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 sm:gap-3">
                  {PREVIEW_RINGS.map((ring) => {
                    const r = 24;
                    const c = 2 * Math.PI * r;
                    const offset = c - (ring.pct / 100) * c;
                    return (
                      <div
                        key={ring.label}
                        className="flex flex-col items-center gap-1 rounded-2xl bg-card-inner border border-line py-2.5 px-1"
                      >
                        <div className="relative w-14 h-14 flex items-center justify-center">
                          <svg width="56" height="56" className="-rotate-90">
                            <circle
                              cx="28"
                              cy="28"
                              r={r}
                              stroke="var(--ff-line)"
                              strokeWidth="4.5"
                              fill="none"
                            />
                            <circle
                              cx="28"
                              cy="28"
                              r={r}
                              stroke={ring.color}
                              strokeWidth="4.5"
                              strokeLinecap="round"
                              strokeDasharray={`${c} ${c}`}
                              strokeDashoffset={offset}
                              fill="none"
                            />
                          </svg>
                          <span className="absolute text-xs font-bold text-ink tabular-nums">
                            {ring.value}
                          </span>
                        </div>
                        <span className="text-[10px] uppercase tracking-wider text-ink-muted">
                          {ring.label}
                        </span>
                      </div>
                    );
                  })}
                </div>

                <div className="divide-y divide-line text-xs">
                  {[
                    ['Завтрак', 'Овсянка, яйца, апельсин', '480 ккал'],
                    ['Обед', 'Куриная грудка, рис, салат', '650 ккал'],
                    ['Ужин', 'Творог, орехи, ягоды', '380 ккал'],
                  ].map(([slot, desc, kcal]) => (
                    <div key={slot} className="py-2 flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <div className="font-medium text-ink">{slot}</div>
                        <div className="text-[11px] text-ink-muted truncate">{desc}</div>
                      </div>
                      <span className="font-semibold text-accent-text tabular-nums shrink-0">
                        {kcal}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Animated AI Chat Demo */}
              <div className="ff-card rounded-3xl p-4 sm:p-5 space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-ink">
                    <span className="w-2 h-2 rounded-full bg-accent animate-pulse" />
                    <span>AI-чат</span>
                  </div>
                  <div className="flex items-center gap-1">
                    {DEMO_CHAT_SCENARIOS.map((_, i) => (
                      <button
                        key={i}
                        type="button"
                        onClick={() => setDemoIdx(i)}
                        className={`h-1.5 rounded-full transition-all cursor-pointer ${
                          i === demoIdx ? 'w-5 bg-accent' : 'w-1.5 bg-line-strong'
                        }`}
                        aria-label={`Пример ${i + 1}`}
                      />
                    ))}
                  </div>
                </div>

                <div key={demoIdx} className="space-y-2.5 animate-msg-in">
                  <div className="flex justify-end">
                    <div className="max-w-[88%] rounded-2xl rounded-br-sm bg-accent text-accent-ink px-3.5 py-2 text-xs font-medium leading-relaxed">
                      {currentDemo.user}
                    </div>
                  </div>
                  <div className="flex justify-start">
                    <div className="max-w-[92%] rounded-2xl rounded-bl-sm bg-card-inner border border-line px-3.5 py-2.5 text-xs text-ink space-y-1.5">
                      <div className="flex items-center gap-1.5 text-accent-text font-medium">
                        <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                        <span>{currentDemo.reply}</span>
                      </div>
                      <div className="inline-flex items-center gap-1.5 rounded-lg bg-accent-soft border border-accent-border px-2 py-0.5 text-[11px] font-semibold text-accent-text">
                        <FileText className="w-3 h-3" />
                        <span>{currentDemo.badge}</span>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* HOW IT WORKS */}
        <section id="how-it-works" className="max-w-6xl mx-auto px-4 sm:px-6 py-12 border-t border-line">
          <div className="text-center max-w-2xl mx-auto mb-8">
            <span className="text-xs font-semibold uppercase tracking-widest text-accent-text">
              Меньше рутины · Больше движения
            </span>
            <h2 className="text-2xl sm:text-3xl font-bold text-ink mt-1.5">
              Три шага к осознанному прогрессу
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {[
              {
                num: '01',
                icon: Sparkles,
                title: 'Расскажите обычными словами',
                desc: 'Опишите приём пищи, воду или тренировку в чате — без поиска каждого продукта по базе.',
              },
              {
                num: '02',
                icon: Utensils,
                title: 'ИИ разберёт и посчитает',
                desc: 'Ассистент выделит блюда и нагрузки, рассчитает КБЖУ и учтёт ваши ограничения здоровья.',
              },
              {
                num: '03',
                icon: Activity,
                title: 'Следите за прогрессом',
                desc: 'Наглядные графики динамики, редактируемая история и экспорт отчётов в пару кликов.',
              },
            ].map((step) => {
              const Icon = step.icon;
              return (
                <div
                  key={step.num}
                  className="ff-card ff-card-interactive rounded-2xl p-5 space-y-3"
                >
                  <div className="flex items-center justify-between">
                    <div className="w-10 h-10 rounded-xl bg-accent-soft border border-accent-border flex items-center justify-center text-accent-text">
                      <Icon className="w-5 h-5" />
                    </div>
                    <span className="text-xs font-bold tracking-widest text-ink-faint">
                      {step.num}
                    </span>
                  </div>
                  <h3 className="text-base font-semibold text-ink">{step.title}</h3>
                  <p className="text-xs sm:text-sm text-ink-muted leading-relaxed">{step.desc}</p>
                </div>
              );
            })}
          </div>
        </section>

        {/* BOTTOM MOTIVATING CTA (centered prominent button + subtle visual accents, no duplicate feature bar) */}
        <section id="start" className="max-w-4xl mx-auto px-4 sm:px-6 py-14">
          <div className="ff-card rounded-3xl p-8 sm:p-12 text-center relative overflow-hidden">
            {/* Subtle decorative animated energy glow & rings */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -top-20 left-1/2 -translate-x-1/2 w-80 h-80 rounded-full blur-3xl animate-pulse-soft"
              style={{
                background: 'radial-gradient(circle, var(--ff-ambient-primary) 0%, transparent 70%)',
              }}
            />
            <svg
              aria-hidden="true"
              viewBox="0 0 400 120"
              className="pointer-events-none absolute inset-x-0 bottom-0 w-full h-24 opacity-[0.14] text-accent-text"
              fill="none"
            >
              <path
                d="M0 72 H130 L150 72 L166 34 L188 102 L206 58 L220 72 H400"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                className="animate-ecg"
              />
            </svg>

            <div className="relative z-10 space-y-5 max-w-xl mx-auto">
              <div className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-widest text-accent-text">
                <span className="w-2 h-2 rounded-full bg-accent animate-pulse" />
                <span>Начни бесплатно</span>
              </div>

              <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-ink">
                Готовы вести дневник за одно предложение?
              </h2>

              <p className="text-sm sm:text-base text-ink-muted leading-relaxed">
                Никаких перегруженных таблиц и лишней рутины — просто начните диалог и наблюдайте,
                как формируется привычка заботиться о себе.
              </p>

              <div className="pt-2 flex justify-center">
                <button
                  type="button"
                  onClick={() => openAuth('register')}
                  className="inline-flex items-center justify-center gap-2.5 rounded-2xl bg-accent text-accent-ink px-8 py-4 text-base font-bold hover:bg-accent-hover shadow-[0_14px_40px_rgba(184,249,53,0.38)] transition-all hover:-translate-y-0.5 hover:scale-[1.02] active:scale-95 cursor-pointer"
                >
                  <span>Зарегистрироваться</span>
                  <ArrowRight className="w-5 h-5" />
                </button>
              </div>
            </div>
          </div>
        </section>
      </main>

      {/* Full Structured Footer */}
      <footer className="relative z-10 border-t border-line bg-card-solid/80 backdrop-blur-md">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-10">
          <div className="grid grid-cols-1 md:grid-cols-12 gap-8 pb-8 border-b border-line">
            <div className="md:col-span-5 space-y-3">
              <BrandLogo size="sm" />
              <p className="text-xs text-ink-muted leading-relaxed max-w-sm">
                Умный веб-сервис для трекинга питания и физической активности с ИИ-ассистентом.
                Быстрый ввод на естественном языке и понятная аналитика прогресса.
              </p>
            </div>

            <div className="md:col-span-3 space-y-2.5">
              <div className="text-xs font-semibold uppercase tracking-wider text-ink">
                Навигация
              </div>
              <ul className="space-y-2 text-xs text-ink-muted">
                <li>
                  <a href="#top" className="hover:text-accent-text transition-colors">
                    Главная
                  </a>
                </li>
                <li>
                  <a href="#how-it-works" className="hover:text-accent-text transition-colors">
                    Как это работает
                  </a>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => setMenuOpen(true)}
                    className="hover:text-accent-text transition-colors cursor-pointer"
                  >
                    Возможности
                  </button>
                </li>
              </ul>
            </div>

            <div className="md:col-span-4 space-y-2.5">
              <div className="text-xs font-semibold uppercase tracking-wider text-ink">
                Начать работу
              </div>
              <div className="flex flex-wrap items-center gap-2 pt-0.5">
                <button
                  type="button"
                  onClick={() => openAuth('register')}
                  className="rounded-xl bg-accent text-accent-ink px-4 py-2 text-xs font-semibold hover:bg-accent-hover transition-colors cursor-pointer"
                >
                  Зарегистрироваться
                </button>
                <button
                  type="button"
                  onClick={() => openAuth('login')}
                  className="rounded-xl bg-card-inner border border-line px-4 py-2 text-xs font-medium text-ink hover:border-accent-border transition-colors cursor-pointer"
                >
                  Войти
                </button>
              </div>
            </div>
          </div>

          <div className="pt-6 flex flex-wrap items-center justify-between gap-3 text-xs text-ink-faint">
            <span>© 2026 FastFitnessAssistant. Все права защищены.</span>
            <button
              type="button"
              onClick={toggleTheme}
              className="inline-flex items-center gap-1.5 text-ink-muted hover:text-ink transition-colors cursor-pointer"
            >
              {uiPrefs.theme === 'dark' ? (
                <>
                  <Sun className="w-3.5 h-3.5" />
                  <span>Светлая тема</span>
                </>
              ) : (
                <>
                  <Moon className="w-3.5 h-3.5" />
                  <span>Тёмная тема</span>
                </>
              )}
            </button>
          </div>
        </div>
      </footer>

      {/* Hamburger Menu Drawer (Features + Auth actions) */}
      {menuOpen && (
        <div className="fixed inset-0 z-50 flex justify-end">
          <div
            onClick={() => setMenuOpen(false)}
            className="absolute inset-0 bg-black/60 backdrop-blur-xs"
          />
          <aside className="relative z-10 w-full max-w-sm h-full bg-card-solid border-l border-line p-6 flex flex-col justify-between gap-6 overflow-y-auto shadow-2xl animate-fade-up">
            <div className="space-y-6">
              <div className="flex items-center justify-between gap-3">
                <BrandLogo size="sm" />
                <button
                  type="button"
                  onClick={() => setMenuOpen(false)}
                  className="w-9 h-9 flex items-center justify-center rounded-xl text-ink-muted hover:text-ink hover:bg-card-elevated cursor-pointer"
                  aria-label="Закрыть меню"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Project features inside hamburger menu */}
              <div className="space-y-3">
                <div className="text-xs font-semibold uppercase tracking-wider text-ink-muted">
                  Возможности сервиса
                </div>
                <div className="space-y-2.5">
                  {MENU_FEATURES.map((feat) => {
                    const Icon = feat.icon;
                    return (
                      <div
                        key={feat.title}
                        className="rounded-2xl bg-card-inner border border-line p-3.5 flex items-start gap-3"
                      >
                        <div className="w-8 h-8 rounded-xl bg-accent-soft border border-accent-border flex items-center justify-center text-accent-text shrink-0 mt-0.5">
                          <Icon className="w-4 h-4" />
                        </div>
                        <div className="min-w-0">
                          <div className="text-xs font-semibold text-ink">{feat.title}</div>
                          <p className="text-[11px] text-ink-muted leading-relaxed mt-0.5">
                            {feat.desc}
                          </p>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Auth buttons in menu */}
            <div className="space-y-2.5 pt-4 border-t border-line">
              <button
                type="button"
                onClick={() => openAuth('register')}
                className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-accent text-accent-ink py-3 text-sm font-bold hover:bg-accent-hover transition-colors cursor-pointer"
              >
                <span>Зарегистрироваться</span>
                <ArrowRight className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => openAuth('login')}
                className="w-full rounded-xl bg-card-inner border border-line py-3 text-sm font-semibold text-ink hover:border-accent-border transition-colors cursor-pointer"
              >
                Войти
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* Minimalist Auth Modal (no gray subtitle, no input placeholders) */}
      {authModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            onClick={() => setAuthModalOpen(false)}
            className="absolute inset-0 bg-black/65 backdrop-blur-xs"
          />
          <div className="relative z-10 w-full max-w-md rounded-3xl bg-card-solid border border-line p-6 shadow-2xl animate-fade-up space-y-5">
            <div className="flex items-start justify-between gap-3">
              <div>
                <BrandLogo size="sm" />
                <h2 className="text-lg font-bold text-ink mt-3">
                  {authMode === 'verify'
                    ? 'Подтверждение email'
                    : authMode === 'register'
                      ? 'Быстрая регистрация'
                      : 'Войти'}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setAuthModalOpen(false)}
                className="w-8 h-8 flex items-center justify-center rounded-xl text-ink-muted hover:text-ink hover:bg-card-elevated cursor-pointer"
                aria-label="Закрыть"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Mode tabs (hidden during email verification step) */}
            {authMode !== 'verify' && (
              <div className="grid grid-cols-2 rounded-xl bg-card-inner border border-line p-1 text-xs font-medium">
                <button
                  type="button"
                  onClick={() => {
                    setAuthMode('register');
                    setAuthError('');
                    setAuthNotice('');
                  }}
                  className={`py-2 rounded-lg transition-colors cursor-pointer ${
                    authMode === 'register'
                      ? 'bg-accent text-accent-ink font-semibold'
                      : 'text-ink-muted hover:text-ink'
                  }`}
                >
                  Зарегистрироваться
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setAuthMode('login');
                    setAuthError('');
                    setAuthNotice('');
                  }}
                  className={`py-2 rounded-lg transition-colors cursor-pointer ${
                    authMode === 'login'
                      ? 'bg-accent text-accent-ink font-semibold'
                      : 'text-ink-muted hover:text-ink'
                  }`}
                >
                  Войти
                </button>
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-3.5">
              {authMode === 'verify' ? (
                <>
                  <div className="rounded-2xl bg-card-inner border border-line p-3.5 flex items-start gap-3">
                    <div className="w-9 h-9 rounded-xl bg-accent-soft border border-accent-border flex items-center justify-center text-accent-text shrink-0">
                      <MailCheck className="w-4 h-4" />
                    </div>
                    <div className="text-xs text-ink-secondary leading-relaxed">
                      Введите 6-значный код, отправленный на{' '}
                      <strong className="text-ink break-all">{verifyEmailAddr || email}</strong>.
                    </div>
                  </div>

                  {devCodeHint && (
                    <div className="rounded-xl bg-accent-soft border border-accent-border px-3 py-2 text-xs text-accent-text">
                      Код подтверждения:{' '}
                      <strong className="font-mono tracking-widest text-sm">{devCodeHint}</strong>
                    </div>
                  )}

                  <label className="block space-y-1.5 text-xs font-medium text-ink-secondary">
                    <span>Код из письма</span>
                    <input
                      type="text"
                      inputMode="numeric"
                      autoComplete="one-time-code"
                      required
                      maxLength={6}
                      value={verifyCode}
                      onChange={(e) => setVerifyCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                      className="w-full rounded-xl bg-input border border-line px-3.5 py-3 text-center text-xl font-bold tracking-[0.45em] text-ink tabular-nums focus:outline-none focus:border-accent-border"
                    />
                  </label>

                  {authNotice && (
                    <div className="rounded-xl bg-accent-soft border border-accent-border px-3 py-2 text-xs text-accent-text">
                      {authNotice}
                    </div>
                  )}

                  {authError && (
                    <div className="rounded-xl bg-rose-500/10 border border-rose-500/30 px-3 py-2 text-xs text-rose-500">
                      {authError}
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={authBusy || verifyCode.length < 6}
                    className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-accent text-accent-ink py-3 text-sm font-bold hover:bg-accent-hover disabled:opacity-50 transition-all cursor-pointer"
                  >
                    <span>{authBusy ? 'Проверяем...' : 'Подтвердить и войти'}</span>
                    {!authBusy && <ArrowRight className="w-4 h-4" />}
                  </button>

                  <div className="flex items-center justify-between gap-2 pt-1 text-xs">
                    <button
                      type="button"
                      onClick={() => {
                        setAuthMode('register');
                        setAuthError('');
                        setAuthNotice('');
                      }}
                      className="inline-flex items-center gap-1 text-ink-muted hover:text-ink cursor-pointer"
                    >
                      <ArrowLeft className="w-3.5 h-3.5" />
                      <span>Изменить email</span>
                    </button>

                    <button
                      type="button"
                      disabled={resendCooldown > 0 || authBusy}
                      onClick={() => void handleResendCode()}
                      className="inline-flex items-center gap-1 text-accent-text hover:underline disabled:opacity-45 disabled:no-underline cursor-pointer"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                      <span>
                        {resendCooldown > 0
                          ? `Повторить (${resendCooldown} с)`
                          : 'Отправить повторно'}
                      </span>
                    </button>
                  </div>
                </>
              ) : (
                <>
                  {authMode === 'register' && (
                    <label className="block space-y-1.5 text-xs font-medium text-ink-secondary">
                      <span>Имя</span>
                      <input
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        required
                        className="w-full rounded-xl bg-input border border-line px-3.5 py-2.5 text-sm text-ink focus:outline-none focus:border-accent-border"
                      />
                    </label>
                  )}

                  <label className="block space-y-1.5 text-xs font-medium text-ink-secondary">
                    <span>Email</span>
                    <input
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      className="w-full rounded-xl bg-input border border-line px-3.5 py-2.5 text-sm text-ink focus:outline-none focus:border-accent-border"
                    />
                  </label>

                  <label className="block space-y-1.5 text-xs font-medium text-ink-secondary">
                    <span>Пароль</span>
                    <input
                      type="password"
                      required
                      minLength={6}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      className="w-full rounded-xl bg-input border border-line px-3.5 py-2.5 text-sm text-ink focus:outline-none focus:border-accent-border"
                    />
                  </label>

                  {authError && (
                    <div className="rounded-xl bg-rose-500/10 border border-rose-500/30 px-3 py-2 text-xs text-rose-500">
                      {authError}
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={authBusy}
                    className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-accent text-accent-ink py-3 text-sm font-bold hover:bg-accent-hover disabled:opacity-50 transition-all cursor-pointer"
                  >
                    <span>
                      {authBusy
                        ? 'Секунду...'
                        : authMode === 'register'
                          ? 'Зарегистрироваться'
                          : 'Войти'}
                    </span>
                    {!authBusy && <ArrowRight className="w-4 h-4" />}
                  </button>
                </>
              )}
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
