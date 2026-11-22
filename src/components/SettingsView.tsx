import React, { useState } from 'react';
import {
  BookOpen,
  LogOut,
  Moon,
  Plus,
  RotateCcw,
  ShieldAlert,
  Sliders,
  Star,
  Sun,
  Trash2,
  User,
  X,
} from 'lucide-react';
import type { ActivityLevel, Gender, GoalType } from '../domain/types';
import { formatEnergy } from '../engine/calculations';
import { useAppState } from '../state/AppStateContext';

type SettingsSection = 'profile' | 'restrictions' | 'recipes' | 'interface';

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
  'Низкий пульс',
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
    logoutAccount,
    clearAllData,
  } = useAppState();

  const [section, setSection] = useState<SettingsSection>('profile');
  const [newDietTag, setNewDietTag] = useState('');
  const [newPhysTag, setNewPhysTag] = useState('');

  const [recipeName, setRecipeName] = useState('');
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

  const handleAddRecipe = (e: React.FormEvent) => {
    e.preventDefault();
    if (!recipeName.trim()) return;
    addCustomFood({
      name: recipeName.trim(),
      aliases: [recipeName.trim().toLowerCase()],
      defaultGrams: Math.max(20, Number(recipeGrams) || 150),
      kcalPer100g: Math.max(0, Number(recipeKcal) || 0),
      proteinPer100g: Math.max(0, Number(recipeP) || 0),
      fatPer100g: Math.max(0, Number(recipeF) || 0),
      carbsPer100g: Math.max(0, Number(recipeC) || 0),
      tags: [],
      isFavorite: true,
    });
    setRecipeName('');
  };

  return (
    <div className="space-y-5">
      {/* Compact Header + Account Logout */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-xl font-semibold text-ink">Настройки</h1>

        {authUser && (
          <div className="flex items-center gap-2.5">
            <span className="text-xs text-ink-muted hidden sm:inline">{authUser.email}</span>
            <button
              type="button"
              onClick={() => void logoutAccount()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-card-inner border border-line px-3 py-1.5 text-xs font-medium text-ink-secondary hover:text-rose-500 hover:border-rose-500/40 transition-colors cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Выйти</span>
            </button>
          </div>
        )}
      </div>

      {/* Clean internal tabs to keep Settings light & uncluttered */}
      <div className="flex flex-wrap gap-1.5 rounded-2xl bg-card-inner border border-line p-1.5">
        {(
          [
            ['profile', 'Профиль', User],
            ['restrictions', 'Ограничения', ShieldAlert],
            ['recipes', 'Мои блюда', BookOpen],
            ['interface', 'Интерфейс', Sliders],
          ] as const
        ).map(([id, label, Icon]) => (
          <button
            key={id}
            type="button"
            onClick={() => setSection(id)}
            className={`flex-1 min-w-[110px] inline-flex items-center justify-center gap-2 py-2 px-3 rounded-xl text-xs font-medium transition-colors cursor-pointer ${
              section === id
                ? 'bg-card-elevated text-accent-text shadow-xs'
                : 'text-ink-muted hover:text-ink'
            }`}
          >
            <Icon className="w-4 h-4 shrink-0" />
            <span>{label}</span>
          </button>
        ))}
      </div>

      {/* TAB 1: PROFILE & GOAL */}
      {section === 'profile' && (
        <section className="ff-card rounded-2xl p-5 space-y-5 animate-fade-up">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <label className="text-xs text-ink-muted space-y-1">
              <span>Имя</span>
              <input
                value={profile.name}
                onChange={(e) => updateProfile((p) => ({ ...p, name: e.target.value }))}
                className="w-full rounded-xl bg-input border border-line px-3 py-2 text-sm text-ink"
              />
            </label>
            <label className="text-xs text-ink-muted space-y-1">
              <span>Возраст</span>
              <input
                type="number"
                min="14"
                max="100"
                value={profile.age}
                onChange={(e) =>
                  updateProfile((p) => ({ ...p, age: Math.max(14, Number(e.target.value) || 20) }))
                }
                className="w-full rounded-xl bg-input border border-line px-3 py-2 text-sm text-ink tabular-nums"
              />
            </label>
            <label className="text-xs text-ink-muted space-y-1">
              <span>Пол</span>
              <select
                value={profile.gender}
                onChange={(e) => updateProfile((p) => ({ ...p, gender: e.target.value as Gender }))}
                className="w-full rounded-xl bg-input border border-line px-3 py-2 text-sm text-ink"
              >
                <option value="male">Мужской</option>
                <option value="female">Женский</option>
              </select>
            </label>
            <label className="text-xs text-ink-muted space-y-1">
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
                className="w-full rounded-xl bg-input border border-line px-3 py-2 text-sm text-ink tabular-nums"
              />
            </label>
            <label className="text-xs text-ink-muted space-y-1">
              <span>Вес (кг)</span>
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
                className="w-full rounded-xl bg-input border border-line px-3 py-2 text-sm text-ink tabular-nums"
              />
            </label>
            <label className="text-xs text-ink-muted space-y-1">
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
                className="w-full rounded-xl bg-input border border-line px-3 py-2 text-sm text-ink tabular-nums"
              />
            </label>
            <label className="text-xs text-ink-muted space-y-1">
              <span>Активность</span>
              <select
                value={profile.activityLevel}
                onChange={(e) =>
                  updateProfile((p) => ({
                    ...p,
                    activityLevel: e.target.value as ActivityLevel,
                  }))
                }
                className="w-full rounded-xl bg-input border border-line px-3 py-2 text-sm text-ink"
              >
                <option value="sedentary">Минимальная</option>
                <option value="light">Лёгкая (1–2/нед)</option>
                <option value="moderate">Средняя (3–4/нед)</option>
                <option value="active">Высокая (5+/нед)</option>
              </select>
            </label>
            <label className="text-xs text-ink-muted space-y-1">
              <span>Цель</span>
              <select
                value={profile.goalType}
                onChange={(e) => {
                  const goalType = e.target.value as GoalType;
                  const labels: Record<GoalType, string> = {
                    loss: '−1 кг/мес',
                    maintain: 'Поддержание веса',
                    gain: '+1 кг/мес',
                    recomp: 'Рекомпозиция',
                  };
                  updateProfile((p) => ({
                    ...p,
                    goalType,
                    goalLabel: labels[goalType],
                  }));
                }}
                className="w-full rounded-xl bg-input border border-line px-3 py-2 text-sm text-ink"
              >
                <option value="loss">Снижение веса</option>
                <option value="maintain">Поддержание</option>
                <option value="recomp">Рекомпозиция</option>
                <option value="gain">Набор массы</option>
              </select>
            </label>
          </div>

          <div className="rounded-xl bg-card-inner border border-line p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-xs font-semibold text-ink tabular-nums">
                Дневная норма ({formatEnergy(targets.calories, units)})
              </div>
              <label className="inline-flex items-center gap-2 text-xs text-ink-secondary cursor-pointer">
                <input
                  type="checkbox"
                  checked={profile.autoCalculateTargets}
                  onChange={(e) =>
                    updateProfile((p) => ({ ...p, autoCalculateTargets: e.target.checked }))
                  }
                  className="accent-[#84CC16] w-4 h-4"
                />
                <span>Авторасчёт</span>
              </label>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
              {(
                [
                  ['calories', 'Ккал', targets.calories],
                  ['protein', 'Белки (г)', targets.protein],
                  ['fat', 'Жиры (г)', targets.fat],
                  ['carbs', 'Углев. (г)', targets.carbs],
                  ['waterLiters', 'Вода (л)', targets.waterLiters],
                ] as const
              ).map(([field, label, val]) => (
                <label key={field} className="text-[11px] text-ink-muted block">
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
                    className="mt-1 w-full rounded-lg bg-input border border-line px-2.5 py-1.5 text-sm font-semibold text-ink tabular-nums disabled:opacity-55"
                  />
                </label>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* TAB 2: RESTRICTIONS */}
      {section === 'restrictions' && (
        <section className="ff-card rounded-2xl p-5 space-y-5 animate-fade-up">
          <div className="space-y-2.5">
            <div className="text-xs font-semibold uppercase tracking-wider text-ink-muted">
              Питание и аллергии
            </div>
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
                          ? 'bg-accent-soft border-accent-border text-accent-text'
                          : 'bg-card-inner border-line text-ink-muted hover:text-ink'
                      }`}
                    >
                      <span>{tag}</span>
                      {active && <X className="w-3 h-3" />}
                    </button>
                  );
                },
              )}
            </div>
            <div className="flex gap-2 max-w-sm">
              <input
                value={newDietTag}
                onChange={(e) => setNewDietTag(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    addCustomTag('dietary', newDietTag);
                  }
                }}
                placeholder="Своё ограничение"
                className="flex-1 rounded-xl bg-input border border-line px-3 py-1.5 text-xs text-ink"
              />
              <button
                type="button"
                onClick={() => addCustomTag('dietary', newDietTag)}
                className="w-9 h-9 flex items-center justify-center rounded-xl bg-card-inner border border-line text-ink-secondary hover:border-accent-border cursor-pointer"
                aria-label="Добавить"
              >
                <Plus className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div className="space-y-2.5">
            <div className="text-xs font-semibold uppercase tracking-wider text-ink-muted">
              Тренировки и здоровье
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
                          ? 'bg-amber-500/15 border-amber-500/50 text-amber-600 dark:text-amber-300'
                          : 'bg-card-inner border-line text-ink-muted hover:text-ink'
                      }`}
                    >
                      <span>{tag}</span>
                      {active && <X className="w-3 h-3" />}
                    </button>
                  );
                },
              )}
            </div>
            <div className="flex gap-2 max-w-sm">
              <input
                value={newPhysTag}
                onChange={(e) => setNewPhysTag(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    addCustomTag('physical', newPhysTag);
                  }
                }}
                placeholder="Своё ограничение"
                className="flex-1 rounded-xl bg-input border border-line px-3 py-1.5 text-xs text-ink"
              />
              <button
                type="button"
                onClick={() => addCustomTag('physical', newPhysTag)}
                className="w-9 h-9 flex items-center justify-center rounded-xl bg-card-inner border border-line text-ink-secondary hover:border-accent-border cursor-pointer"
                aria-label="Добавить"
              >
                <Plus className="w-4 h-4" />
              </button>
            </div>
          </div>

          <label className="block space-y-1.5">
            <span className="text-xs font-semibold uppercase tracking-wider text-ink-muted">
              Заметка
            </span>
            <textarea
              rows={2}
              value={profile.restrictions.customNote}
              onChange={(e) =>
                updateProfile((p) => ({
                  ...p,
                  restrictions: { ...p.restrictions, customNote: e.target.value },
                }))
              }
              className="w-full rounded-xl bg-input border border-line p-2.5 text-xs text-ink"
            />
          </label>
        </section>
      )}

      {/* TAB 3: CUSTOM FOODS */}
      {section === 'recipes' && (
        <section className="ff-card rounded-2xl p-5 space-y-4 animate-fade-up">
          <form
            onSubmit={handleAddRecipe}
            className="rounded-xl bg-card-inner border border-line p-3.5 space-y-3"
          >
            <input
              value={recipeName}
              onChange={(e) => setRecipeName(e.target.value)}
              placeholder="Название блюда"
              className="w-full rounded-lg bg-input border border-line px-3 py-2 text-xs text-ink"
              required
            />
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
              <label className="text-[10px] text-ink-muted">
                Порция (г)
                <input
                  type="number"
                  min="20"
                  value={recipeGrams}
                  onChange={(e) => setRecipeGrams(e.target.value)}
                  className="mt-1 w-full rounded-lg bg-input border border-line px-2 py-1.5 text-xs text-ink tabular-nums"
                />
              </label>
              <label className="text-[10px] text-ink-muted">
                Ккал/100г
                <input
                  type="number"
                  min="0"
                  value={recipeKcal}
                  onChange={(e) => setRecipeKcal(e.target.value)}
                  className="mt-1 w-full rounded-lg bg-input border border-line px-2 py-1.5 text-xs text-ink tabular-nums"
                />
              </label>
              <label className="text-[10px] text-ink-muted">
                Б/100г
                <input
                  type="number"
                  step="0.1"
                  min="0"
                  value={recipeP}
                  onChange={(e) => setRecipeP(e.target.value)}
                  className="mt-1 w-full rounded-lg bg-input border border-line px-2 py-1.5 text-xs text-ink tabular-nums"
                />
              </label>
              <label className="text-[10px] text-ink-muted">
                Ж/100г
                <input
                  type="number"
                  step="0.1"
                  min="0"
                  value={recipeF}
                  onChange={(e) => setRecipeF(e.target.value)}
                  className="mt-1 w-full rounded-lg bg-input border border-line px-2 py-1.5 text-xs text-ink tabular-nums"
                />
              </label>
              <label className="text-[10px] text-ink-muted">
                У/100г
                <input
                  type="number"
                  step="0.1"
                  min="0"
                  value={recipeC}
                  onChange={(e) => setRecipeC(e.target.value)}
                  className="mt-1 w-full rounded-lg bg-input border border-line px-2 py-1.5 text-xs text-ink tabular-nums"
                />
              </label>
            </div>
            <div className="flex justify-end">
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 rounded-xl bg-accent text-accent-ink px-3.5 py-1.5 text-xs font-semibold hover:bg-accent-hover cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Добавить</span>
              </button>
            </div>
          </form>

          {customFoods.length === 0 ? (
            <p className="text-xs text-ink-faint text-center py-3">
              Сохранённых блюд пока нет.
            </p>
          ) : (
            <div className="space-y-2">
              {customFoods.map((food) => (
                <div
                  key={food.id}
                  className="rounded-xl bg-card-inner border border-line px-3.5 py-2.5 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-ink truncate">{food.name}</div>
                    <div className="text-[11px] text-ink-muted tabular-nums">
                      {food.kcalPer100g} ккал/100г · Б {food.proteinPer100g} / Ж {food.fatPer100g} / У{' '}
                      {food.carbsPer100g} · {food.defaultGrams} г
                    </div>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => toggleFavoriteFood(food.id)}
                      className={`p-1.5 rounded-lg transition-colors cursor-pointer ${
                        food.isFavorite
                          ? 'text-accent-text bg-accent-soft'
                          : 'text-ink-faint hover:text-ink'
                      }`}
                      aria-label="Избранное"
                    >
                      <Star className={`w-3.5 h-3.5 ${food.isFavorite ? 'fill-current' : ''}`} />
                    </button>
                    <button
                      type="button"
                      onClick={() => deleteCustomFood(food.id)}
                      className="p-1.5 rounded-lg text-ink-faint hover:text-rose-500 hover:bg-rose-500/10 cursor-pointer"
                      aria-label="Удалить"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* TAB 4: INTERFACE & UNITS */}
      {section === 'interface' && (
        <section className="ff-card rounded-2xl p-5 space-y-4 animate-fade-up">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-card-inner border border-line p-3.5">
            <span className="text-xs font-medium text-ink">Тема</span>
            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                onClick={() => updateUIPrefs({ theme: 'dark' })}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium cursor-pointer ${
                  uiPrefs.theme === 'dark'
                    ? 'bg-accent text-accent-ink font-semibold'
                    : 'bg-card-elevated text-ink-secondary'
                }`}
              >
                <Moon className="w-3.5 h-3.5" />
                <span>Тёмная</span>
              </button>
              <button
                type="button"
                onClick={() => updateUIPrefs({ theme: 'light' })}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium cursor-pointer ${
                  uiPrefs.theme === 'light'
                    ? 'bg-accent text-accent-ink font-semibold'
                    : 'bg-card-elevated text-ink-secondary'
                }`}
              >
                <Sun className="w-3.5 h-3.5" />
                <span>Светлая</span>
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="rounded-xl bg-card-inner border border-line p-3 space-y-2">
              <span className="text-xs text-ink-muted">Вес</span>
              <div className="grid grid-cols-2 gap-1.5">
                {(
                  [
                    ['kg', 'кг'],
                    ['lb', 'lb'],
                  ] as const
                ).map(([v, l]) => (
                  <button
                    key={v}
                    type="button"
                    onClick={() => updateUnits({ weight: v })}
                    className={`py-1.5 rounded-lg text-xs font-medium cursor-pointer ${
                      units.weight === v
                        ? 'bg-accent text-accent-ink font-semibold'
                        : 'bg-card-elevated text-ink-secondary'
                    }`}
                  >
                    {l}
                  </button>
                ))}
              </div>
            </div>

            <div className="rounded-xl bg-card-inner border border-line p-3 space-y-2">
              <span className="text-xs text-ink-muted">Дистанция</span>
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
                        ? 'bg-accent text-accent-ink font-semibold'
                        : 'bg-card-elevated text-ink-secondary'
                    }`}
                  >
                    {l}
                  </button>
                ))}
              </div>
            </div>

            <div className="rounded-xl bg-card-inner border border-line p-3 space-y-2">
              <span className="text-xs text-ink-muted">Энергия</span>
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
                        ? 'bg-accent text-accent-ink font-semibold'
                        : 'bg-card-elevated text-ink-secondary'
                    }`}
                  >
                    {l}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <label className="flex items-center justify-between gap-3 rounded-xl bg-card-inner border border-line px-3.5 py-2.5 cursor-pointer">
            <span className="text-xs font-medium text-ink">
              Подтверждать записи чата перед сохранением
            </span>
            <input
              type="checkbox"
              checked={uiPrefs.confirmAiBeforeSave}
              onChange={(e) => updateUIPrefs({ confirmAiBeforeSave: e.target.checked })}
              className="accent-[#84CC16] w-4 h-4"
            />
          </label>

          <div className="flex flex-wrap items-center justify-between gap-4 pt-2 border-t border-line">
            <div className="flex items-center gap-1.5">
              {SCALE_OPTIONS.map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => updateUIPrefs({ scale: opt.value })}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium tabular-nums cursor-pointer ${
                    Math.abs(uiPrefs.scale - opt.value) < 0.01
                      ? 'bg-accent text-accent-ink font-semibold'
                      : 'bg-card-inner border border-line text-ink-secondary'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={clearAllData}
              className="inline-flex items-center gap-1.5 rounded-xl bg-card-inner border border-line px-3.5 py-2 text-xs font-medium text-ink-secondary hover:border-rose-500/40 hover:text-rose-500 transition-colors cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Очистить дневник</span>
            </button>
          </div>
        </section>
      )}
    </div>
  );
};
