import md5 from 'md5';
import { client } from './client.js';

export interface Profile {
  energy: number;
  protein: number;
  carbohydrate: number;
  fat: number;
  fiber: number;
  weight: number;
  height: number;
  sex: string;
  mode: number;
}

export async function login(email: string, password: string): Promise<void> {
  await client.initCsrf();
  await client.post('/login/create', {
    email,
    password: md5(password),
  });
  await client.saveSession();
  client.startKeepalive();
}

export async function logout(): Promise<void> {
  client.stopKeepalive();
  await client.get('/logout');
  await client.saveSession();
}

export async function getProfile(): Promise<Profile> {
  return client.get<Profile>('/user/settings/profile/form');
}
