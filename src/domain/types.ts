export type NavigationTab = 'today' | 'history' | 'export' | 'settings';

export type MealSlot = 'breakfast' | 'lunch' | 'dinner' | 'snack';

export type WorkoutCategory =
  | 'running'
  | 'strength'
  | 'walking'
  | 'cycling'
  | 'swimming'
  | 'mobility'
  | 'cardio'
  | 'other';

export type WorkoutIntensity = 'low' | 'moderate' | 'high';

export type EntrySource = 'ai' | 'manual' | 'ai_edited';

export type GoalType = 'loss' | 'maintain' | 'gain' | 'recomp';

export type ActivityLevel = 'sedentary' | 'light' | 'moderate' | 'active';

export type Gender = 'male' | 'female';

export type WeightUnit = 'kg' | 'lb';
export type DistanceUnit = 'km' | 'mi';
export type EnergyUnit = 'kcal' | 'kj';
export type ThemeMode = 'dark' | 'light';

export interface UnitPreferences {
  weight: WeightUnit;
  distance: DistanceUnit;
  energy: EnergyUnit;
}

export interface UIPreferences {
  theme: ThemeMode;
  scale: number; // 0.9 | 1 | 1.1 | 1.2
  assistantWidth: number; // px on desktop (320..680)
  assistantOpenDesktop: boolean;
  compactMode: boolean;
  confirmAiBeforeSave: boolean;
  onboardingDismissed: boolean;
}

export interface UserRestrictions {
  dietary: string[];
  physical: string[];
  customNote: string;
}

export interface CustomTargets {
  calories: number;
  protein: number;
  fat: number;
  carbs: number;
  waterLiters: number;
}

export interface UserProfile {
  name: string;
  age: number;
  gender: Gender;
  heightCm: number;
  weightKg: number;
  targetWeightKg: number;
  activityLevel: ActivityLevel;
  goalType: GoalType;
  goalLabel: string;
  autoCalculateTargets: boolean;
  customTargets: CustomTargets;
  restrictions: UserRestrictions;
}

export interface CustomFoodItem {
  id: string;
  key: string;
  name: string;
  aliases: string[];
  defaultGrams: number;
  kcalPer100g: number;
  proteinPer100g: number;
  fatPer100g: number;
  carbsPer100g: number;
  tags: string[];
  isFavorite: boolean;
}

export interface MealEntry {
  id: string;
  slot: MealSlot;
  title: string;
  details: string;
  grams?: number;
  calories: number;
  protein: number;
  fat: number;
  carbs: number;
  source: EntrySource;
  tags?: string[];
  time?: string;
}

export interface WorkoutEntry {
  id: string;
  category: WorkoutCategory;
  title: string;
  durationMin: number;
  distanceKm?: number;
  caloriesBurned: number;
  intensity: WorkoutIntensity;
  notes?: string;
  source: EntrySource;
  time?: string;
}

export interface DailyReport {
  id: string;
  date: string; // YYYY-MM-DD
  title: string;
  summary: string;
  waterLiters: number;
  bodyWeightKg?: number;
  meals: MealEntry[];
  workouts: WorkoutEntry[];
  chatMessages?: ChatMessage[];
  updatedAt: string;
}

export interface CalculatedTargets {
  bmr: number;
  tdee: number;
  calories: number;
  protein: number;
  fat: number;
  carbs: number;
  waterLiters: number;
  isAuto: boolean;
}

export interface DailyTotals {
  caloriesIn: number;
  protein: number;
  fat: number;
  carbs: number;
  caloriesBurned: number;
  netCalories: number;
  workoutMinutes: number;
  workoutDistanceKm: number;
  waterLiters: number;
  calorieProgressPct: number;
  proteinProgressPct: number;
  fatProgressPct: number;
  carbsProgressPct: number;
  waterProgressPct: number;
  remainingCalories: number;
  /** PRO: Daily calorie target adjusted for logged workouts (target + burned) */
  adjustedTargetCalories: number;
  /** PRO: Remaining calories accounting for workouts (target + burned - eaten) */
  adjustedRemainingCalories: number;
  /** PRO: Net balance vs target (netCalories - target) */
  netBalanceVsTarget: number;
  /** PRO: Progress percentage against workout-adjusted daily target */
  adjustedProgressPct: number;
}

export type ValidationSeverity = 'info' | 'warning' | 'error';

export interface ValidationIssue {
  id: string;
  severity: ValidationSeverity;
  code: string;
  message: string;
  field?: string;
}

export interface ParsedFoodEntity {
  catalogKey?: string;
  rawName: string;
  grams: number;
  slot: MealSlot;
  quantityHint?: string;
  /** Optional nutrition estimate per 100g returned by LLM when dish is not in built-in catalog */
  estimatedPer100g?: {
    kcal: number;
    protein: number;
    fat: number;
    carbs: number;
  };
}

export interface ParsedWorkoutEntity {
  category: WorkoutCategory;
  rawTitle: string;
  durationMin: number;
  distanceKm?: number;
  intensity: WorkoutIntensity;
}

export interface ParsedWaterEntity {
  liters: number;
}

export type AssistantActionIntent =
  | 'log_entries'
  | 'create_report_draft'
  | 'advice'
  | 'unknown';

export interface AssistantParseOutput {
  intent: AssistantActionIntent;
  confidence: number;
  foods: ParsedFoodEntity[];
  workouts: ParsedWorkoutEntity[];
  water?: ParsedWaterEntity;
  unrecognizedFragments: string[];
  rawText: string;
  /** Personalized assistant answer when intent is 'advice' or general Q&A */
  reply?: string;
}

export interface DailyContextSnapshot {
  date: string;
  goalLabel: string;
  caloriesIn: number;
  targetCalories: number;
  remainingCalories: number;
  proteinIn: number;
  targetProtein: number;
  fatIn: number;
  targetFat: number;
  carbsIn: number;
  targetCarbs: number;
  waterLiters: number;
  targetWaterLiters: number;
  alreadyEaten: string[];
  customNote?: string;
}

export interface PendingParsedProposal {
  id: string;
  targetReportId: string;
  meals: MealEntry[];
  workouts: WorkoutEntry[];
  waterLiters: number;
  status: 'pending' | 'confirmed' | 'cancelled';
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  timestamp: string;
  reportLinkId?: string;
  reportFileLabel?: string;
  parsedSummary?: {
    mealsAdded: number;
    workoutsAdded: number;
    waterAddedLiters?: number;
    caloriesAdded?: number;
    caloriesBurned?: number;
  };
  warnings?: ValidationIssue[];
  pendingProposal?: PendingParsedProposal;
}

export interface AuthUser {
  id: string;
  email: string;
  name: string;
  emailVerified?: boolean;
  isPro?: boolean;
  proActivatedAt?: string | null;
}

export type SyncStatus = 'guest' | 'synced' | 'syncing' | 'offline';

export interface AiQuotaInfo {
  limit: number | null;
  used: number;
  remaining: number | null;
  isUnlimited?: boolean;
  isPro?: boolean;
  llmEnabled: boolean;
  dayIso?: string;
}
