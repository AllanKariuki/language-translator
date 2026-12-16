const BASE = (import.meta.env.VITE_API_URL ?? '/api').replace(/\/+$/, '');

export type Languages = Record<string, string>;

export interface TranslateResponse {
  translation: string;
  source_lang: string;
  target_lang: string;
}

export interface Health {
  status: string;
  backend: string;
  model: string;
}

export interface FeedbackPayload {
  source_text: string;
  source_lang: string;
  target_lang: string;
  translation: string;
  rating?: 'up' | 'down';
  correction?: string;
}

export class ApiError extends Error {
  status: number;
  detail: string;

  constructor(status: number, detail: string) {
    super(detail);
    this.name = 'ApiError';
    this.status = status;
    this.detail = detail;
  }
}

interface DetailItem {
  msg?: string;
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${BASE}${path}`, {
      headers: { 'Content-Type': 'application/json' },
      ...init,
    });
  } catch {
    throw new ApiError(0, 'Cannot reach the translation server');
  }

  if (!res.ok) {
    let detail = `HTTP ${res.status}`;
    try {
      const body = await res.json();
      const d = body?.detail;
      if (typeof d === 'string') {
        detail = d;
      } else if (Array.isArray(d)) {
        const msgs = d.map((item: DetailItem) => item?.msg).filter(Boolean);
        if (msgs.length) detail = msgs.join('; ');
      }
    } catch {
      // keep the HTTP fallback
    }
    throw new ApiError(res.status, detail);
  }

  return (await res.json()) as T;
}

export function translate(text: string, source_lang: string, target_lang: string): Promise<TranslateResponse> {
  return request<TranslateResponse>('/translate', {
    method: 'POST',
    body: JSON.stringify({ text, source_lang, target_lang }),
  });
}

export function sendFeedback(payload: FeedbackPayload): Promise<{ id: number }> {
  return request<{ id: number }>('/feedback', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function getLanguages(): Promise<Languages> {
  return request<Languages>('/languages');
}

export function getHealth(): Promise<Health> {
  return request<Health>('/health');
}

export function listenUrl(source: string, target: string): string {
  const root = /^https?:\/\//.test(BASE)
    ? BASE.replace(/^http/, 'ws')
    : `${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}${BASE}`;
  return `${root}/listen?source_lang=${encodeURIComponent(source)}&target_lang=${encodeURIComponent(target)}`;
}
