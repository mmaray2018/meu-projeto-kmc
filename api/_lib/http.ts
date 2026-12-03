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
