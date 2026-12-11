const KEY = "hp_token";
let memToken: string | null = null;

export function getToken(): string | null {
  try { return localStorage.getItem(KEY) ?? memToken; } catch { return memToken; }
}

export function setToken(t: string | null) {
  memToken = t;
  try { if (t) localStorage.setItem(KEY, t); else localStorage.removeItem(KEY); } catch {}
}

export class ApiError extends Error {
  status: number;
  constructor(m: string, s: number) { super(m); this.status = s; }
}

export async function api<T = any>(path: string, method = "GET", body?: unknown): Promise<T> {
  const base = (typeof window !== "undefined" && (window as any).__API__) || "";
  const token = getToken();
  let res: Response;
  try {
    res = await fetch(base + "/" + path, {
      method,
      headers: { "content-type": "application/json", ...(token ? { Authorization: "Bearer " + token } : {}) },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new ApiError("Sunucuya ulaşılamadı. Bağlantınızı kontrol edip tekrar deneyin.", 0);
  }
  let data: any = null;
  try { data = await res.json(); } catch {}
  if (!res.ok) {
    if (res.status === 401) setToken(null);
    throw new ApiError(data?.error || "İstek tamamlanamadı (" + res.status + ").", res.status);
  }
  return data as T;
}

export const money = (n: unknown) =>
  new Intl.NumberFormat("tr-TR", { style: "currency", currency: "TRY" }).format(Number(n) || 0);

export function fmtDate(v: unknown) {
  if (!v) return "—";
  const s = String(v);
  const d = new Date(s.length === 10 ? s + "T00:00:00" : s);
  return isNaN(d.getTime()) ? s : d.toLocaleDateString("tr-TR", { day: "2-digit", month: "short", year: "numeric" });
}

export const PANELS: Record<string, { name: string; cls: string; port: number }> = {
  cpanel: { name: "cPanel", cls: "bg-orange-500/15 text-orange-700 dark:text-orange-300", port: 2083 },
  plesk: { name: "Plesk", cls: "bg-sky-500/15 text-sky-700 dark:text-sky-300", port: 8443 },
  directadmin: { name: "DirectAdmin", cls: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300", port: 2222 },
};
