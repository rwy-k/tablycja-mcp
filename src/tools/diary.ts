import { client } from '../client.js';
import { getProfile } from '../auth.js';

export interface DiaryEntry {
  id: string;
  title: string;
  energy: number;
  protein: number;
  carbohydrate: number;
  fat: number;
  fiber?: number;
  multiplier: number;
  unit: string;
  diaryTimeGuid: string;
  time?: string;
}

export interface DiaryMeal {
  guid: string;
  title: string;
  entries: DiaryEntry[];
  totalEnergy: number;
  totalProtein: number;
  totalCarbohydrate: number;
  totalFat: number;
}

export interface DiaryDay {
  date: string;
  meals: DiaryMeal[];
  activities: DiaryEntry[];
}

export interface DiarySummary {
  date: string;
  consumed: { energy: number; protein: number; carbohydrate: number; fat: number };
  burned: number;
  norm: { energy: number; protein: number; carbohydrate: number; fat: number };
  remaining: { energy: number; protein: number; carbohydrate: number; fat: number };
}

export interface CalendarDay {
  date: string;
  colorClass: string;
}

const MEAL_NAMES: Record<string, string> = {
  '1': 'Сніданок',
  '2': 'Перекус (ранок)',
  '3': 'Обід',
  '4': 'Перекус (день)',
  '5': 'Вечеря',
  '6': 'Перекус (вечір)',
};

function formatDate(date: string): string {
  if (/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    const [y, m, d] = date.split('-');
    return `${d}.${m}.${y}`;
  }
  return date;
}

// Записи щоденника за дату
export async function getDiary(date: string): Promise<DiaryDay> {
  const formatted = formatDate(date);
  const raw = await client.get<DiaryDay>(`/user/diary/${formatted}/`);
  return raw;
}

// Заповнені дні місяця (для огляду календаря)
export async function getDiaryCalendar(month: string): Promise<CalendarDay[]> {
  // month: YYYY-MM
  return client.get<CalendarDay[]>(`/user/diary/filled-out/${month}/`);
}

// Зведення: спожито / норма / залишок за день
export async function getDiarySummary(date: string): Promise<DiarySummary> {
  const [diary, profile] = await Promise.all([getDiary(date), getProfile()]);

  // Сумуємо всі записи по прийомах їжі
  const consumed = { energy: 0, protein: 0, carbohydrate: 0, fat: 0 };
  let burned = 0;

  if (diary.meals) {
    for (const meal of diary.meals) {
      for (const entry of meal.entries ?? []) {
        consumed.energy += entry.energy ?? 0;
        consumed.protein += entry.protein ?? 0;
        consumed.carbohydrate += entry.carbohydrate ?? 0;
        consumed.fat += entry.fat ?? 0;
      }
    }
  }

  if (diary.activities) {
    for (const activity of diary.activities) {
      burned += activity.energy ?? 0;
    }
  }

  const norm = {
    energy: profile.energy ?? 0,
    protein: profile.protein ?? 0,
    carbohydrate: profile.carbohydrate ?? 0,
    fat: profile.fat ?? 0,
  };

  const remaining = {
    energy: +(norm.energy - consumed.energy + burned).toFixed(1),
    protein: +(norm.protein - consumed.protein).toFixed(1),
    carbohydrate: +(norm.carbohydrate - consumed.carbohydrate).toFixed(1),
    fat: +(norm.fat - consumed.fat).toFixed(1),
  };

  return {
    date: formatDate(date),
    consumed: {
      energy: +consumed.energy.toFixed(1),
      protein: +consumed.protein.toFixed(1),
      carbohydrate: +consumed.carbohydrate.toFixed(1),
      fat: +consumed.fat.toFixed(1),
    },
    burned: +burned.toFixed(1),
    norm,
    remaining,
  };
}

// Форматований текстовий звіт по дню
export function formatDiaryReport(diary: DiaryDay, summary: DiarySummary): string {
  const lines: string[] = [`📅 Щоденник за ${summary.date}`, ''];

  if (diary.meals) {
    for (const meal of diary.meals) {
      const mealName = MEAL_NAMES[meal.guid] ?? meal.title ?? `Прийом ${meal.guid}`;
      const entries = meal.entries ?? [];
      if (entries.length === 0) continue;

      lines.push(`▸ ${mealName}`);
      for (const e of entries) {
        lines.push(
          `  ${e.title} — ${e.multiplier}${e.unit ?? 'г'} | ${e.energy.toFixed(0)} ккал | Б:${e.protein?.toFixed(1)} Ж:${e.fat?.toFixed(1)} В:${e.carbohydrate?.toFixed(1)}`
        );
      }
      lines.push('');
    }
  }

  if (diary.activities?.length) {
    lines.push('▸ Активність');
    for (const a of diary.activities) {
      lines.push(`  ${a.title} — ${a.energy.toFixed(0)} ккал`);
    }
    lines.push('');
  }

  lines.push('─────────────────────────────');
  lines.push(`Спожито:  ${summary.consumed.energy} ккал | Б:${summary.consumed.protein}г Ж:${summary.consumed.fat}г В:${summary.consumed.carbohydrate}г`);
  if (summary.burned > 0) {
    lines.push(`Спалено:  ${summary.burned} ккал`);
  }
  lines.push(`Норма:    ${summary.norm.energy} ккал | Б:${summary.norm.protein}г Ж:${summary.norm.fat}г В:${summary.norm.carbohydrate}г`);
  lines.push(`Залишок:  ${summary.remaining.energy} ккал | Б:${summary.remaining.protein}г Ж:${summary.remaining.fat}г В:${summary.remaining.carbohydrate}г`);

  return lines.join('\n');
}
