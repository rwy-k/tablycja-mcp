import axios, { AxiosInstance } from 'axios';
import { readFile, writeFile, mkdir } from 'fs/promises';
import { existsSync } from 'fs';
import { homedir } from 'os';
import { join } from 'path';

const BASE_URL = 'https://www.tablycjakalorijnosti.com.ua';
const SESSION_DIR = join(homedir(), '.config', 'tablycja-mcp');
const SESSION_FILE = join(SESSION_DIR, 'session.json');

export interface ApiResponse<T = unknown> {
  requestId: string | null;
  code: number;
  message: string | null;
  data: T;
}

class TablycjaClient {
  private http: AxiosInstance;
  private cookies: Map<string, string> = new Map();
  private csrfToken: string | null = null;
  private keepaliveTimer: ReturnType<typeof setInterval> | null = null;

  constructor() {
    this.http = axios.create({ baseURL: BASE_URL });
    this.attachInterceptors();
  }

  private attachInterceptors(): void {
    this.http.interceptors.request.use((config) => {
      // Attach stored cookies
      if (this.cookies.size > 0) {
        config.headers['Cookie'] = [...this.cookies.entries()]
          .map(([k, v]) => `${k}=${v}`)
          .join('; ');
      }
      // Attach CSRF to POST
      if ((config.method === 'post' || config.method === 'POST') && this.csrfToken) {
        const sep = config.url?.includes('?') ? '&' : '?';
        config.url = `${config.url}${sep}csrf=${this.csrfToken}`;
      }
      return config;
    });

    this.http.interceptors.response.use(
      (response) => {
        // Parse and store Set-Cookie headers
        const setCookie = response.headers['set-cookie'];
        if (setCookie) {
          for (const cookieStr of setCookie) {
            const [pair] = cookieStr.split(';');
            const eqIdx = pair.indexOf('=');
            if (eqIdx !== -1) {
              const key = pair.slice(0, eqIdx).trim();
              const val = pair.slice(eqIdx + 1).trim();
              this.cookies.set(key, val);
            }
          }
          this.syncCsrf();
        }

        const body = response.data as ApiResponse;
        if (body?.code !== undefined && body.code !== 0) {
          throw new Error(body.message ?? `API error code ${body.code}`);
        }
        return response;
      },
      (error) => Promise.reject(error)
    );
  }

  private syncCsrf(): void {
    const xsrf = this.cookies.get('XSRF-TOKEN') ?? this.cookies.get('csrf');
    if (xsrf) this.csrfToken = decodeURIComponent(xsrf);
  }

  async get<T>(path: string, params?: Record<string, unknown>): Promise<T> {
    const res = await this.http.get<ApiResponse<T>>(path, {
      params: { format: 'json', ...params },
    });
    return res.data.data;
  }

  async post<T>(path: string, body?: unknown): Promise<T> {
    const res = await this.http.post<ApiResponse<T>>(`${path}?format=json`, body);
    return res.data.data;
  }

  async initCsrf(): Promise<void> {
    try {
      await this.http.get('/');
    } catch {
      // ignore — we just need the cookies
    }
  }

  async saveSession(): Promise<void> {
    await mkdir(SESSION_DIR, { recursive: true });
    const data = {
      cookies: Object.fromEntries(this.cookies),
      csrf: this.csrfToken,
    };
    await writeFile(SESSION_FILE, JSON.stringify(data));
  }

  async loadSession(): Promise<boolean> {
    if (!existsSync(SESSION_FILE)) return false;
    try {
      const raw = JSON.parse(await readFile(SESSION_FILE, 'utf-8'));
      this.cookies = new Map(Object.entries(raw.cookies ?? {}));
      this.csrfToken = raw.csrf ?? null;
      return true;
    } catch {
      return false;
    }
  }

  startKeepalive(): void {
    this.stopKeepalive();
    this.keepaliveTimer = setInterval(async () => {
      try {
        await this.get('/session/keepalive');
        await this.saveSession();
      } catch {
        // ignore
      }
    }, 590_000);
  }

  stopKeepalive(): void {
    if (this.keepaliveTimer) {
      clearInterval(this.keepaliveTimer);
      this.keepaliveTimer = null;
    }
  }
}

export const client = new TablycjaClient();
