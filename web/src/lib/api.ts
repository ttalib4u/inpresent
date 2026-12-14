const BASE = import.meta.env.VITE_API_URL ?? "";
const TOKEN_KEY = "inpresent_token";

export const tokenStore = {
  get(): string | null {
    try { return localStorage.getItem(TOKEN_KEY); } catch { return null; }
  },
  set(token: string) {
    try { localStorage.setItem(TOKEN_KEY, token); } catch { /* storage unavailable */ }
  },
  clear() {
    try { localStorage.removeItem(TOKEN_KEY); } catch { /* storage unavailable */ }
  },
};

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

export async function api<T>(path: string, options: RequestInit = {}): Promise<T> {
  const token = tokenStore.get();
  const res = await fetch(`${BASE}${path}`, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...((options.headers as Record<string, string>) || {}),
    },
  });

  // A sleeping or restarting server can answer with an HTML page instead of JSON
  const isJson = res.headers.get("content-type")?.includes("application/json") ?? false;
  const data = isJson ? await res.json().catch(() => ({})) : {};

  if (!res.ok || !isJson) {
    if (res.status === 401) tokenStore.clear();
    const message = (data as { error?: string }).error || `The server isn't responding properly (${res.status})`;
    throw new ApiError(message, res.status);
  }
  return data as T;
}