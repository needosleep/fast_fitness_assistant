import React, { useState } from 'react';
import {
  BookOpen,
  Cloud,
  LogIn,
  LogOut,
  Plus,
  RotateCcw,
  ShieldAlert,
  Sliders,
  Star,
  Trash2,
  User,
  X,
} from 'lucide-react';
import type { ActivityLevel, Gender, GoalType } from '../domain/types';
import { formatEnergy } from '../engine/calculations';
import { useAppState } from '../state/AppStateContext';

const DIETARY_PRESETS = [
  'Без лактозы',
  'Без глютена',
  'Аллергия на орехи',
  'Вегетарианство',
  'Минимум сахара',
];

const PHYSICAL_PRESETS = [
  'Беречь колени',
  'Без осевой нагрузки на спину',
  'Домашние тренировки без зала',
  'Низкий пульс (восстановление)',
];

const SCALE_OPTIONS = [
  { value: 0.9, label: '90%' },
  { value: 1, label: '100%' },
  { value: 1.1, label: '110%' },
  { value: 1.2, label: '120%' },
];

export const SettingsView: React.FC = () => {
  const {
    profile,
    updateProfile,
    targets,
    units,
    updateUnits,
    uiPrefs,
    updateUIPrefs,
    customFoods,
    addCustomFood,
    toggleFavoriteFood,
    deleteCustomFood,
    authUser,
    syncStatus,
    lastSyncedAt,
    registerAccount,
    loginAccount,
    logoutAccount,
    clearAllData,
  } = useAppState();

  const [newDietTag, setNewDietTag] = useState('');
  const [newPhysTag, setNewPhysTag] = useState('');

  const [authMode, setAuthMode] = useState<'login' | 'register'>('register');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [authName, setAuthName] = useState(profile.name === 'Гость' ? '' : profile.name);
  const [authError, setAuthError] = useState('');
  const [authBusy, setAuthBusy] = useState(false);

  const [recipeName, setRecipeName] = useState('');
  const [recipeAliases, setRecipeAliases] = useState('');
  const [recipeGrams, setRecipeGrams] = useState('200');
  const [recipeKcal, setRecipeKcal] = useState('160');
  const [recipeP, setRecipeP] = useState('14');
  const [recipeF, setRecipeF] = useState('6');
  const [recipeC, setRecipeC] = useState('12');

  const toggleTag = (kind: 'dietary' | 'physical', tag: string) => {
    updateProfile((prev) => {
      const list = prev.restrictions[kind];
      const next = list.includes(tag) ? list.filter((t) => t !== tag) : [...list, tag];
      return {
        ...prev,
        restrictions: { ...prev.restrictions, [kind]: next },
      };
    });
  };

  const addCustomTag = (kind: 'dietary' | 'physical', raw: string) => {
    const clean = raw.trim();
    if (!clean) return;
    updateProfile((prev) => {
      const list = prev.restrictions[kind];
      if (list.includes(clean)) return prev;
      return {
        ...prev,
        restrictions: { ...prev.restrictions, [kind]: [...list, clean] },
      };
    });
    if (kind === 'dietary') setNewDietTag('');
    else setNewPhysTag('');
  };

  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError('');
    setAuthBusy(true);
    try {
      const res =
        authMode === 'register'
          ? await registerAccount(email, password, authName || 'Пользователь')
          : await loginAccount(email, password);
      if (!res.ok) {
        setAuthError(res.error || 'Не удалось выполнить вход.');
      } else {
        setPassword('');
      }
    } finally {
      setAuthBusy(false);
    }
  };

  const handleAddRecipe = (e: React.FormEvent) => {
    e.preventDefault();
    if (!recipeName.trim()) return;
    const aliases = recipeAliases
      .split(',')
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean);

    addCustomFood({
      name: recipeName.trim(),
      aliases: aliases.length > 0 ? aliases : [recipeName.trim().toLowerCase()],
      defaultGrams: Math.max(20, Number(recipeGrams) || 150),
      kcalPer100g: Math.max(0, Number(recipeKcal) || 0),
      proteinPer100g: Math.max(0, Number(recipeP) || 0),
      fatPer100g: Math.max(0, Number(recipeF) || 0),
      carbsPer100g: Math.max(0, Number(recipeC) || 0),
      tags: [],
      isFavorite: true,
    });
    setRecipeName('');
    setRecipeAliases('');
  };

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-semibold text-zinc-100">Настройки</h1>
        <p className="text-xs text-zinc-400 mt-0.5">
          Аккаунт, профиль и цель, индивидуальные ограничения, избранные блюда и параметры отображения.
        </p>
      </div>

      {/* 1. Account & Sync */}
      <section className="rounded-2xl bg-[#13161A] border border-[#22272F] p-5 space-y-4">
        <div className="flex items-center gap-2">
          <Cloud className="w-4 h-4 text-[#B8F935]" />
          <h2 className="text-sm font-semibold uppercase tracking-wider text-zinc-200">
            Аккаунт и синхронизация
          </h2>
        </div>

        <div className="rounded-xl bg-[#0E1115] border border-[#21262F] p-4">
          {authUser ? (
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="text-sm font-semibold text-zinc-100">{authUser.name}</div>
                <div className="text-xs text-zinc-400">{authUser.email}</div>
                <div className="text-[11px] text-zinc-500 mt-1">
                  {syncStatus === 'syncing'
                    ? 'Сохраняем изменения...'
                    : syncStatus === 'synced'
                      ? `Дневник синхронизирован${lastSyncedAt ? ` в ${new Date(lastSyncedAt).toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' })}` : ''}`
                      : 'Изменения сохраняются в браузере и синхронизируются при восстановлении связи'}
                </div>
              </div>
              <button
                type="button"
                onClick={() => void logoutAccount()}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#1A1F26] border border-[#2A313C] px-3 py-1.5 text-xs text-zinc-300 hover:text-rose-300 cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Выйти</span>
              </button>
            </div>
          ) : (
            <form onSubmit={handleAuthSubmit} className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs text-zinc-300">
                  Войдите или создайте аккаунт, чтобы открывать свой дневник с телефона и компьютера.
                </p>
                <div className="inline-flex rounded-lg bg-[#161A20] p-0.5 text-[11px]">
                  <button
                    type="button"
                    onClick={() => setAuthMode('register')}
                    className={`px-2.5 py-1 rounded-md cursor-pointer ${
                      authMode === 'register'
                        ? 'bg-[#B8F935] text-[#0B0D0F] font-semibold'
                        : 'text-zinc-400'
                    }`}
                  >
                    Регистрация
                  </button>
                  <button
                    type="button"
                    onClick={() => setAuthMode('login')}
                    className={`px-2.5 py-1 rounded-md cursor-pointer ${
                      authMode === 'login'
                        ? 'bg-[#B8F935] text-[#0B0D0F] font-semibold'
                        : 'text-zinc-400'
                    }`}
                  >
                    Вход
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                {authMode === 'register' && (
                  <input
                    value={authName}
                    onChange={(e) => setAuthName(e.target.value)}
                    placeholder="Ваше имя"
                    className="rounded-lg bg-[#161A20] border border-[#282F3A] px-2.5 py-2 text-xs text-zinc-100"
                  />
                )}
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="Email"
                  className="rounded-lg bg-[#161A20] border border-[#282F3A] px-2.5 py-2 text-xs text-zinc-100"
                />
                <input
                  type="password"
                  required
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Пароль (от 6 символов)"
                  className="rounded-lg bg-[#161A20] border border-[#282F3A] px-2.5 py-2 text-xs text-zinc-100"
                />
              </div>

              {authError && <p className="text-xs text-rose-400">{authError}</p>}

              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={authBusy}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#B8F935] text-[#0B0D0F] px-4 py-2 text-xs font-semibold hover:bg-[#C8FF57] disabled:opacity-40 cursor-pointer"
                >
                  <LogIn className="w-3.5 h-3.5" />
                  <span>{authMode === 'register' ? 'Создать аккаунт' : 'Войти'}</span>
                </button>
              </div>
            </form>
          )}
        </div>
      </section>

      {/* 2. Profile & Goal */}
      <section className="rounded-2xl bg-[#13161A] border border-[#22272F] p-5 space-y-4">
        <div className="flex items-center gap-2">
          <User className="w-4 h-4 text-[#B8F935]" />
          <h2 className="text-sm font-semibold uppercase tracking-wider text-zinc-200">
            Профиль и цель
          </h2>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <label className="text-xs text-zinc-400 space-y-1">
            <span>Имя</span>
            <input
              value={profile.name}
              onChange={(e) => updateProfile((p) => ({ ...p, name: e.target.value }))}
              className="w-full rounded-xl bg-[#0D1013] border border-[#252B34] px-3 py-2 text-sm text-zinc-100"
            />
          </label>
          <label className="text-xs text-zinc-400 space-y-1">
            <span>Возраст</span>
            <input
              type="number"
              min="14"
              max="100"
              value={profile.age}
              onChange={(e) =>
                updateProfile((p) => ({ ...p, age: Math.max(14, Number(e.target.value) || 20) }))
              }
              className="w-full rounded-xl bg-[#0D1013] border border-[#252B34] px-3 py-2 text-sm text-zinc-100 tabular-nums"
            />
          </label>
          <label className="text-xs text-zinc-400 space-y-1">
            <span>Пол</span>
            <select
              value={profile.gender}
              onChange={(e) => updateProfile((p) => ({ ...p, gender: e.target.value as Gender }))}
              className="w-full rounded-xl bg-[#0D1013] border border-[#252B34] px-3 py-2 text-sm text-zinc-100"
            >
              <option value="male">Мужской</option>
              <option value="female">Женский</option>
            </select>
          </label>
          <label className="text-xs text-zinc-400 space-y-1">
            <span>Рост (см)</span>
            <input
              type="number"
              min="120"
              max="230"
              value={profile.heightCm}
              onChange={(e) =>
                updateProfile((p) => ({
                  ...p,
                  heightCm: Math.max(120, Number(e.target.value) || 170),
                }))
              }
              className="w-full rounded-xl bg-[#0D1013] border border-[#252B34] px-3 py-2 text-sm text-zinc-100 tabular-nums"
            />
          </label>
          <label className="text-xs text-zinc-400 space-y-1">
            <span>Текущий вес (кг)</span>
            <input
              type="number"
              step="0.1"
              min="35"
              max="250"
              value={profile.weightKg}
              onChange={(e) =>
                updateProfile((p) => ({
                  ...p,
                  weightKg: Math.max(35, Number(e.target.value) || 70),
                }))
              }
              className="w-full rounded-xl bg-[#0D1013] border border-[#252B34] px-3 py-2 text-sm text-zinc-100 tabular-nums"
            />
          </label>
          <label className="text-xs text-zinc-400 space-y-1">
            <span>Целевой вес (кг)</span>
            <input
              type="number"
              step="0.1"
              min="35"
              max="250"
              value={profile.targetWeightKg}
              onChange={(e) =>
                updateProfile((p) => ({
                  ...p,
                  targetWeightKg: Math.max(35, Number(e.target.value) || 70),
                }))
              }
              className="w-full rounded-xl bg-[#0D1013] border border-[#252B34] px-3 py-2 text-sm text-zinc-100 tabular-nums"
            />
          </label>
          <label className="text-xs text-zinc-400 space-y-1">
            <span>Уровень активности</span>
            <select
              value={profile.activityLevel}
              onChange={(e) =>
                updateProfile((p) => ({
                  ...p,
                  activityLevel: e.target.value as ActivityLevel,
                }))
              }
              className="w-full rounded-xl bg-[#0D1013] border border-[#252B34] px-3 py-2 text-sm text-zinc-100"
            >
              <option value="sedentary">Минимальный (офис / учёба)</option>
              <option value="light">Лёгкий (1–2 трен./нед)</option>
              <option value="moderate">Средний (3–4 трен./нед)</option>
              <option value="active">Высокий (5+ трен./нед)</option>
            </select>
          </label>
          <label className="text-xs text-zinc-400 space-y-1">
            <span>Цель</span>
            <select
              value={profile.goalType}
              onChange={(e) => {
                const goalType = e.target.value as GoalType;
                const defaultLabels: Record<GoalType, string> = {
                  loss: '−1 кг/мес',
                  maintain: 'Поддержание веса',
                  gain: '+1 кг/мес',
                  recomp: 'Рекомпозиция',
                };
                updateProfile((p) => ({
                  ...p,
                  goalType,
                  goalLabel: defaultLabels[goalType],
                }));
              }}
              className="w-full rounded-xl bg-[#0D1013] border border-[#252B34] px-3 py-2 text-sm text-zinc-100"
            >
              <option value="loss">Снижение веса</option>
              <option value="maintain">Поддержание</option>
              <option value="recomp">Рекомпозиция</option>
              <option value="gain">Набор массы</option>
            </select>
          </label>
        </div>

        <div className="rounded-xl bg-[#0E1115] border border-[#21262F] p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="text-xs font-semibold text-zinc-200">Дневные нормы КБЖУ и воды</div>
              <div className="text-[11px] text-zinc-400 tabular-nums mt-0.5">
                Базовый обмен: {formatEnergy(targets.bmr, units)} · дневной расход:{' '}
                {formatEnergy(targets.tdee, units)}
              </div>
            </div>
            <label className="inline-flex items-center gap-2 text-xs text-zinc-200 cursor-pointer">
              <input
                type="checkbox"
                checked={profile.autoCalculateTargets}
                onChange={(e) =>
                  updateProfile((p) => ({ ...p, autoCalculateTargets: e.target.checked }))
                }
                className="accent-[#B8F935] w-4 h-4"
              />
              <span>Авторасчёт по профилю</span>
            </label>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
            {(
              [
                ['calories', 'Калории (ккал)', targets.calories],
                ['protein', 'Белки (г)', targets.protein],
                ['fat', 'Жиры (г)', targets.fat],
                ['carbs', 'Углеводы (г)', targets.carbs],
                ['waterLiters', 'Вода (л)', targets.waterLiters],
              ] as const
            ).map(([field, label, val]) => (
              <label key={field} className="text-[11px] text-zinc-400 block">
                {label}
                <input
                  type="number"
                  step={field === 'waterLiters' ? '0.1' : '1'}
                  disabled={profile.autoCalculateTargets}
                  value={val}
                  onChange={(e) =>
                    updateProfile((p) => ({
                      ...p,
                      customTargets: {
                        ...p.customTargets,
                        [field]: Number(e.target.value) || 0,
                      },
                    }))
                  }
                  className="mt-1 w-full rounded-lg bg-[#161A20] border border-[#282F3A] px-2.5 py-1.5 text-sm font-semibold text-zinc-100 tabular-nums disabled:opacity-55"
                />
              </label>
            ))}
          </div>
        </div>
      </section>

      {/* 3. Custom Foods, Recipes & Favorites */}
      <section className="rounded-2xl bg-[#13161A] border border-[#22272F] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <BookOpen className="w-4 h-4 text-[#B8F935]" />
            <h2 className="text-sm font-semibold uppercase tracking-wider text-zinc-200">
              Мои рецепты и избранные блюда
            </h2>
          </div>
          <span className="text-[11px] text-zinc-500">
            Распознаются в чате и доступны в 1 клик на дашборде
          </span>
        </div>

        <form
          onSubmit={handleAddRecipe}
          className="rounded-xl bg-[#0E1115] border border-[#21262F] p-3.5 space-y-3"
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <input
              value={recipeName}
              onChange={(e) => setRecipeName(e.target.value)}
              placeholder="Название рецепта / блюда *"
              className="rounded-lg bg-[#161A20] border border-[#282F3A] px-2.5 py-2 text-xs text-zinc-100"
              required
            />
            <input
              value={recipeAliases}
              onChange={(e) => setRecipeAliases(e.target.value)}
              placeholder="Ключевые слова для чата (через запятую)"
              className="rounded-lg bg-[#161A20] border border-[#282F3A] px-2.5 py-2 text-xs text-zinc-100"
            />
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
            <label className="text-[10px] text-zinc-400">
              Порция (г)
              <input
                type="number"
                min="20"
                value={recipeGrams}
                onChange={(e) => setRecipeGrams(e.target.value)}
                className="mt-1 w-full rounded-lg bg-[#161A20] border border-[#282F3A] px-2 py-1.5 text-xs text-zinc-100 tabular-nums"
              />
            </label>
            <label className="text-[10px] text-zinc-400">
              Ккал / 100г
              <input
                type="number"
                min="0"
                value={recipeKcal}
                onChange={(e) => setRecipeKcal(e.target.value)}
                className="mt-1 w-full rounded-lg bg-[#161A20] border border-[#282F3A] px-2 py-1.5 text-xs text-zinc-100 tabular-nums"
              />
            </label>
            <label className="text-[10px] text-zinc-400">
              Белки / 100г
              <input
                type="number"
                step="0.1"
                min="0"
                value={recipeP}
                onChange={(e) => setRecipeP(e.target.value)}
                className="mt-1 w-full rounded-lg bg-[#161A20] border border-[#282F3A] px-2 py-1.5 text-xs text-zinc-100 tabular-nums"
              />
            </label>
            <label className="text-[10px] text-zinc-400">
              Жиры / 100г
              <input
                type="number"
                step="0.1"
                min="0"
                value={recipeF}
                onChange={(e) => setRecipeF(e.target.value)}
                className="mt-1 w-full rounded-lg bg-[#161A20] border border-[#282F3A] px-2 py-1.5 text-xs text-zinc-100 tabular-nums"
              />
            </label>
            <label className="text-[10px] text-zinc-400">
              Углев. / 100г
              <input
                type="number"
                step="0.1"
                min="0"
                value={recipeC}
                onChange={(e) => setRecipeC(e.target.value)}
                className="mt-1 w-full rounded-lg bg-[#161A20] border border-[#282F3A] px-2 py-1.5 text-xs text-zinc-100 tabular-nums"
              />
            </label>
          </div>
          <div className="flex justify-end">
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#B8F935] text-[#0B0D0F] px-3.5 py-1.5 text-xs font-semibold hover:bg-[#C8FF57] cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Сохранить рецепт</span>
            </button>
          </div>
        </form>

        <div className="space-y-2">
          {customFoods.map((food) => (
            <div
              key={food.id}
              className="rounded-xl bg-[#0E1115] border border-[#21262F] px-3.5 py-2.5 flex items-center justify-between gap-3"
            >
              <div className="min-w-0">
                <div className="text-xs font-semibold text-zinc-100 truncate">{food.name}</div>
                <div className="text-[11px] text-zinc-400 tabular-nums">
                  {food.kcalPer100g} ккал/100г · Б {food.proteinPer100g} / Ж {food.fatPer100g} / У{' '}
                  {food.carbsPer100g} · порция {food.defaultGrams} г
                </div>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => toggleFavoriteFood(food.id)}
                  className={`p-1.5 rounded-lg transition-colors cursor-pointer ${
                    food.isFavorite
                      ? 'text-[#B8F935] bg-[#B8F935]/12'
                      : 'text-zinc-500 hover:text-zinc-200'
                  }`}
                  title="Показать в быстром доступе на дашборде"
                >
                  <Star className={`w-3.5 h-3.5 ${food.isFavorite ? 'fill-current' : ''}`} />
                </button>
                <button
                  type="button"
                  onClick={() => deleteCustomFood(food.id)}
                  className="p-1.5 rounded-lg text-zinc-500 hover:text-rose-400 hover:bg-rose-500/10 cursor-pointer"
                  aria-label="Удалить рецепт"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* 4. Restrictions & Health Features */}
      <section className="rounded-2xl bg-[#13161A] border border-[#22272F] p-5 space-y-4">
        <div className="flex items-center gap-2">
          <ShieldAlert className="w-4 h-4 text-[#B8F935]" />
          <h2 className="text-sm font-semibold uppercase tracking-wider text-zinc-200">
            Ограничения и особенности
          </h2>
        </div>

        <div className="space-y-2">
          <div className="text-xs font-medium text-zinc-300">Пищевые ограничения и аллергии</div>
          <div className="flex flex-wrap gap-2">
            {Array.from(new Set([...DIETARY_PRESETS, ...profile.restrictions.dietary])).map(
              (tag) => {
                const active = profile.restrictions.dietary.includes(tag);
                return (
                  <button
                    key={tag}
                    type="button"
                    onClick={() => toggleTag('dietary', tag)}
                    className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs border transition-colors cursor-pointer ${
                      active
                        ? 'bg-[#B8F935]/15 border-[#B8F935]/50 text-[#B8F935]'
                        : 'bg-[#0E1115] border-[#242A34] text-zinc-400 hover:text-zinc-200'
                    }`}
                  >
                    <span>{tag}</span>
                    {active && <X className="w-3 h-3" />}
                  </button>
                );
              },
            )}
          </div>
          <div className="flex gap-2 max-w-md">
            <input
              value={newDietTag}
              onChange={(e) => setNewDietTag(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  addCustomTag('dietary', newDietTag);
                }
              }}
              placeholder="Добавить пищевое ограничение..."
              className="flex-1 rounded-xl bg-[#0D1013] border border-[#252B34] px-3 py-1.5 text-xs text-zinc-100"
            />
            <button
              type="button"
              onClick={() => addCustomTag('dietary', newDietTag)}
              className="px-3 py-1.5 rounded-xl bg-[#1A1F26] border border-[#2A313C] text-xs text-zinc-200 hover:border-[#B8F935]/50 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        <div className="space-y-2">
          <div className="text-xs font-medium text-zinc-300">
            Физические ограничения и особенности тренировок
          </div>
          <div className="flex flex-wrap gap-2">
            {Array.from(new Set([...PHYSICAL_PRESETS, ...profile.restrictions.physical])).map(
              (tag) => {
                const active = profile.restrictions.physical.includes(tag);
                return (
                  <button
                    key={tag}
                    type="button"
                    onClick={() => toggleTag('physical', tag)}
                    className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs border transition-colors cursor-pointer ${
                      active
                        ? 'bg-amber-500/15 border-amber-500/50 text-amber-300'
                        : 'bg-[#0E1115] border-[#242A34] text-zinc-400 hover:text-zinc-200'
                    }`}
                  >
                    <span>{tag}</span>
                    {active && <X className="w-3 h-3" />}
                  </button>
                );
              },
            )}
          </div>
          <div className="flex gap-2 max-w-md">
            <input
              value={newPhysTag}
              onChange={(e) => setNewPhysTag(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  addCustomTag('physical', newPhysTag);
                }
              }}
              placeholder="Добавить физическое ограничение..."
              className="flex-1 rounded-xl bg-[#0D1013] border border-[#252B34] px-3 py-1.5 text-xs text-zinc-100"
            />
            <button
              type="button"
              onClick={() => addCustomTag('physical', newPhysTag)}
              className="px-3 py-1.5 rounded-xl bg-[#1A1F26] border border-[#2A313C] text-xs text-zinc-200 hover:border-[#B8F935]/50 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        <label className="block space-y-1.5">
          <span className="text-xs text-zinc-400">Дополнительная заметка для ассистента</span>
          <textarea
            rows={2}
            value={profile.restrictions.customNote}
            onChange={(e) =>
              updateProfile((p) => ({
                ...p,
                restrictions: { ...p.restrictions, customNote: e.target.value },
              }))
            }
            placeholder="Например: предпочитаю простые блюда и домашние тренировки..."
            className="w-full rounded-xl bg-[#0D1013] border border-[#252B34] p-2.5 text-xs text-zinc-200"
          />
        </label>
      </section>

      {/* 5. Units & Interface Parameters */}
      <section className="rounded-2xl bg-[#13161A] border border-[#22272F] p-5 space-y-4">
        <div className="flex items-center gap-2">
          <Sliders className="w-4 h-4 text-[#B8F935]" />
          <h2 className="text-sm font-semibold uppercase tracking-wider text-zinc-200">
            Единицы измерения и интерфейс
          </h2>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <div className="rounded-xl bg-[#0E1115] border border-[#21262F] p-3 space-y-2">
            <span className="text-xs text-zinc-400">Вес</span>
            <div className="grid grid-cols-2 gap-1.5">
              {(
                [
                  ['kg', 'кг'],
                  ['lb', 'фунты (lb)'],
                ] as const
              ).map(([v, l]) => (
                <button
                  key={v}
                  type="button"
                  onClick={() => updateUnits({ weight: v })}
                  className={`py-1.5 rounded-lg text-xs font-medium cursor-pointer ${
                    units.weight === v
                      ? 'bg-[#B8F935] text-[#0B0D0F]'
                      : 'bg-[#161A20] text-zinc-300'
                  }`}
                >
                  {l}
                </button>
              ))}
            </div>
          </div>

          <div className="rounded-xl bg-[#0E1115] border border-[#21262F] p-3 space-y-2">
            <span className="text-xs text-zinc-400">Дистанция</span>
            <div className="grid grid-cols-2 gap-1.5">
              {(
                [
                  ['km', 'км'],
                  ['mi', 'мили'],
                ] as const
              ).map(([v, l]) => (
                <button
                  key={v}
                  type="button"
                  onClick={() => updateUnits({ distance: v })}
                  className={`py-1.5 rounded-lg text-xs font-medium cursor-pointer ${
                    units.distance === v
                      ? 'bg-[#B8F935] text-[#0B0D0F]'
                      : 'bg-[#161A20] text-zinc-300'
                  }`}
                >
                  {l}
                </button>
              ))}
            </div>
          </div>

          <div className="rounded-xl bg-[#0E1115] border border-[#21262F] p-3 space-y-2">
            <span className="text-xs text-zinc-400">Энергия</span>
            <div className="grid grid-cols-2 gap-1.5">
              {(
                [
                  ['kcal', 'ккал'],
                  ['kj', 'кДж'],
                ] as const
              ).map(([v, l]) => (
                <button
                  key={v}
                  type="button"
                  onClick={() => updateUnits({ energy: v })}
                  className={`py-1.5 rounded-lg text-xs font-medium cursor-pointer ${
                    units.energy === v
                      ? 'bg-[#B8F935] text-[#0B0D0F]'
                      : 'bg-[#161A20] text-zinc-300'
                  }`}
                >
                  {l}
                </button>
              ))}
            </div>
          </div>
        </div>

        <label className="flex items-center justify-between gap-3 rounded-xl bg-[#0E1115] border border-[#21262F] px-3.5 py-2.5 cursor-pointer">
          <div>
            <div className="text-xs font-medium text-zinc-200">
              Подтверждать записи от ассистента перед сохранением
            </div>
            <div className="text-[11px] text-zinc-500">
              Позволяет проверить и поправить граммы или минуты до добавления в дневник.
            </div>
          </div>
          <input
            type="checkbox"
            checked={uiPrefs.confirmAiBeforeSave}
            onChange={(e) => updateUIPrefs({ confirmAiBeforeSave: e.target.checked })}
            className="accent-[#B8F935] w-4 h-4"
          />
        </label>

        <div className="flex flex-wrap items-center justify-between gap-4 pt-2 border-t border-[#1E232B]">
          <div className="space-y-1.5">
            <span className="text-xs text-zinc-400">Масштаб интерфейса и текста</span>
            <div className="flex items-center gap-1.5">
              {SCALE_OPTIONS.map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => updateUIPrefs({ scale: opt.value })}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium tabular-nums cursor-pointer ${
                    Math.abs(uiPrefs.scale - opt.value) < 0.01
                      ? 'bg-[#B8F935] text-[#0B0D0F]'
                      : 'bg-[#0E1115] border border-[#242A34] text-zinc-300'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <button
            type="button"
            onClick={clearAllData}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#1A1F26] border border-[#2A313C] px-3.5 py-2 text-xs font-medium text-zinc-300 hover:border-rose-500/40 hover:text-rose-300 transition-colors cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Очистить дневник</span>
          </button>
        </div>
      </section>
    </div>
  );
};
