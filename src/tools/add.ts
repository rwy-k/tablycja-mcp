import { client } from '../client.js';

export type MealSlot = 'breakfast' | 'snack_am' | 'lunch' | 'snack_pm' | 'dinner' | 'snack_eve';

const MEAL_SLOT_MAP: Record<MealSlot, string> = {
  breakfast: '1',
  snack_am:  '2',
  lunch:     '3',
  snack_pm:  '4',
  dinner:    '5',
  snack_eve: '6',
};

interface FoodForm {
  guid: string;
  title: string;
  energy: number;
  protein: number;
  carbohydrate: number;
  fat: number;
  fiber: number | null;
  sugar: number | null;
  energyUnit: string;
  units: Array<{ guid: string; title: string; multiplier: number }>;
}

interface RecipeForm {
  id: string;
  title: string;
  energy: number;
  protein: number;
  carbohydrate: number;
  fat: number;
  energyUnit: string;
  units: Array<{ guid: string; title: string; multiplier: number }>;
}

function formatDate(date: string): string {
  // Приймаємо YYYY-MM-DD або DD.MM.YYYY, повертаємо DD.MM.YYYY
  if (/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    const [y, m, d] = date.split('-');
    return `${d}.${m}.${y}`;
  }
  return date;
}

// Додати продукт до щоденника
export async function addFood(params: {
  foodId: string;
  date: string;
  mealSlot: MealSlot;
  amount: number;
  unitGuid?: string;
  time?: string;
}): Promise<unknown> {
  const { foodId, date, mealSlot, amount, unitGuid, time } = params;

  // Крок 1: отримати форму з даними продукту та одиницями виміру
  const form = await client.get<FoodForm>(`/user/foodstuff/add/form/${foodId}`);

  // Якщо unitGuid не переданий — беремо перший доступний (за замовчуванням грами)
  const selectedUnit = unitGuid
    ? form.units.find((u) => u.guid === unitGuid) ?? form.units[0]
    : form.units[0];

  // Перерахунок БЖВ пропорційно до кількості
  const ratio = (amount / 100) * (selectedUnit?.multiplier ?? 1);

  // Крок 2: записати до щоденника
  return client.post('/user/foodstuff/add', {
    guid: form.guid,
    title: form.title,
    diaryTimeGuid: MEAL_SLOT_MAP[mealSlot],
    date: formatDate(date),
    time: time ?? null,
    multiplier: amount,
    unitGuid: selectedUnit?.guid ?? null,
    energy: +(form.energy * ratio).toFixed(2),
    protein: +(form.protein * ratio).toFixed(2),
    carbohydrate: +(form.carbohydrate * ratio).toFixed(2),
    fat: +(form.fat * ratio).toFixed(2),
    fiber: form.fiber != null ? +(form.fiber * ratio).toFixed(2) : null,
    sugar: form.sugar != null ? +(form.sugar * ratio).toFixed(2) : null,
    energyUnit: form.energyUnit ?? 'kcal',
  });
}

// Додати рецепт до щоденника
export async function addRecipe(params: {
  recipeId: string;
  date: string;
  mealSlot: MealSlot;
  multiplier?: number;
  time?: string;
}): Promise<unknown> {
  const { recipeId, date, mealSlot, multiplier = 1, time } = params;

  const form = await client.get<RecipeForm>(`/recipe/add/${recipeId}`);
  const unit = form.units?.[0];

  return client.post('/user/foodstuff/add', {
    guid: recipeId,
    title: form.title,
    diaryTimeGuid: MEAL_SLOT_MAP[mealSlot],
    date: formatDate(date),
    time: time ?? null,
    multiplier,
    unitGuid: unit?.guid ?? null,
    energy: +(form.energy * multiplier).toFixed(2),
    protein: +(form.protein * multiplier).toFixed(2),
    carbohydrate: +(form.carbohydrate * multiplier).toFixed(2),
    fat: +(form.fat * multiplier).toFixed(2),
    fiber: null,
    sugar: null,
    energyUnit: form.energyUnit ?? 'kcal',
  });
}

// Записати фізичну активність
export async function addActivity(params: {
  activityId: string;
  date: string;
  duration: number;
  durationUnit?: 'min' | 'hour';
  time?: string;
}): Promise<unknown> {
  const { activityId, date, duration, durationUnit = 'min', time } = params;

  const form = await client.get<{ energyForUser: number }>(
    `/user/activity/add/form/${activityId}`
  );

  return client.post('/user/activity/add', {
    activityId,
    date: formatDate(date),
    time: time ?? null,
    timeUnit: durationUnit,
    multiplier: duration,
    energyForUser: form.energyForUser,
  });
}
