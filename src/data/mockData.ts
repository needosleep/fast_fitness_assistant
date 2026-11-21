import type {
  ChatMessage,
  CustomFoodItem,
  DailyReport,
  UIPreferences,
  UnitPreferences,
  UserProfile,
} from '../domain/types';

export function getTodayISO(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function getOffsetISO(daysAgo: number): string {
  const d = new Date();
  d.setDate(d.getDate() - daysAgo);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function createDefaultProfile(name = 'Гость'): UserProfile {
  return {
    name,
    age: 24,
    gender: 'male',
    heightCm: 175,
    weightKg: 72,
    targetWeightKg: 70,
    activityLevel: 'moderate',
    goalType: 'maintain',
    goalLabel: 'Поддержание веса',
    autoCalculateTargets: true,
    customTargets: {
      calories: 2100,
      protein: 130,
      fat: 65,
      carbs: 245,
      waterLiters: 2.3,
    },
    restrictions: {
      dietary: [],
      physical: [],
      customNote: '',
    },
  };
}

export const INITIAL_UNITS: UnitPreferences = {
  weight: 'kg',
  distance: 'km',
  energy: 'kcal',
};

export const INITIAL_UI_PREFS: UIPreferences = {
  scale: 1,
  assistantWidth: 400,
  assistantOpenDesktop: true,
  compactMode: false,
  confirmAiBeforeSave: true,
  onboardingDismissed: false,
};

export const INITIAL_CUSTOM_FOODS: CustomFoodItem[] = [
  {
    id: 'cf-1',
    key: 'custom_protein_bowl',
    name: 'Боул с курицей и авокадо',
    aliases: ['боул с курицей', 'фитнес боул', 'боул'],
    defaultGrams: 320,
    kcalPer100g: 148,
    proteinPer100g: 15.2,
    fatPer100g: 6.4,
    carbsPer100g: 8.5,
    tags: ['meat'],
    isFavorite: true,
  },
  {
    id: 'cf-2',
    key: 'custom_home_syrniki',
    name: 'Домашние сырники без сахара',
    aliases: ['домашние сырники', 'пп сырники'],
    defaultGrams: 180,
    kcalPer100g: 172,
    proteinPer100g: 16.5,
    fatPer100g: 5.5,
    carbsPer100g: 13.8,
    tags: ['lactose', 'dairy', 'eggs'],
    isFavorite: true,
  },
];

export function createEmptyTodayReport(weightKg?: number): DailyReport {
  const today = getTodayISO();
  return {
    id: `rep-${today}`,
    date: today,
    title: 'Дневник дня — Сегодня',
    status: 'verified',
    summary: '',
    waterLiters: 0,
    bodyWeightKg: weightKg,
    meals: [],
    workouts: [],
    updatedAt: new Date().toISOString(),
  };
}

export function createWelcomeMessages(): ChatMessage[] {
  const nowTime = new Date().toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' });
  return [
    {
      id: 'msg-welcome',
      role: 'assistant',
      text: 'Привет! Я помогу вести дневник питания и тренировок без рутины. Просто напишите, что вы съели или как потренировались — например: «Завтрак: 200 г овсянки с бананом и пробежка 3 км».',
      timestamp: nowTime,
    },
  ];
}

/**
 * Optional sample data a visitor can load in 1 click to explore charts & reports.
 */
export function createSampleReports(): DailyReport[] {
  const today = getTodayISO();
  const d1 = getOffsetISO(1);
  const d2 = getOffsetISO(2);
  const d3 = getOffsetISO(3);

  return [
    {
      id: `rep-${today}`,
      date: today,
      title: 'Дневник дня — Сегодня',
      status: 'partial_ai',
      summary: 'Ровный баланс калорий и макронутриентов, утренняя пробежка и силовая тренировка.',
      waterLiters: 1.8,
      bodyWeightKg: 72.0,
      updatedAt: new Date().toISOString(),
      meals: [
        {
          id: 'm-sample-1',
          slot: 'breakfast',
          title: 'Овсянка, яйца, апельсин',
          details: 'Овсяная каша 200 г, 2 яйца, апельсин 150 г',
          grams: 460,
          calories: 480,
          protein: 23,
          fat: 16,
          carbs: 61,
          source: 'ai',
          tags: ['gluten', 'eggs'],
          time: '08:30',
        },
        {
          id: 'm-sample-2',
          slot: 'lunch',
          title: 'Куриная грудка, рис, салат',
          details: 'Куриная грудка 180 г, рис 180 г, овощной салат 150 г',
          grams: 510,
          calories: 650,
          protein: 42,
          fat: 14,
          carbs: 86,
          source: 'ai',
          tags: ['meat'],
          time: '13:45',
        },
        {
          id: 'm-sample-3',
          slot: 'dinner',
          title: 'Творог, орехи, ягоды',
          details: 'Творог 5% 180 г, орехи 20 г, ягоды 100 г',
          grams: 300,
          calories: 380,
          protein: 21,
          fat: 19,
          carbs: 28,
          source: 'ai_edited',
          tags: ['lactose', 'dairy', 'nuts'],
          time: '19:15',
        },
      ],
      workouts: [
        {
          id: 'w-sample-1',
          category: 'running',
          title: 'Утренняя пробежка',
          durationMin: 30,
          distanceKm: 5.0,
          caloriesBurned: 340,
          intensity: 'low',
          notes: 'Спокойный темп по парку.',
          source: 'ai',
          time: '07:20',
        },
      ],
    },
    {
      id: `rep-${d1}`,
      date: d1,
      title: 'Сводка дня — Вчера',
      status: 'draft_ai',
      summary: 'Хороший белковый рацион и вечерняя ходьба.',
      waterLiters: 2.1,
      bodyWeightKg: 72.2,
      updatedAt: new Date(Date.now() - 86400000).toISOString(),
      meals: [
        {
          id: 'm-s1-1',
          slot: 'breakfast',
          title: 'Домашние сырники без сахара',
          details: '180 г + ягоды',
          grams: 180,
          calories: 340,
          protein: 30,
          fat: 10,
          carbs: 32,
          source: 'ai',
          tags: ['lactose', 'dairy', 'eggs'],
          time: '09:00',
        },
        {
          id: 'm-s1-2',
          slot: 'lunch',
          title: 'Индейка с гречкой и салатом',
          details: 'Индейка 200 г, гречка 200 г, салат 150 г',
          grams: 550,
          calories: 690,
          protein: 65,
          fat: 14,
          carbs: 68,
          source: 'ai',
          tags: ['meat'],
          time: '14:10',
        },
        {
          id: 'm-s1-3',
          slot: 'dinner',
          title: 'Лосось запечённый с рисом',
          details: 'Лосось 160 г, рис 160 г',
          grams: 320,
          calories: 540,
          protein: 37,
          fat: 22,
          carbs: 45,
          source: 'ai',
          tags: ['fish'],
          time: '19:50',
        },
      ],
      workouts: [
        {
          id: 'w-s1-1',
          category: 'walking',
          title: 'Вечерняя быстрая ходьба',
          durationMin: 45,
          distanceKm: 4.0,
          caloriesBurned: 210,
          intensity: 'moderate',
          source: 'ai',
          time: '20:40',
        },
      ],
    },
    {
      id: `rep-${d2}`,
      date: d2,
      title: 'Тренировочный день — Плавание',
      status: 'verified',
      summary: '45 минут в бассейне и точное попадание в дневную норму.',
      waterLiters: 2.5,
      bodyWeightKg: 72.4,
      updatedAt: new Date(Date.now() - 2 * 86400000).toISOString(),
      meals: [
        {
          id: 'm-s2-1',
          slot: 'breakfast',
          title: 'Омлет с тостом и кофе',
          details: '2 яйца, хлеб 60 г, латте 250 мл',
          grams: 420,
          calories: 440,
          protein: 24,
          fat: 19,
          carbs: 42,
          source: 'manual',
          tags: ['eggs', 'gluten', 'lactose'],
          time: '08:30',
        },
        {
          id: 'm-s2-2',
          slot: 'lunch',
          title: 'Боул с курицей и авокадо',
          details: '320 г + рис 150 г',
          grams: 470,
          calories: 670,
          protein: 53,
          fat: 21,
          carbs: 70,
          source: 'ai',
          tags: ['meat'],
          time: '13:40',
        },
        {
          id: 'm-s2-3',
          slot: 'dinner',
          title: 'Тунец с картофелем и салатом',
          details: 'Тунец 160 г, картофель 200 г, салат 150 г',
          grams: 510,
          calories: 560,
          protein: 45,
          fat: 10,
          carbs: 68,
          source: 'manual',
          tags: ['fish'],
          time: '19:30',
        },
      ],
      workouts: [
        {
          id: 'w-s2-1',
          category: 'swimming',
          title: 'Плавание в бассейне',
          durationMin: 45,
          distanceKm: 1.4,
          caloriesBurned: 440,
          intensity: 'moderate',
          source: 'manual',
          time: '18:00',
        },
      ],
    },
    {
      id: `rep-${d3}`,
      date: d3,
      title: 'День восстановления — Растяжка',
      status: 'verified',
      summary: 'Спокойный день без жёстких ограничений, вечерняя мобильность.',
      waterLiters: 2.2,
      bodyWeightKg: 72.5,
      updatedAt: new Date(Date.now() - 3 * 86400000).toISOString(),
      meals: [
        {
          id: 'm-s3-1',
          slot: 'breakfast',
          title: 'Творог с бананом',
          details: 'Творог 200 г, банан 120 г',
          grams: 320,
          calories: 350,
          protein: 36,
          fat: 10,
          carbs: 31,
          source: 'ai',
          tags: ['lactose', 'dairy'],
          time: '09:15',
        },
        {
          id: 'm-s3-2',
          slot: 'lunch',
          title: 'Борщ с мясом и сэндвич',
          details: 'Борщ 300 г, сэндвич 160 г',
          grams: 460,
          calories: 545,
          protein: 33,
          fat: 19,
          carbs: 59,
          source: 'ai',
          tags: ['meat', 'gluten'],
          time: '14:00',
        },
        {
          id: 'm-s3-3',
          slot: 'dinner',
          title: 'Куриная грудка с овощами',
          details: 'Грудка 200 г, овощи 250 г, авокадо 80 г',
          grams: 530,
          calories: 560,
          protein: 65,
          fat: 22,
          carbs: 22,
          source: 'manual',
          tags: ['meat'],
          time: '19:45',
        },
      ],
      workouts: [
        {
          id: 'w-s3-1',
          category: 'mobility',
          title: 'Вечерняя растяжка',
          durationMin: 30,
          caloriesBurned: 115,
          intensity: 'low',
          source: 'manual',
          time: '20:30',
        },
      ],
    },
  ];
}
