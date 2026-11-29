import React, { createContext, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { parseWithBestAvailableParser } from '../ai/parser';
import {
  createDefaultProfile,
  createEmptyTodayReport,
  createWelcomeMessages,
  getTodayISO,
  INITIAL_CUSTOM_FOODS,
  INITIAL_UI_PREFS,
  INITIAL_UNITS,
} from '../data/mockData';
import type {
  AiQuotaInfo,
  AuthUser,
  CalculatedTargets,
  ChatMessage,
  CustomFoodItem,
  DailyReport,
  MealEntry,
  MealSlot,
  NavigationTab,
  PendingParsedProposal,
  SyncStatus,
  UIPreferences,
  UnitPreferences,
  UserProfile,
  WorkoutEntry,
} from '../domain/types';
import {
  buildMealEntryFromParsed,
  buildWorkoutEntryFromParsed,
  calculateDailyTotals,
  calculateUserTargets,
  formatEnergy,
} from '../engine/calculations';
import { validateDailyReport, validateMealEntry, validateWorkoutEntry } from '../engine/validation';
import {
  apiFetchMe,
  apiFetchQuota,
  apiLoadState,
  apiLogin,
  apiLogout,
  apiRedeemProPromo,
  apiRegister,
  apiResendVerificationCode,
  apiSaveState,
  apiStartProCheckout,
  apiVerifyEmail,
  apiVerifyProPayment,
  getStoredAuthToken,
  setStoredAuthToken,
} from '../services/apiClient';

const STORAGE_KEY = 'fastfitness_app_v1';

interface PersistedState {
  profile: UserProfile;
  units: UnitPreferences;
  uiPrefs: UIPreferences;
  reports: DailyReport[];
  /** Legacy field kept optional for seamless migration into per-day chatMessages */
  messages?: ChatMessage[];
  customFoods: CustomFoodItem[];
}

function createCleanState(name?: string): PersistedState {
  const profile = createDefaultProfile(name);
  const todayRep = createEmptyTodayReport(profile.weightKg, getTodayISO());
  return {
    profile,
    units: INITIAL_UNITS,
    uiPrefs: INITIAL_UI_PREFS,
    reports: [todayRep],
    customFoods: INITIAL_CUSTOM_FOODS,
  };
}

function ensureTodayInReports(reports: DailyReport[], weightKg: number, todayISO: string): DailyReport[] {
  const normalized: DailyReport[] = reports.map((r) => ({
    ...r,
    title: r.date !== todayISO && r.title === 'Сегодня' ? `День ${r.date}` : r.title,
    chatMessages:
      Array.isArray(r.chatMessages) && r.chatMessages.length > 0
        ? r.chatMessages
        : r.date === todayISO
          ? createWelcomeMessages()
          : [],
  }));

  if (!normalized.some((r) => r.date === todayISO)) {
    normalized.unshift(createEmptyTodayReport(weightKg, todayISO));
  }

  return normalized.sort((a, b) => b.date.localeCompare(a.date));
}

function hydrateState(parsed: Partial<PersistedState> | null): PersistedState {
  const fresh = createCleanState();
  const today = getTodayISO();
  if (!parsed) return fresh;

  const profile = parsed.profile ?? fresh.profile;
  const legacyMessages =
    Array.isArray(parsed.messages) && parsed.messages.length > 0 ? parsed.messages : null;

  let reports: DailyReport[] =
    parsed.reports && parsed.reports.length > 0
      ? parsed.reports.map((r) => {
          const legacy = r as DailyReport & { aiNotes?: string };
          const mergedSummary =
            legacy.aiNotes && !r.summary.includes(legacy.aiNotes)
              ? [r.summary, legacy.aiNotes].filter(Boolean).join('\n\n')
              : r.summary ?? '';
          return {
            id: r.id,
            date: r.date,
            title: r.title,
            summary: mergedSummary,
            waterLiters: r.waterLiters ?? 0,
            bodyWeightKg: r.bodyWeightKg,
            meals: r.meals ?? [],
            workouts: r.workouts ?? [],
            chatMessages: Array.isArray(r.chatMessages) ? r.chatMessages : undefined,
            updatedAt: r.updatedAt ?? new Date().toISOString(),
          };
        })
      : fresh.reports;

  reports.sort((a, b) => b.date.localeCompare(a.date));

  // One-time migration: attach legacy global chat messages to the latest existing day
  const anyDayHasChat = reports.some((r) => r.chatMessages && r.chatMessages.length > 0);
  if (legacyMessages && !anyDayHasChat && reports.length > 0) {
    reports = reports.map((r, idx) => (idx === 0 ? { ...r, chatMessages: legacyMessages } : r));
  }

  // Always auto-create today's report in user's local timezone (with fresh chat if it's a brand-new day!)
  reports = ensureTodayInReports(reports, profile.weightKg, today);

  const customFoods = (parsed.customFoods ?? fresh.customFoods).filter(
    (f) => f.key !== 'custom_home_syrniki' && !f.name.toLowerCase().includes('домашние сырники'),
  );

  return {
    profile,
    units: parsed.units ?? fresh.units,
    uiPrefs: { ...fresh.uiPrefs, ...(parsed.uiPrefs ?? {}) },
    reports,
    customFoods,
  };
}

function loadLocalState(): PersistedState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      return hydrateState(JSON.parse(raw) as Partial<PersistedState>);
    }
  } catch {
    // ignore
  }
  return createCleanState();
}

function uid(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

interface RegisterResult {
  ok: boolean;
  requiresVerification?: boolean;
  email?: string;
  smtpConfigured?: boolean;
  devCode?: string;
  error?: string;
}

interface LoginResult {
  ok: boolean;
  needsVerification?: boolean;
  email?: string;
  error?: string;
}

interface AppContextValue {
  activeTab: NavigationTab;
  setActiveTab: (tab: NavigationTab) => void;
  selectedReportId: string;
  setSelectedReportId: (id: string) => void;
  mobileChatOpen: boolean;
  setMobileChatOpen: (open: boolean) => void;
  proModalOpen: boolean;
  setProModalOpen: (open: boolean) => void;

  todayISO: string;
  isPro: boolean;

  profile: UserProfile;
  updateProfile: (updater: (prev: UserProfile) => UserProfile) => void;
  units: UnitPreferences;
  updateUnits: (next: Partial<UnitPreferences>) => void;
  uiPrefs: UIPreferences;
  updateUIPrefs: (next: Partial<UIPreferences>) => void;
  toggleTheme: () => void;

  targets: CalculatedTargets;
  reports: DailyReport[];
  todayReport: DailyReport;
  selectedReport: DailyReport;
  activeChatReport: DailyReport;

  customFoods: CustomFoodItem[];
  addCustomFood: (food: Omit<CustomFoodItem, 'id' | 'key'>) => void;
  toggleFavoriteFood: (id: string) => void;
  deleteCustomFood: (id: string) => void;
  quickAddCustomFood: (reportId: string, foodId: string, slot?: MealSlot) => void;

  messages: ChatMessage[];
  isParsing: boolean;
  aiQuota: AiQuotaInfo | null;

  authUser: AuthUser | null;
  authLoading: boolean;
  syncStatus: SyncStatus;
  lastSyncedAt: string | null;
  registerAccount: (email: string, password: string, name: string) => Promise<RegisterResult>;
  verifyEmailAccount: (email: string, code: string) => Promise<{ ok: boolean; error?: string }>;
  resendVerificationCode: (email: string) => Promise<{
    ok: boolean;
    smtpConfigured?: boolean;
    devCode?: string;
    error?: string;
  }>;
  loginAccount: (email: string, password: string) => Promise<LoginResult>;
  logoutAccount: () => Promise<void>;
  startProCheckout: (paymentType?: 'AC' | 'PC') => Promise<{
    ok: boolean;
    alreadyPro?: boolean;
    confirmationUrl?: string;
    error?: string;
  }>;
  verifyProPayment: () => Promise<{ ok: boolean; paid: boolean; error?: string }>;
  redeemProPromo: (promoCode: string) => Promise<{ ok: boolean; error?: string }>;

  updateReport: (reportId: string, updater: (prev: DailyReport) => DailyReport) => void;
  addMeal: (reportId: string, meal: Omit<MealEntry, 'id'>) => void;
  updateMeal: (reportId: string, mealId: string, patch: Partial<MealEntry>) => void;
  deleteMeal: (reportId: string, mealId: string) => void;
  addWorkout: (reportId: string, workout: Omit<WorkoutEntry, 'id'>) => void;
  updateWorkout: (reportId: string, workoutId: string, patch: Partial<WorkoutEntry>) => void;
  deleteWorkout: (reportId: string, workoutId: string) => void;
  adjustWater: (reportId: string, deltaLiters: number) => void;
  createBlankReport: (dateISO: string) => DailyReport;

  sendAssistantMessage: (text: string, targetReportId?: string) => Promise<void>;
  confirmProposal: (
    messageId: string,
    meals: MealEntry[],
    workouts: WorkoutEntry[],
    waterLiters: number,
  ) => void;
  cancelProposal: (messageId: string) => void;
  openReportInHistory: (reportId: string) => void;
  clearAllData: () => void;
}

const AppStateContext = createContext<AppContextValue | null>(null);

export const AppStateProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [todayISO, setTodayISO] = useState<string>(() => getTodayISO());
  const [persisted, setPersisted] = useState<PersistedState>(() => loadLocalState());
  const [activeTab, setActiveTab] = useState<NavigationTab>('today');
  const [selectedReportId, setSelectedReportId] = useState<string>(() => {
    const initial = loadLocalState();
    const todayRep = initial.reports.find((r) => r.date === getTodayISO());
    return todayRep?.id ?? initial.reports[0]?.id ?? '';
  });
  const [mobileChatOpen, setMobileChatOpen] = useState(false);
  const [proModalOpen, setProModalOpen] = useState(false);
  const [isParsing, setIsParsing] = useState(false);

  const [aiQuota, setAiQuota] = useState<AiQuotaInfo | null>(null);
  const [authUser, setAuthUser] = useState<AuthUser | null>(null);
  const [authLoading, setAuthLoading] = useState<boolean>(() => Boolean(getStoredAuthToken()));
  const [syncStatus, setSyncStatus] = useState<SyncStatus>('guest');
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);
  const skipNextSyncRef = useRef(false);

  const isPro = Boolean(authUser?.isPro);

  // Automatically detect midnight rollover in user's local timezone (even if tab stays open!)
  useEffect(() => {
    const checkDateRollover = () => {
      const currentLocalDate = getTodayISO();
      setTodayISO((prev) => (prev !== currentLocalDate ? currentLocalDate : prev));
    };

    const intervalId = window.setInterval(checkDateRollover, 30_000);
    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        checkDateRollover();
        void apiFetchQuota(getTodayISO()).then((q) => {
          if (q) setAiQuota(q);
        });
      }
    };
    window.addEventListener('focus', checkDateRollover);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.clearInterval(intervalId);
      window.removeEventListener('focus', checkDateRollover);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, []);

  // Sync root theme class (dark / light)
  useEffect(() => {
    const root = document.documentElement;
    if (persisted.uiPrefs.theme === 'light') {
      root.classList.remove('dark');
      root.classList.add('light');
    } else {
      root.classList.remove('light');
      root.classList.add('dark');
    }
  }, [persisted.uiPrefs.theme]);

  // Whenever local calendar date rolls over to a new day:
  // 1. Automatically create today's day with a fresh AI chat (preserving yesterday's chat in history)
  // 2. Refresh server AI quota for the new local day so 15 requests reset together with the chat!
  useEffect(() => {
    setPersisted((prev) => {
      const alreadyExists = prev.reports.some((r) => r.date === todayISO);
      const nextReports = ensureTodayInReports(prev.reports, prev.profile.weightKg, todayISO);
      if (alreadyExists) {
        const prevToday = prev.reports.find((r) => r.date === todayISO);
        if (prevToday?.chatMessages && prevToday.chatMessages.length > 0) {
          return prev;
        }
      }
      return { ...prev, reports: nextReports };
    });

    setSelectedReportId((prevId) => {
      const newTodayId = `rep-${todayISO}`;
      // Auto-focus new day if user wasn't explicitly browsing a specific older day in History
      return activeTab === 'history' && prevId ? prevId : newTodayId;
    });

    void apiFetchQuota(todayISO).then((q) => {
      if (q) setAiQuota(q);
    });
  }, [todayISO]);

  // Sync root UI scale CSS variable
  useEffect(() => {
    document.documentElement.style.setProperty('--ui-scale', String(persisted.uiPrefs.scale));
  }, [persisted.uiPrefs.scale]);

  // Persist to localStorage
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(persisted));
    } catch {
      // ignore
    }
  }, [persisted]);

  // Restore session & fetch server-enforced AI quota aligned to local day
  useEffect(() => {
    let active = true;
    (async () => {
      const currentDay = getTodayISO();
      const token = getStoredAuthToken();
      if (!token) {
        const quota = await apiFetchQuota(currentDay);
        if (!active) return;
        if (quota) setAiQuota(quota);
        setSyncStatus('guest');
        setAuthLoading(false);
        return;
      }

      try {
        const me = await apiFetchMe();
        if (!active) return;
        if (me.ok && me.data?.user) {
          setAuthUser(me.data.user);
          const [loaded, quota] = await Promise.all([
            apiLoadState<Partial<PersistedState>>(),
            apiFetchQuota(currentDay),
          ]);
          if (!active) return;
          if (quota) setAiQuota(quota);

          if (loaded.ok && loaded.data?.found && loaded.data.state) {
            const hydrated = hydrateState(loaded.data.state);
            const cloudHadToday = Boolean(
              loaded.data.state.reports?.some((r) => r.date === currentDay),
            );
            // Only skip cloud sync if cloud already contained today's report
            skipNextSyncRef.current = cloudHadToday;
            setPersisted(hydrated);
            const todayRep = hydrated.reports.find((r) => r.date === currentDay) ?? hydrated.reports[0];
            setSelectedReportId(todayRep?.id ?? '');
            setLastSyncedAt(loaded.data.updatedAt);
          }
          setSyncStatus('synced');

          // Automatically verify pending payment when returning from YooMoney / YooKassa checkout
          const params = new URLSearchParams(window.location.search);
          if (params.get('pro_payment') === 'check') {
            params.delete('pro_payment');
            const cleanUrl = `${window.location.pathname}${params.toString() ? `?${params.toString()}` : ''}`;
            window.history.replaceState({}, '', cleanUrl);
            let checkRes = await apiVerifyProPayment();
            if (active && (!checkRes.ok || !checkRes.data?.paid)) {
              await new Promise((r) => window.setTimeout(r, 2500));
              if (active) checkRes = await apiVerifyProPayment();
            }
            if (active && checkRes.ok && checkRes.data?.paid && checkRes.data.user) {
              setAuthUser(checkRes.data.user);
              const nextQuota = await apiFetchQuota(currentDay);
              if (active && nextQuota) setAiQuota(nextQuota);
            }
            if (active) setProModalOpen(true);
          }
        } else if (me.status === 401) {
          setStoredAuthToken(null);
          setSyncStatus('guest');
        } else {
          setSyncStatus('offline');
        }
      } finally {
        if (active) setAuthLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  // Debounced cloud sync when signed in
  useEffect(() => {
    if (!authUser) return;
    if (skipNextSyncRef.current) {
      skipNextSyncRef.current = false;
      return;
    }

    setSyncStatus('syncing');
    const timer = setTimeout(async () => {
      const res = await apiSaveState(persisted);
      if (res.ok && res.data) {
        setSyncStatus('synced');
        setLastSyncedAt(res.data.updatedAt);
      } else {
        setSyncStatus('offline');
      }
    }, 700);

    return () => clearTimeout(timer);
  }, [persisted, authUser]);

  const targets = useMemo(() => calculateUserTargets(persisted.profile), [persisted.profile]);

  const todayReport = useMemo(() => {
    const found = persisted.reports.find((r) => r.date === todayISO);
    return found ?? persisted.reports[0];
  }, [persisted.reports, todayISO]);

  const selectedReport = useMemo(() => {
    return persisted.reports.find((r) => r.id === selectedReportId) ?? todayReport;
  }, [persisted.reports, selectedReportId, todayReport]);

  // Active chat belongs to the selected day when in History, otherwise Today
  const activeChatReport = activeTab === 'history' ? selectedReport : todayReport;

  const messages = useMemo(() => {
    const list = activeChatReport?.chatMessages;
    if (Array.isArray(list) && list.length > 0) return list;
    return activeChatReport?.date === todayISO ? createWelcomeMessages() : [];
  }, [activeChatReport, todayISO]);

  const updateProfile = (updater: (prev: UserProfile) => UserProfile) => {
    setPersisted((prev) => ({ ...prev, profile: updater(prev.profile) }));
  };

  const updateUnits = (next: Partial<UnitPreferences>) => {
    setPersisted((prev) => ({ ...prev, units: { ...prev.units, ...next } }));
  };

  const updateUIPrefs = (next: Partial<UIPreferences>) => {
    setPersisted((prev) => ({ ...prev, uiPrefs: { ...prev.uiPrefs, ...next } }));
  };

  const toggleTheme = () => {
    setPersisted((prev) => ({
      ...prev,
      uiPrefs: {
        ...prev.uiPrefs,
        theme: prev.uiPrefs.theme === 'dark' ? 'light' : 'dark',
      },
    }));
  };

  const updateReport = (reportId: string, updater: (prev: DailyReport) => DailyReport) => {
    setPersisted((prev) => ({
      ...prev,
      reports: prev.reports.map((r) =>
        r.id === reportId ? { ...updater(r), updatedAt: new Date().toISOString() } : r,
      ),
    }));
  };

  const addMeal = (reportId: string, meal: Omit<MealEntry, 'id'>) => {
    updateReport(reportId, (r) => ({
      ...r,
      meals: [...r.meals, { ...meal, id: uid('m') }],
    }));
  };

  const updateMeal = (reportId: string, mealId: string, patch: Partial<MealEntry>) => {
    updateReport(reportId, (r) => ({
      ...r,
      meals: r.meals.map((m) =>
        m.id === mealId
          ? { ...m, ...patch, source: m.source === 'ai' ? 'ai_edited' : m.source }
          : m,
      ),
    }));
  };

  const deleteMeal = (reportId: string, mealId: string) => {
    updateReport(reportId, (r) => ({
      ...r,
      meals: r.meals.filter((m) => m.id !== mealId),
    }));
  };

  const addWorkout = (reportId: string, workout: Omit<WorkoutEntry, 'id'>) => {
    updateReport(reportId, (r) => ({
      ...r,
      workouts: [...r.workouts, { ...workout, id: uid('w') }],
    }));
  };

  const updateWorkout = (reportId: string, workoutId: string, patch: Partial<WorkoutEntry>) => {
    updateReport(reportId, (r) => ({
      ...r,
      workouts: r.workouts.map((w) =>
        w.id === workoutId
          ? { ...w, ...patch, source: w.source === 'ai' ? 'ai_edited' : w.source }
          : w,
      ),
    }));
  };

  const deleteWorkout = (reportId: string, workoutId: string) => {
    updateReport(reportId, (r) => ({
      ...r,
      workouts: r.workouts.filter((w) => w.id !== workoutId),
    }));
  };

  const adjustWater = (reportId: string, deltaLiters: number) => {
    updateReport(reportId, (r) => ({
      ...r,
      waterLiters: Number(Math.max(0, Math.min(8, r.waterLiters + deltaLiters)).toFixed(2)),
    }));
  };

  const createBlankReport = (dateISO: string): DailyReport => {
    const existing = persisted.reports.find((r) => r.date === dateISO);
    if (existing) {
      setSelectedReportId(existing.id);
      return existing;
    }
    const created: DailyReport = {
      id: `rep-${dateISO}`,
      date: dateISO,
      title: dateISO === todayISO ? 'Сегодня' : `День ${dateISO}`,
      summary: '',
      waterLiters: 0,
      bodyWeightKg: persisted.profile.weightKg,
      meals: [],
      workouts: [],
      chatMessages: createWelcomeMessages(),
      updatedAt: new Date().toISOString(),
    };
    setPersisted((prev) => ({
      ...prev,
      reports: [created, ...prev.reports].sort((a, b) => b.date.localeCompare(a.date)),
    }));
    setSelectedReportId(created.id);
    return created;
  };

  const addCustomFood = (food: Omit<CustomFoodItem, 'id' | 'key'>) => {
    const id = uid('cf');
    const key = `custom_${id}`;
    setPersisted((prev) => ({
      ...prev,
      customFoods: [{ ...food, id, key }, ...prev.customFoods],
    }));
  };

  const toggleFavoriteFood = (id: string) => {
    setPersisted((prev) => ({
      ...prev,
      customFoods: prev.customFoods.map((f) =>
        f.id === id ? { ...f, isFavorite: !f.isFavorite } : f,
      ),
    }));
  };

  const deleteCustomFood = (id: string) => {
    setPersisted((prev) => ({
      ...prev,
      customFoods: prev.customFoods.filter((f) => f.id !== id),
    }));
  };

  const quickAddCustomFood = (reportId: string, foodId: string, slot?: MealSlot) => {
    const item = persisted.customFoods.find((f) => f.id === foodId);
    if (!item) return;
    const ratio = item.defaultGrams / 100;
    const hour = new Date().getHours();
    const inferredSlot: MealSlot =
      slot ?? (hour < 11 ? 'breakfast' : hour < 16 ? 'lunch' : hour < 21 ? 'dinner' : 'snack');

    addMeal(reportId, {
      slot: inferredSlot,
      title: item.name,
      details: `${item.defaultGrams} г`,
      grams: item.defaultGrams,
      calories: Math.round(item.kcalPer100g * ratio),
      protein: Math.round(item.proteinPer100g * ratio),
      fat: Math.round(item.fatPer100g * ratio),
      carbs: Math.round(item.carbsPer100g * ratio),
      source: 'manual',
      tags: item.tags,
      time: new Date().toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' }),
    });
  };

  const registerAccount = async (
    email: string,
    password: string,
    name: string,
  ): Promise<RegisterResult> => {
    const res = await apiRegister(email, password, name);
    if (!res.ok || !res.data) {
      return { ok: false, error: res.error || 'Не удалось создать аккаунт.' };
    }
    return {
      ok: true,
      requiresVerification: res.data.requiresVerification,
      email: res.data.email,
      smtpConfigured: res.data.smtpConfigured,
      devCode: res.data.devCode,
    };
  };

  const verifyEmailAccount = async (email: string, code: string) => {
    const res = await apiVerifyEmail(email, code);
    if (!res.ok || !res.data) {
      return { ok: false, error: res.error || 'Неверный код подтверждения.' };
    }
    setStoredAuthToken(res.data.token);
    setAuthUser(res.data.user);

    const fresh = createCleanState(res.data.user.name);
    const nextState: PersistedState = {
      ...fresh,
      uiPrefs: {
        ...fresh.uiPrefs,
        theme: persisted.uiPrefs.theme,
        scale: persisted.uiPrefs.scale,
      },
    };
    skipNextSyncRef.current = true;
    setPersisted(nextState);
    setSelectedReportId(nextState.reports[0]?.id ?? '');

    const saveRes = await apiSaveState(nextState);
    if (saveRes.ok && saveRes.data) {
      setSyncStatus('synced');
      setLastSyncedAt(saveRes.data.updatedAt);
    }
    const quota = await apiFetchQuota(getTodayISO());
    if (quota) setAiQuota(quota);
    return { ok: true };
  };

  const resendVerificationCode = async (email: string) => {
    const res = await apiResendVerificationCode(email);
    if (!res.ok || !res.data) {
      return { ok: false, error: res.error || 'Не удалось отправить код повторно.' };
    }
    return {
      ok: true,
      smtpConfigured: res.data.smtpConfigured,
      devCode: res.data.devCode,
    };
  };

  const loginAccount = async (email: string, password: string): Promise<LoginResult> => {
    const res = await apiLogin(email, password);
    if (!res.ok || !res.data) {
      if (res.status === 403 && res.raw?.needsVerification) {
        return {
          ok: false,
          needsVerification: true,
          email: typeof res.raw.email === 'string' ? res.raw.email : email,
          error: res.error || 'Подтвердите email кодом из письма.',
        };
      }
      return { ok: false, error: res.error || 'Неверный email или пароль.' };
    }
    setStoredAuthToken(res.data.token);
    setAuthUser(res.data.user);

    const currentDay = getTodayISO();
    const loaded = await apiLoadState<Partial<PersistedState>>();
    if (loaded.ok && loaded.data?.found && loaded.data.state) {
      const hydrated = hydrateState(loaded.data.state);
      const cloudHadToday = Boolean(loaded.data.state.reports?.some((r) => r.date === currentDay));
      skipNextSyncRef.current = cloudHadToday;
      setPersisted(hydrated);
      const todayRep = hydrated.reports.find((r) => r.date === currentDay) ?? hydrated.reports[0];
      setSelectedReportId(todayRep?.id ?? '');
      setLastSyncedAt(loaded.data.updatedAt);
    } else {
      const fresh = createCleanState(res.data.user.name);
      skipNextSyncRef.current = true;
      setPersisted(fresh);
      setSelectedReportId(fresh.reports[0]?.id ?? '');
      const saveRes = await apiSaveState(fresh);
      if (saveRes.ok && saveRes.data) setLastSyncedAt(saveRes.data.updatedAt);
    }
    setSyncStatus('synced');
    const quota = await apiFetchQuota(currentDay);
    if (quota) setAiQuota(quota);
    return { ok: true };
  };

  const logoutAccount = async () => {
    await apiLogout();
    setStoredAuthToken(null);
    setAuthUser(null);
    setProModalOpen(false);
    setSyncStatus('guest');
    setLastSyncedAt(null);
  };

  const startProCheckout = async (paymentType: 'AC' | 'PC' = 'AC') => {
    const res = await apiStartProCheckout(paymentType);
    if (!res.ok || !res.data) {
      return { ok: false, error: res.error || 'Не удалось создать платёж.' };
    }
    if (res.data.alreadyPro && res.data.user) {
      setAuthUser(res.data.user);
      const quota = await apiFetchQuota(getTodayISO());
      if (quota) setAiQuota(quota);
      return { ok: true, alreadyPro: true };
    }
    return {
      ok: true,
      confirmationUrl: res.data.confirmationUrl,
    };
  };

  const verifyProPayment = async () => {
    const res = await apiVerifyProPayment();
    if (!res.ok || !res.data) {
      return { ok: false, paid: false, error: res.error || 'Не удалось проверить статус оплаты.' };
    }
    if (res.data.paid && res.data.user) {
      setAuthUser(res.data.user);
      const quota = await apiFetchQuota(getTodayISO());
      if (quota) setAiQuota(quota);
    }
    return { ok: true, paid: Boolean(res.data.paid) };
  };

  const redeemProPromo = async (promoCode: string) => {
    const res = await apiRedeemProPromo(promoCode);
    if (!res.ok || !res.data?.user) {
      return { ok: false, error: res.error || 'Неверный промокод.' };
    }
    setAuthUser(res.data.user);
    const quota = await apiFetchQuota(getTodayISO());
    if (quota) setAiQuota(quota);
    return { ok: true };
  };

  const openReportInHistory = (reportId: string) => {
    setSelectedReportId(reportId);
    setActiveTab('history');
  };

  const confirmProposal = (
    messageId: string,
    confirmedMeals: MealEntry[],
    confirmedWorkouts: WorkoutEntry[],
    waterLiters: number,
  ) => {
    const ownerReport = persisted.reports.find((r) =>
      (r.chatMessages ?? []).some((m) => m.id === messageId),
    );
    const msg = ownerReport?.chatMessages?.find((m) => m.id === messageId);
    const proposal = msg?.pendingProposal;
    if (!ownerReport || !proposal || proposal.status !== 'pending') return;

    const targetReport =
      persisted.reports.find((r) => r.id === proposal.targetReportId) ?? ownerReport;

    const nextReportData: DailyReport = {
      ...targetReport,
      meals: [...targetReport.meals, ...confirmedMeals],
      workouts: [...targetReport.workouts, ...confirmedWorkouts],
      waterLiters: Number((targetReport.waterLiters + waterLiters).toFixed(2)),
      updatedAt: new Date().toISOString(),
    };

    const kcalAdded = confirmedMeals.reduce((s, m) => s + m.calories, 0);
    const kcalBurned = confirmedWorkouts.reduce((s, w) => s + w.caloriesBurned, 0);
    const nextTotals = calculateDailyTotals(nextReportData, targets);

    const balanceVal = isPro ? nextTotals.adjustedRemainingCalories : nextTotals.remainingCalories;
    const balanceNote =
      balanceVal >= 0
        ? `До дневной нормы${isPro && nextTotals.caloriesBurned > 0 ? ' (с учётом тренировок)' : ''} осталось ${formatEnergy(balanceVal, persisted.units)}.`
        : `Дневная норма превышена на ${formatEnergy(Math.abs(balanceVal), persisted.units)}.`;

    const patchChatMsg = (m: ChatMessage): ChatMessage =>
      m.id === messageId
        ? {
            ...m,
            text: `Записано в дневник. ${balanceNote}`,
            reportLinkId: nextReportData.id,
            reportFileLabel: `ОТЧЁТ_${nextReportData.date.split('-').reverse().join('_')}.MD`,
            parsedSummary: {
              mealsAdded: confirmedMeals.length,
              workoutsAdded: confirmedWorkouts.length,
              waterAddedLiters: waterLiters || undefined,
              caloriesAdded: kcalAdded || undefined,
              caloriesBurned: kcalBurned || undefined,
            },
            pendingProposal: {
              ...proposal,
              meals: confirmedMeals,
              workouts: confirmedWorkouts,
              waterLiters,
              status: 'confirmed',
            },
          }
        : m;

    setPersisted((prev) => ({
      ...prev,
      reports: prev.reports.map((r) => {
        if (r.id === targetReport.id && r.id === ownerReport.id) {
          return {
            ...nextReportData,
            chatMessages: (r.chatMessages ?? []).map(patchChatMsg),
          };
        }
        if (r.id === targetReport.id) return nextReportData;
        if (r.id === ownerReport.id) {
          return {
            ...r,
            chatMessages: (r.chatMessages ?? []).map(patchChatMsg),
            updatedAt: new Date().toISOString(),
          };
        }
        return r;
      }),
    }));
  };

  const cancelProposal = (messageId: string) => {
    setPersisted((prev) => ({
      ...prev,
      reports: prev.reports.map((r) => {
        if (!(r.chatMessages ?? []).some((m) => m.id === messageId)) return r;
        return {
          ...r,
          chatMessages: (r.chatMessages ?? []).map((m) =>
            m.id === messageId && m.pendingProposal
              ? {
                  ...m,
                  text: 'Запись отменена.',
                  pendingProposal: { ...m.pendingProposal, status: 'cancelled' },
                }
              : m,
          ),
        };
      }),
    }));
  };

  const sendAssistantMessage = async (text: string, explicitTargetReportId?: string) => {
    const clean = text.trim();
    if (!clean) return;

    // Ensure local date is completely up-to-date before sending
    const currentLocalDate = getTodayISO();
    if (currentLocalDate !== todayISO) {
      setTodayISO(currentLocalDate);
    }

    const targetId =
      explicitTargetReportId ||
      (activeTab === 'history' ? selectedReport.id : todayReport.id);
    const targetReport = persisted.reports.find((r) => r.id === targetId) ?? todayReport;
    const nowTime = new Date().toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' });

    const userMsg: ChatMessage = {
      id: uid('msg-u'),
      role: 'user',
      text: clean,
      timestamp: nowTime,
    };

    const appendToDayChat = (
      prev: PersistedState,
      dayId: string,
      newMsg: ChatMessage,
      patchedReport?: DailyReport | null,
    ): PersistedState => ({
      ...prev,
      reports: prev.reports.map((r) => {
        if (r.id !== dayId) return r;
        const base = patchedReport && patchedReport.id === dayId ? patchedReport : r;
        const existingChat =
          Array.isArray(r.chatMessages) && r.chatMessages.length > 0
            ? r.chatMessages
            : r.date === currentLocalDate
              ? createWelcomeMessages()
              : [];
        return {
          ...base,
          chatMessages: [...existingChat, newMsg],
          updatedAt: new Date().toISOString(),
        };
      }),
    });

    setPersisted((prev) => appendToDayChat(prev, targetReport.id, userMsg));

    setIsParsing(true);
    try {
      const currentTotals = calculateDailyTotals(targetReport, targets);
      const { output: parsed, limitReached, rateLimited, quota } =
        await parseWithBestAvailableParser({
          text: clean,
          customFoods: persisted.customFoods,
          restrictions: [
            ...persisted.profile.restrictions.dietary,
            ...persisted.profile.restrictions.physical,
          ],
          clientDate: currentLocalDate,
          dailyContext: {
            date: targetReport.date,
            goalLabel: persisted.profile.goalLabel,
            caloriesIn: currentTotals.caloriesIn,
            targetCalories: isPro ? currentTotals.adjustedTargetCalories : targets.calories,
            remainingCalories: isPro
              ? currentTotals.adjustedRemainingCalories
              : currentTotals.remainingCalories,
            proteinIn: currentTotals.protein,
            targetProtein: targets.protein,
            fatIn: currentTotals.fat,
            targetFat: targets.fat,
            carbsIn: currentTotals.carbs,
            targetCarbs: targets.carbs,
            waterLiters: currentTotals.waterLiters,
            targetWaterLiters: targets.waterLiters,
            alreadyEaten: targetReport.meals.map((m) => m.title),
            customNote: persisted.profile.restrictions.customNote,
          },
        });

      if (quota) setAiQuota(quota);

      let assistantMsg: ChatMessage;
      let updatedReport: DailyReport | null = null;

      const limitHint = limitReached
        ? ' (Дневной лимит 15 запросов исчерпан — сработал встроенный бесплатный разбор. Сбросится в 00:00 или безлимит в PRO.)'
        : rateLimited
          ? ' (Вы пишете слишком быстро — сработал встроенный разбор.)'
          : '';

      if (parsed.intent === 'log_entries') {
        const newMeals = parsed.foods.map((f) =>
          buildMealEntryFromParsed(f, uid('m-ai'), persisted.customFoods),
        );
        const newWorkouts = parsed.workouts.map((w) =>
          buildWorkoutEntryFromParsed(w, persisted.profile.weightKg, uid('w-ai')),
        );
        const addedWater = parsed.water?.liters ?? 0;

        const entryWarnings = [
          ...newMeals.flatMap((m) => validateMealEntry(m, persisted.profile)),
          ...newWorkouts.flatMap((w) => validateWorkoutEntry(w, persisted.profile)),
        ];

        if (persisted.uiPrefs.confirmAiBeforeSave) {
          const proposal: PendingParsedProposal = {
            id: uid('prop'),
            targetReportId: targetReport.id,
            meals: newMeals,
            workouts: newWorkouts,
            waterLiters: addedWater,
            status: 'pending',
          };

          assistantMsg = {
            id: uid('msg-a'),
            role: 'assistant',
            text: `Нашёл позиции и посчитал КБЖУ. Проверьте порции и подтвердите запись:${limitHint}`,
            timestamp: nowTime,
            warnings: entryWarnings.length > 0 ? entryWarnings : undefined,
            pendingProposal: proposal,
          };
        } else {
          updatedReport = {
            ...targetReport,
            meals: [...targetReport.meals, ...newMeals],
            workouts: [...targetReport.workouts, ...newWorkouts],
            waterLiters: Number((targetReport.waterLiters + addedWater).toFixed(2)),
            updatedAt: new Date().toISOString(),
          };

          const kcalAdded = newMeals.reduce((sum, m) => sum + m.calories, 0);
          const kcalBurned = newWorkouts.reduce((sum, w) => sum + w.caloriesBurned, 0);
          const nextTotals = calculateDailyTotals(updatedReport, targets);

          const parts: string[] = [];
          if (newMeals.length > 0) {
            parts.push(
              `питание (${newMeals.map((m) => m.title).join(', ')}) — +${formatEnergy(kcalAdded, persisted.units)}`,
            );
          }
          if (newWorkouts.length > 0) {
            parts.push(
              `активность (${newWorkouts.map((w) => `${w.title}, ${w.durationMin} мин`).join(', ')}) — расход ${formatEnergy(kcalBurned, persisted.units)}`,
            );
          }
          if (addedWater > 0) {
            parts.push(`вода +${addedWater} л`);
          }

          const remVal = isPro ? nextTotals.adjustedRemainingCalories : nextTotals.remainingCalories;
          const balanceNote =
            remVal >= 0
              ? `До дневной нормы осталось ${formatEnergy(remVal, persisted.units)}.`
              : `Дневная норма превышена на ${formatEnergy(Math.abs(remVal), persisted.units)}.`;

          assistantMsg = {
            id: uid('msg-a'),
            role: 'assistant',
            text: `Готово! Добавил ${parts.join('; ')}. ${balanceNote}${limitHint}`,
            timestamp: nowTime,
            reportLinkId: updatedReport.id,
            reportFileLabel: `ОТЧЁТ_${updatedReport.date.split('-').reverse().join('_')}.MD`,
            parsedSummary: {
              mealsAdded: newMeals.length,
              workoutsAdded: newWorkouts.length,
              waterAddedLiters: addedWater || undefined,
              caloriesAdded: kcalAdded || undefined,
              caloriesBurned: kcalBurned || undefined,
            },
            warnings: entryWarnings.length > 0 ? entryWarnings : undefined,
          };
        }
      } else if (parsed.intent === 'create_report_draft') {
        const totals = calculateDailyTotals(targetReport, targets);
        const reportIssues = validateDailyReport(targetReport, persisted.profile);
        const draftSummary = `Сводка за ${targetReport.date}: потреблено ${formatEnergy(totals.caloriesIn, persisted.units)} из ${formatEnergy(targets.calories, persisted.units)} (${totals.calorieProgressPct}%), Б ${totals.protein}г / Ж ${totals.fat}г / У ${totals.carbs}г, вода ${totals.waterLiters} л. Тренировки: ${totals.workoutMinutes} мин (−${formatEnergy(totals.caloriesBurned, persisted.units)}).`;

        updatedReport = {
          ...targetReport,
          summary: draftSummary,
          updatedAt: new Date().toISOString(),
        };

        assistantMsg = {
          id: uid('msg-a'),
          role: 'assistant',
          text: `Сводка за ${targetReport.date} обновлена. Вы можете открыть её в разделе «История».${limitHint}`,
          timestamp: nowTime,
          reportLinkId: updatedReport.id,
          reportFileLabel: `ОТЧЁТ_${updatedReport.date.split('-').reverse().join('_')}.MD`,
          warnings: reportIssues.length > 0 ? reportIssues.slice(0, 3) : undefined,
        };
      } else if (parsed.intent === 'advice') {
        if (parsed.reply) {
          assistantMsg = {
            id: uid('msg-a'),
            role: 'assistant',
            text: `${parsed.reply}${limitHint}`,
            timestamp: nowTime,
          };
        } else {
          const totals = calculateDailyTotals(targetReport, targets);
          const dairyRestricted = persisted.profile.restrictions.dietary.some((d) =>
            d.toLowerCase().includes('лактоз'),
          );
          const vegRestricted = persisted.profile.restrictions.dietary.some(
            (d) => d.toLowerCase().includes('вегет') || d.toLowerCase().includes('без мяс'),
          );

          const ideas: string[] = [];
          if (!vegRestricted) {
            ideas.push('• Запечённая куриная грудка или индейка (160–180 г) с овощным салатом (~320–360 ккал, много белка)');
            ideas.push('• Тунец или запечённый лосось (150 г) со свежими овощами (~280–390 ккал)');
          } else {
            ideas.push('• Тофу (180 г) с тушёными овощами и зеленью (~240 ккал)');
            ideas.push('• Чечевица отварная (180 г) с овощным салатом и авокадо (~360 ккал)');
          }
          if (!dairyRestricted) {
            ideas.push('• Творог 5% (180 г) с ягодами или греческий йогурт (~260 ккал)');
          } else {
            ideas.push('• Омлет из 2–3 яиц с зеленью и овощами (~280 ккал)');
          }

          const remVal = isPro ? totals.adjustedRemainingCalories : totals.remainingCalories;
          const remText =
            remVal >= 0
              ? `В запасе на сегодня ещё ${formatEnergy(remVal, persisted.units)}`
              : `Дневная норма уже закрыта (выбирайте максимально лёгкий вариант)`;

          assistantMsg = {
            id: uid('msg-a'),
            role: 'assistant',
            text: `Вот несколько подходящих вариантов (${remText}):\n${ideas.join('\n')}${limitHint}`,
            timestamp: nowTime,
          };
        }
      } else if (parsed.reply) {
        assistantMsg = {
          id: uid('msg-a'),
          role: 'assistant',
          text: `${parsed.reply}${limitHint}`,
          timestamp: nowTime,
        };
      } else {
        assistantMsg = {
          id: uid('msg-a'),
          role: 'assistant',
          text: 'Не совсем понял запись. Попробуйте указать блюдо или активность чуть конкретнее, например: «Завтрак: 200 г овсянки с бананом», «Пробежал 3 км и выпил 0.5 л воды» или «Собери сводку за день».',
          timestamp: nowTime,
        };
      }

      setPersisted((prev) => appendToDayChat(prev, targetReport.id, assistantMsg, updatedReport));
    } finally {
      setIsParsing(false);
    }
  };

  const clearAllData = () => {
    const clean = createCleanState(authUser?.name ?? persisted.profile.name);
    setPersisted(clean);
    setSelectedReportId(clean.reports[0].id);
  };

  const value: AppContextValue = {
    activeTab,
    setActiveTab,
    selectedReportId,
    setSelectedReportId,
    mobileChatOpen,
    setMobileChatOpen,
    proModalOpen,
    setProModalOpen,
    todayISO,
    isPro,
    profile: persisted.profile,
    updateProfile,
    units: persisted.units,
    updateUnits,
    uiPrefs: persisted.uiPrefs,
    updateUIPrefs,
    toggleTheme,
    targets,
    reports: persisted.reports,
    todayReport,
    selectedReport,
    activeChatReport,
    customFoods: persisted.customFoods,
    addCustomFood,
    toggleFavoriteFood,
    deleteCustomFood,
    quickAddCustomFood,
    messages,
    isParsing,
    aiQuota,
    authUser,
    authLoading,
    syncStatus,
    lastSyncedAt,
    registerAccount,
    verifyEmailAccount,
    resendVerificationCode,
    loginAccount,
    logoutAccount,
    startProCheckout,
    verifyProPayment,
    redeemProPromo,
    updateReport,
    addMeal,
    updateMeal,
    deleteMeal,
    addWorkout,
    updateWorkout,
    deleteWorkout,
    adjustWater,
    createBlankReport,
    sendAssistantMessage,
    confirmProposal,
    cancelProposal,
    openReportInHistory,
    clearAllData,
  };

  return <AppStateContext.Provider value={value}>{children}</AppStateContext.Provider>;
};

export function useAppState(): AppContextValue {
  const ctx = useContext(AppStateContext);
  if (!ctx) throw new Error('useAppState must be used within AppStateProvider');
  return ctx;
}
