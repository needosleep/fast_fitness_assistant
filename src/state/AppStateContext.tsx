import React, { createContext, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { parseWithBestAvailableParser } from '../ai/parser';
import {
  createDefaultProfile,
  createEmptyTodayReport,
  createSampleReports,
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
  apiRegister,
  apiSaveState,
  getStoredAuthToken,
  setStoredAuthToken,
} from '../services/apiClient';

const STORAGE_KEY = 'fastfitness_app_v1';

interface PersistedState {
  profile: UserProfile;
  units: UnitPreferences;
  uiPrefs: UIPreferences;
  reports: DailyReport[];
  messages: ChatMessage[];
  customFoods: CustomFoodItem[];
}

function createCleanState(name?: string): PersistedState {
  const profile = createDefaultProfile(name);
  const todayRep = createEmptyTodayReport(profile.weightKg);
  return {
    profile,
    units: INITIAL_UNITS,
    uiPrefs: INITIAL_UI_PREFS,
    reports: [todayRep],
    messages: createWelcomeMessages(),
    customFoods: INITIAL_CUSTOM_FOODS,
  };
}

function hydrateState(parsed: Partial<PersistedState> | null): PersistedState {
  const fresh = createCleanState();
  if (!parsed) return fresh;
  const reports =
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
            updatedAt: r.updatedAt ?? new Date().toISOString(),
          };
        })
      : fresh.reports;
  const customFoods = (parsed.customFoods ?? fresh.customFoods).filter(
    (f) => f.key !== 'custom_home_syrniki' && !f.name.toLowerCase().includes('домашние сырники'),
  );
  return {
    profile: parsed.profile ?? fresh.profile,
    units: parsed.units ?? fresh.units,
    uiPrefs: { ...fresh.uiPrefs, ...(parsed.uiPrefs ?? {}) },
    reports,
    messages: parsed.messages && parsed.messages.length > 0 ? parsed.messages : fresh.messages,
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

interface AppContextValue {
  activeTab: NavigationTab;
  setActiveTab: (tab: NavigationTab) => void;
  selectedReportId: string;
  setSelectedReportId: (id: string) => void;
  mobileChatOpen: boolean;
  setMobileChatOpen: (open: boolean) => void;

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
  registerAccount: (
    email: string,
    password: string,
    name: string,
  ) => Promise<{ ok: boolean; error?: string }>;
  loginAccount: (email: string, password: string) => Promise<{ ok: boolean; error?: string }>;
  logoutAccount: () => Promise<void>;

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
  loadSampleData: () => void;
  clearAllData: () => void;
}

const AppStateContext = createContext<AppContextValue | null>(null);

export const AppStateProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [persisted, setPersisted] = useState<PersistedState>(() => loadLocalState());
  const [activeTab, setActiveTab] = useState<NavigationTab>('today');
  const [selectedReportId, setSelectedReportId] = useState<string>(
    () => persisted.reports[0]?.id ?? '',
  );
  const [mobileChatOpen, setMobileChatOpen] = useState(false);
  const [isParsing, setIsParsing] = useState(false);

  const [aiQuota, setAiQuota] = useState<AiQuotaInfo | null>(null);
  const [authUser, setAuthUser] = useState<AuthUser | null>(null);
  const [authLoading, setAuthLoading] = useState<boolean>(() => Boolean(getStoredAuthToken()));
  const [syncStatus, setSyncStatus] = useState<SyncStatus>('guest');
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);
  const skipNextSyncRef = useRef(false);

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

  // Ensure a report for today always exists (even if user opens app on a new calendar day)
  const todayISO = getTodayISO();
  useEffect(() => {
    setPersisted((prev) => {
      if (prev.reports.some((r) => r.date === todayISO)) return prev;
      const freshToday = createEmptyTodayReport(prev.profile.weightKg);
      return {
        ...prev,
        reports: [freshToday, ...prev.reports].sort((a, b) => b.date.localeCompare(a.date)),
      };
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

  // Restore session & fetch server-enforced AI quota
  useEffect(() => {
    let active = true;
    (async () => {
      const quota = await apiFetchQuota();
      if (!active) return;
      if (quota) setAiQuota(quota);

      const token = getStoredAuthToken();
      if (!token) {
        setSyncStatus('guest');
        setAuthLoading(false);
        return;
      }

      try {
        const me = await apiFetchMe();
        if (!active) return;
        if (me.ok && me.data?.user) {
          setAuthUser(me.data.user);
          const loaded = await apiLoadState<Partial<PersistedState>>();
          if (!active) return;
          if (loaded.ok && loaded.data?.found && loaded.data.state) {
            skipNextSyncRef.current = true;
            const hydrated = hydrateState(loaded.data.state);
            setPersisted(hydrated);
            setSelectedReportId(hydrated.reports[0]?.id ?? '');
            setLastSyncedAt(loaded.data.updatedAt);
          }
          setSyncStatus('synced');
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
      title: `День ${dateISO}`,
      summary: '',
      waterLiters: 0,
      bodyWeightKg: persisted.profile.weightKg,
      meals: [],
      workouts: [],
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

  const registerAccount = async (email: string, password: string, name: string) => {
    const res = await apiRegister(email, password, name);
    if (!res.ok || !res.data) {
      return { ok: false, error: res.error || 'Не удалось создать аккаунт.' };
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
    const quota = await apiFetchQuota();
    if (quota) setAiQuota(quota);
    return { ok: true };
  };

  const loginAccount = async (email: string, password: string) => {
    const res = await apiLogin(email, password);
    if (!res.ok || !res.data) {
      return { ok: false, error: res.error || 'Неверный email или пароль.' };
    }
    setStoredAuthToken(res.data.token);
    setAuthUser(res.data.user);

    const loaded = await apiLoadState<Partial<PersistedState>>();
    if (loaded.ok && loaded.data?.found && loaded.data.state) {
      skipNextSyncRef.current = true;
      const hydrated = hydrateState(loaded.data.state);
      setPersisted(hydrated);
      setSelectedReportId(hydrated.reports[0]?.id ?? '');
      setLastSyncedAt(loaded.data.updatedAt);
    } else {
      const saveRes = await apiSaveState(persisted);
      if (saveRes.ok && saveRes.data) setLastSyncedAt(saveRes.data.updatedAt);
    }
    setSyncStatus('synced');
    const quota = await apiFetchQuota();
    if (quota) setAiQuota(quota);
    return { ok: true };
  };

  const logoutAccount = async () => {
    await apiLogout();
    setStoredAuthToken(null);
    setAuthUser(null);
    setSyncStatus('guest');
    setLastSyncedAt(null);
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
    const msg = persisted.messages.find((m) => m.id === messageId);
    const proposal = msg?.pendingProposal;
    if (!proposal || proposal.status !== 'pending') return;

    const targetReport =
      persisted.reports.find((r) => r.id === proposal.targetReportId) ?? todayReport;

    const updatedReport: DailyReport = {
      ...targetReport,
      meals: [...targetReport.meals, ...confirmedMeals],
      workouts: [...targetReport.workouts, ...confirmedWorkouts],
      waterLiters: Number((targetReport.waterLiters + waterLiters).toFixed(2)),
      updatedAt: new Date().toISOString(),
    };

    const kcalAdded = confirmedMeals.reduce((s, m) => s + m.calories, 0);
    const kcalBurned = confirmedWorkouts.reduce((s, w) => s + w.caloriesBurned, 0);
    const nextTotals = calculateDailyTotals(updatedReport, targets);

    const balanceNote =
      nextTotals.remainingCalories >= 0
        ? `До дневной нормы осталось ${formatEnergy(nextTotals.remainingCalories, persisted.units)}.`
        : `Дневная норма превышена на ${formatEnergy(Math.abs(nextTotals.remainingCalories), persisted.units)}.`;

    setPersisted((prev) => ({
      ...prev,
      reports: prev.reports.map((r) => (r.id === updatedReport.id ? updatedReport : r)),
      messages: prev.messages.map((m) =>
        m.id === messageId
          ? {
              ...m,
              text: `Записано в дневник. ${balanceNote}`,
              reportLinkId: updatedReport.id,
              reportFileLabel: `ОТЧЁТ_${updatedReport.date.split('-').reverse().join('_')}.MD`,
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
          : m,
      ),
    }));
  };

  const cancelProposal = (messageId: string) => {
    setPersisted((prev) => ({
      ...prev,
      messages: prev.messages.map((m) =>
        m.id === messageId && m.pendingProposal
          ? {
              ...m,
              text: 'Запись отменена.',
              pendingProposal: { ...m.pendingProposal, status: 'cancelled' },
            }
          : m,
      ),
    }));
  };

  const sendAssistantMessage = async (text: string, explicitTargetReportId?: string) => {
    const clean = text.trim();
    if (!clean) return;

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

    setPersisted((prev) => ({
      ...prev,
      messages: [...prev.messages, userMsg],
    }));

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
          dailyContext: {
            date: targetReport.date,
            goalLabel: persisted.profile.goalLabel,
            caloriesIn: currentTotals.caloriesIn,
            targetCalories: targets.calories,
            remainingCalories: currentTotals.remainingCalories,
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
        ? ' (Дневной лимит расширенного ИИ исчерпан — сработал встроенный бесплатный разбор.)'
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

          const balanceNote =
            nextTotals.remainingCalories >= 0
              ? `До дневной нормы осталось ${formatEnergy(nextTotals.remainingCalories, persisted.units)}.`
              : `Дневная норма превышена на ${formatEnergy(Math.abs(nextTotals.remainingCalories), persisted.units)}.`;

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
          // Offline / fallback concrete meal suggestions respecting restrictions and remaining budget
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

          const remText =
            totals.remainingCalories >= 0
              ? `В запасе на сегодня ещё ${formatEnergy(totals.remainingCalories, persisted.units)}`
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

      setPersisted((prev) => ({
        ...prev,
        reports: updatedReport
          ? prev.reports.map((r) => (r.id === updatedReport!.id ? updatedReport! : r))
          : prev.reports,
        messages: [...prev.messages, assistantMsg],
      }));
    } finally {
      setIsParsing(false);
    }
  };

  const loadSampleData = () => {
    const sampleReports = createSampleReports();
    setPersisted((prev) => ({
      ...prev,
      uiPrefs: { ...prev.uiPrefs, onboardingDismissed: true },
      reports: sampleReports,
    }));
    setSelectedReportId(sampleReports[0].id);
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
    customFoods: persisted.customFoods,
    addCustomFood,
    toggleFavoriteFood,
    deleteCustomFood,
    quickAddCustomFood,
    messages: persisted.messages,
    isParsing,
    aiQuota,
    authUser,
    authLoading,
    syncStatus,
    lastSyncedAt,
    registerAccount,
    loginAccount,
    logoutAccount,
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
    loadSampleData,
    clearAllData,
  };

  return <AppStateContext.Provider value={value}>{children}</AppStateContext.Provider>;
};

export function useAppState(): AppContextValue {
  const ctx = useContext(AppStateContext);
  if (!ctx) throw new Error('useAppState must be used within AppStateProvider');
  return ctx;
}
