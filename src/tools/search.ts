import { client } from '../client.js';

export interface FoodItem {
  id: string;
  url: string;
  title: string;
  brandName?: string;
  energy: number;
  energyUnit: string;
  protein: number;
  carbohydrate: number;
  fat: number;
  fiber?: number;
  sugar?: number;
  isLiquid?: boolean;
}

export interface FoodDetail extends FoodItem {
  energyAlt?: number;
  units: Array<{ guid: string; title: string; multiplier: number }>;
}

export interface AutocompleteItem {
  clazz: string;
  id: string;
  url: string;
  title: string;
  unit: string;
  value: number;
  energyUnit: string;
  brandName?: string;
  isLiquid?: boolean;
  hasImage?: boolean;
}

export interface RecipeItem {
  id: string;
  url: string;
  title: string;
  energy: number;
  protein: number;
  carbohydrate: number;
  fat: number;
  preparationTime?: number;
  rating?: number;
}

export interface ActivityItem {
  id: string;
  title: string;
  energy: number;
  unit: string;
}

export interface FilterListResponse {
  items: FoodItem[];
  total: number;
  page: number;
}

// Автокомпліт — швидкий пошук по введеному тексту
export async function autocomplete(
  query: string,
  type: 'foodstuff-activity-meal' | 'foodstuff' | 'activity' | 'meal' = 'foodstuff-activity-meal'
): Promise<AutocompleteItem[]> {
  return client.get<AutocompleteItem[]>(`/autocomplete/${type}`, { query });
}

// Розширений пошук продуктів
export async function searchFood(params: {
  query?: string;
  page?: number;
  limit?: number;
  min?: number;
  max?: number;
  brand?: string;
  tag?: string;
  type?: string;
}): Promise<FilterListResponse> {
  return client.get<FilterListResponse>('/foodstuff/filter-list', {
    ...params,
    sliderType: 'energy',
    limit: params.limit ?? 20,
    page: params.page ?? 1,
  });
}

// Детальна інформація про продукт з КБЖВ для заданої кількості
export async function getFoodDetail(
  id: string,
  multiplier: number = 100,
  unit: 'kcal' | 'kj' = 'kcal'
): Promise<FoodDetail> {
  return client.get<FoodDetail>(`/foodstuff/detail/${id}/${multiplier}/${unit}`);
}

// Форма продукту — отримати доступні одиниці виміру
export async function getFoodForm(id: string): Promise<FoodDetail> {
  return client.get<FoodDetail>(`/foodstuff/detail/form/${id}`, { default: 'true' });
}

// Пошук рецептів
export async function searchRecipe(params: {
  query?: string;
  type?: 'public' | 'my' | 'favorite';
  tags?: string;
  sort?: string;
  preparationTime?: number;
  min?: number;
  max?: number;
  page?: number;
  limit?: number;
}): Promise<FilterListResponse> {
  const { type = 'public', ...rest } = params;
  return client.get<FilterListResponse>(`/recipe/${type}/filter`, {
    ...rest,
    sliderType: 'energy',
    limit: rest.limit ?? 20,
    page: rest.page ?? 1,
  });
}

// Деталі рецепту з КБЖВ
export async function getRecipeDetail(
  id: string,
  multiplier: number = 1,
  unit: string = 'kcal'
): Promise<RecipeItem> {
  return client.get<RecipeItem>(`/recipe/detail/${id}`, { multiplier, unit });
}

// Пошук фізичних активностей
export async function searchActivity(
  query: string,
  page: number = 1,
  limit: number = 20
): Promise<FilterListResponse> {
  return client.get<FilterListResponse>('/activity/filter', { query, page, limit });
}
