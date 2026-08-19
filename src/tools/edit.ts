import { client } from '../client.js';
import type { MealSlot } from './add.js';

const MEAL_SLOT_MAP: Record<MealSlot, string> = {
  breakfast: '1',
  snack_am:  '2',
  lunch:     '3',
  snack_pm:  '4',
  dinner:    '5',
  snack_eve: '6',
};

function formatDate(date: string): string {
  if (/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    const [y, m, d] = date.split('-');
    return `${d}.${m}.${y}`;
  }
  return date;
}

interface EntryEditForm {
  guid: string;
  title: string;
  energy: number;
  protein: number;
  carbohydrate: number;
  fat: number;
  fiber: number | null;
  sugar: number | null;
  energyUnit: string;
  multiplier: number;
  unitGuid: string;
  units: Array<{ guid: string; title: string; multiplier: number }>;
  diaryTimeGuid: string;
  date: string;
  time: string | null;
}

// Отримати форму для редагування запису
export async function getEntryEditForm(entryId: string): Promise<EntryEditForm> {
  return client.get<EntryEditForm>(`/user/foodstuff/edit/form/${entryId}`);
}

// Редагувати запис продукту (кількість, прийом їжі, дату)
export async function editFoodEntry(params: {
  entryId: string;
  amount?: number;
  mealSlot?: MealSlot;
  date?: string;
  time?: string;
}): Promise<unknown> {
  const { entryId, amount, mealSlot, date, time } = params;

  // Завантажуємо поточний стан запису
  const form = await getEntryEditForm(entryId);

  const newAmount = amount ?? form.multiplier;
  const unit = form.units.find((u) => u.guid === form.unitGuid) ?? form.units[0];
  const ratio = (newAmount / 100) * (unit?.multiplier ?? 1);
  // Перераховуємо БЖВ відносно нової кількості
  const baseRatio = (form.multiplier / 100) * (unit?.multiplier ?? 1);
  const scale = baseRatio > 0 ? ratio / baseRatio : 1;

  return client.post(`/user/foodstuff/edit/${entryId}`, {
    guid: form.guid,
    title: form.title,
    diaryTimeGuid: mealSlot ? MEAL_SLOT_MAP[mealSlot] : form.diaryTimeGuid,
    date: date ? formatDate(date) : form.date,
    time: time !== undefined ? time : form.time,
    multiplier: newAmount,
    unitGuid: form.unitGuid,
    energy: +(form.energy * scale).toFixed(2),
    protein: +(form.protein * scale).toFixed(2),
    carbohydrate: +(form.carbohydrate * scale).toFixed(2),
    fat: +(form.fat * scale).toFixed(2),
    fiber: form.fiber != null ? +(form.fiber * scale).toFixed(2) : null,
    sugar: form.sugar != null ? +(form.sugar * scale).toFixed(2) : null,
    energyUnit: form.energyUnit ?? 'kcal',
  });
}

// Видалити запис продукту зі щоденника
export async function deleteFoodEntry(entryId: string): Promise<unknown> {
  return client.get(`/user/foodstuff/remove/${entryId}`);
}

// Видалити запис активності зі щоденника
export async function deleteActivityEntry(entryId: string): Promise<unknown> {
  return client.get(`/user/activity/remove/${entryId}`);
}

// Перемістити запис до іншого прийому їжі (shortcut над editFoodEntry)
export async function moveFoodEntry(entryId: string, mealSlot: MealSlot): Promise<unknown> {
  return editFoodEntry({ entryId, mealSlot });
}
