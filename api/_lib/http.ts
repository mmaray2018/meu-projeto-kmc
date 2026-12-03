export interface VercelLikeRequest {
  method?: string;
  body?: unknown;
  query?: Record<string, string | string[] | undefined>;
  headers?: Record<string, string | string[] | undefined>;
}

export interface VercelLikeResponse {
  status(code: number): VercelLikeResponse;
  json(data: unknown): void;
  setHeader(name: string, value: string): void;
  end(chunk?: string): void;
}

export function parseJsonBody<T extends Record<string, unknown>>(req: VercelLikeRequest): T {
  const raw = req.body;
  if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
    return raw as T;
  }
  if (typeof raw === 'string' && raw.trim()) {
    try {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        return parsed as T;
      }
    } catch {
      // Ignore malformed body string and return empty object
    }
  }
  return {} as T;
}
