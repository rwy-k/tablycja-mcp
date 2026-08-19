import { client } from '../client.js';

function formatDate(date: string): string {
  if (/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    const [y, m, d] = date.split('-');
    return `${d}.${m}.${y}`;
  }
  return date;
}

// Записати споживання води
export async function addWater(date: string, amount: number): Promise<unknown> {
  return client.post('/user/water/add', {
    date: formatDate(date),
    amount,
  });
}

// Отримати споживання води за день
export async function getWater(date: string): Promise<unknown> {
  return client.get('/user/water/detail', { date: formatDate(date) });
}

// Записати вагу тіла
export async function addWeight(date: string, weight: number): Promise<unknown> {
  return client.post('/user/weight/add', {
    date: formatDate(date),
    weight,
  });
}

// Отримати історію ваги
export async function getWeightHistory(params?: {
  from?: string;
  to?: string;
}): Promise<unknown> {
  return client.get('/user/weight/list', {
    from: params?.from ? formatDate(params.from) : undefined,
    to: params?.to ? formatDate(params.to) : undefined,
  });
}

// Отримати поточну вагу (остання запис)
export async function getLastWeight(): Promise<unknown> {
  return client.get('/user/weight/last');
}
